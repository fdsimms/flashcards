"""Quick add's queue of words for Claude to fill in (note_queue.py), and its lookup of words for a
meaning (word_lookup.py)."""

from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException, Response
from pydantic import BaseModel, Field

from franki_reader import (
    note_queue,
    store,
    word_lookup,
)
from franki_reader.languages import Code
from franki_reader.routes.context import AppContext
from franki_reader.speaker import Speaker, learner_of


class HeardIn(BaseModel):
    """Where a word added from a text was heard (store.QueuedHeard): its note's Source, and the
    text and line its clip is cut from (both left out when the line has none, as a video's)."""

    source: str = Field(min_length=1, max_length=2000)
    text_id: int | None = None
    line: int | None = Field(default=None, ge=0)
    # The note's tag for where it was heard (source::<show>), left out when there's none.
    tag: str = Field(default="", max_length=200, pattern=r"^\S*$")


# The fields a WaniKani word can bring with it (production.ts's `productionFields`): what WaniKani
# already says about the word, kept over Claude's. Anything else (which cards to make) is Claude's.
WANIKANI_GIVEN = frozenset(
    {
        "Meaning",
        "KanaReading",
        "Context",
        "ContextTranslation",
        "ContextLabels",
        "PartOfSpeech",
        "VerbClass",
        "Audio",
    }
)


class WaniKaniIn(BaseModel):
    """A word handed off from WaniKani at Guru (store.QueuedWaniKani)."""

    subject_id: int = Field(ge=1)
    given: dict[str, str] = Field(default_factory=dict, max_length=len(WANIKANI_GIVEN))


class QueuedEntry(BaseModel):
    entry: str = Field(min_length=1, max_length=200)
    meaning: str = Field(default="", max_length=300)
    heard: HeardIn | None = None
    wanikani: WaniKaniIn | None = None


class NoteQueueIn(BaseModel):
    language: Code
    deck: str = Field(min_length=1, max_length=500)
    entries: list[QueuedEntry] = Field(min_length=1, max_length=note_queue.MAX_QUEUED)
    # Thai only: the learner's polite particle, khrap (a man's) or kha (a woman's), so the Context
    # sentence is written for them. Left out, khrap; any other language ignores it.
    particle: Literal["khrap", "kha"] | None = None
    # Speaking about yourself (speaker.py): the learner's own forms, in every language. Left out,
    # not chosen yet, and an older app sends only `particle`.
    speaker: Speaker | None = None


class WordLookupIn(BaseModel):
    language: Code
    meaning: str = Field(min_length=1, max_length=200)


class FoundWordOut(BaseModel):
    entry: str
    meaning: str
    # What tells it apart from the other words found; empty when there's nothing to say.
    note: str


class WordLookupOut(BaseModel):
    words: list[FoundWordOut]


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine
    write_notes = ctx.write_notes
    look_up_words = ctx.look_up_words
    keep_failed_cost = ctx.keep_failed_cost
    # Whether the note queue is being filled in, so a poll or a second Quick add doesn't start a
    # second pass (the running one picks up whatever was added meanwhile).
    queue_filling: list[bool] = [False]

    async def fill_note_queue() -> None:
        assert write_notes is not None
        queue_filling[0] = True
        try:
            await note_queue.fill_pending(engine.conn, write_notes, engine.clock)
        finally:
            queue_filling[0] = False

    def start_filling(background: BackgroundTasks) -> None:
        """Starts a pass over the words that are due, unless one is running or there's nothing to do."""
        if (
            write_notes is not None
            and not queue_filling[0]
            and note_queue.pending(engine.conn, engine.clock())
        ):
            queue_filling[0] = True  # before the response, so the next poll sees it
            background.add_task(fill_note_queue)

    def queue_view() -> dict[str, Any]:
        return {
            "available": write_notes is not None,
            "items": [
                {
                    "id": n.id,
                    "language": n.language,
                    "deck": n.deck,
                    "entry": n.entry,
                    "meaning": n.meaning,
                    "state": n.state,
                    "fields": note_queue.fields_now(n),
                    "error": n.error,
                    "retrying": note_queue.retrying(n),
                    # Only the romanization of a failed word, for the owner to use, edit or have asked again.
                    "draft": {
                        "romanization": n.draft["fields"].get("ContextRomanized", ""),
                        "transliteration": n.draft["fields"].get("Transliteration", ""),
                    }
                    if n.draft
                    else None,
                    "spelling": n.spelling,
                    "alternatives": n.alternatives,
                    "category": n.category,
                    "aspect": n.aspect,
                    "heard": {
                        "source": n.heard.source,
                        "text_id": n.heard.text_id,
                        "line": n.heard.line,
                        "tag": n.heard.tag,
                    }
                    if n.heard
                    else None,
                    "wanikani_id": n.wanikani.subject_id if n.wanikani else None,
                    "keep": n.keep,
                    "keep_reason": n.keep_reason,
                }
                for n in store.queued_notes(engine.conn)
            ],
        }

    @routes.get("/api/note-queue", dependencies=authed)
    async def get_note_queue(background: BackgroundTasks) -> dict[str, Any]:
        """The queued words (note_queue.py). Also the way a pass starts again after the server
        restarted, or a failed word's wait is over."""
        start_filling(background)
        return queue_view()

    @routes.post("/api/note-queue", dependencies=authed, status_code=202)
    async def add_to_note_queue(body: NoteQueueIn, background: BackgroundTasks) -> dict[str, Any]:
        if write_notes is None:
            raise HTTPException(
                503, "Claude isn't set up on the server, so notes can't be filled in for you."
            )
        seen: set[str] = set()
        entries: list[tuple[str, str]] = []
        heard: list[store.QueuedHeard | None] = []
        wanikani: list[store.QueuedWaniKani | None] = []
        for e in body.entries:
            if e.wanikani is not None and (bad := sorted(set(e.wanikani.given) - WANIKANI_GIVEN)):
                raise HTTPException(422, f"A WaniKani word can't bring {', '.join(bad)}.")
            entry = " ".join(e.entry.split())
            if entry and entry not in seen:
                seen.add(entry)
                entries.append((entry, " ".join(e.meaning.split())))
                h = e.heard
                clip = h is not None and h.text_id is not None and h.line is not None
                heard.append(
                    store.QueuedHeard(
                        h.source, h.text_id if clip else None, h.line if clip else None, h.tag
                    )
                    if h
                    else None
                )
                w = e.wanikani
                wanikani.append(store.QueuedWaniKani(w.subject_id, dict(w.given)) if w else None)
        if not entries:
            raise HTTPException(422, "Type at least one word.")
        store.add_queued(
            engine.conn,
            body.language,
            body.deck,
            entries,
            engine.clock(),
            learner_of(body.language, body.speaker, body.particle),
            heard,
            wanikani,
        )
        start_filling(background)
        return queue_view()

    @routes.post("/api/note-queue/{note_id}/retry", dependencies=authed, status_code=202)
    async def retry_queued_note(note_id: int, background: BackgroundTasks) -> dict[str, Any]:
        if not store.retry_queued(engine.conn, note_id):
            raise HTTPException(404, "That word isn't waiting to be tried again.")
        start_filling(background)
        return queue_view()

    @routes.post("/api/note-queue/{note_id}/use-draft", dependencies=authed)
    async def use_queued_draft(note_id: int) -> dict[str, Any]:
        """Makes a failed word's draft its note, ready to review, romanization as Claude wrote it."""
        if not store.accept_draft(engine.conn, note_id):
            raise HTTPException(404, "That word has no draft to use.")
        return queue_view()

    @routes.delete("/api/note-queue/{note_id}", dependencies=authed, status_code=204)
    async def remove_queued_note(note_id: int) -> Response:
        # Asking again for one already gone (a save that was sent twice) is fine.
        store.delete_queued(engine.conn, note_id)
        return Response(status_code=204)

    @routes.post("/api/word-lookup", dependencies=authed)
    async def look_up(body: WordLookupIn) -> WordLookupOut:
        """Words for a meaning typed in English (Quick add's "Don't know the word?"). Only returns
        words: a picked one is queued like any other."""
        if look_up_words is None:
            raise HTTPException(
                503,
                "Claude isn't set up on the server, so it can't look up words"
                " (ANTHROPIC_API_KEY in server/.env turns it on).",
            )
        meaning = " ".join(body.meaning.split())
        if not meaning:
            raise HTTPException(422, "Type what you want to say.")
        try:
            words, used = await look_up_words(body.language, meaning)
        except word_lookup.LookupFailed as e:
            keep_failed_cost("word_lookup", body.language, e.usage)
            # Not 502, which the app reads as Caddy's "Reading and listening isn't running".
            raise HTTPException(503, str(e)) from e
        store.save_call_cost(
            engine.conn, "word_lookup", body.language, engine.clock(), used.cost_usd()
        )
        return WordLookupOut(
            words=[FoundWordOut(entry=w.entry, meaning=w.meaning, note=w.note) for w in words]
        )

    return routes
