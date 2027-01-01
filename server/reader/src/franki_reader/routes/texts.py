"""Texts once written: past texts and the audit, listening again, one text and its lines'
audio, the end of a reading (a story's choice, the reading log), the marked words, and words' places
among the most common (/api/ranks)."""

from typing import Annotated, Any, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from franki_reader import (
    audit,
    store,
    timing,
)
from franki_reader.engine import NotFound
from franki_reader.frequency import compound_parts, entry_place
from franki_reader.ipa import ipa_for
from franki_reader.languages import Code
from franki_reader.reader import (
    from_wanikani,
    gloss_for,
    kanji_for,
    lemma_for,
    parts_for,
    translit_for,
)
from franki_reader.routes.context import AppContext
from franki_reader.routes.views import instant, rendered_text
from franki_reader.store import Reading

# How many past texts the list shows.
PAST_TEXTS = 50


class ClearWord(BaseModel):
    word: str = Field(min_length=1, max_length=100)


MAX_RANKED = 1000


class RanksIn(BaseModel):
    language: Code
    words: list[str] = Field(min_length=1, max_length=MAX_RANKED)
    # Also each compound's parts, where it's rarer than each of them (frequency.compound_parts).
    compounds: bool = False


class CompoundPart(BaseModel):
    word: str
    rank: int


class RanksOut(BaseModel):
    ranks: dict[str, int | None]
    phrases: list[str]
    compounds: dict[str, list[CompoundPart]] = {}


class ChoiceIn(BaseModel):
    choice: int = Field(ge=0)


class ListenIn(BaseModel):
    # The app's own id for this listen, sent again with it if the listen is sent again.
    key: str | None = Field(default=None, min_length=1, max_length=64)
    # How long it played, for the week's listening time; missing from an app older than it.
    seconds: int | None = Field(default=None, ge=0, le=86_400)


class ReadingIn(BaseModel):
    rating: Literal["too_easy", "about_right", "too_hard"] | None = None
    finished: bool = False
    words_glossed: list[str] = []
    words_flagged: list[str] = []
    audio_speed: float | None = Field(default=None, ge=0.5, le=1.5)
    listen_only: bool = False
    seconds: int = Field(default=0, ge=0)
    # Of `seconds`, how long was heard with the words hidden, before reading them.
    listened_seconds: int = Field(default=0, ge=0)
    # The check after reading, when it was taken: answers right, of those asked.
    check_right: int | None = Field(default=None, ge=0)
    check_asked: int | None = Field(default=None, ge=1, le=20)
    # The text's own questions, answered before its words were seen (by_ear.py): right, of those asked.
    ear_right: int | None = Field(default=None, ge=0)
    ear_asked: int | None = Field(default=None, ge=1, le=20)
    # The meaning quiz on a tapped word: the words answered right and wrong.
    quiz_right: list[str] = []
    quiz_wrong: list[str] = []


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine

    def past_json(t: store.PastText) -> dict[str, Any]:
        return {
            "id": t.id,
            "topic": t.topic,
            "title": t.title,
            "rating": t.rating,
            "read_at": instant(t.read_at),
            "coverage": t.coverage,
            "form": t.form,
            "episode": t.episode,
            "title_english": t.title_english,
        }

    @routes.get("/api/texts", dependencies=authed)
    async def past_texts(story: int | None = None) -> list[dict[str, Any]]:
        return [
            past_json(t)
            for t in store.past_texts(engine.conn, PAST_TEXTS, engine.language(), story)
        ]

    @routes.get("/api/audit/texts", dependencies=authed)
    async def audit_texts(
        language: str | None = None,
        story: int | None = None,
        days: Annotated[int | None, Query(ge=1, le=3650)] = None,
        limit: Annotated[int, Query(ge=1, le=200)] = 50,
        status: Literal["shown", "skipped", "dropped", "all"] = "shown",
    ) -> list[dict[str, Any]]:
        """Every language's texts, for review (audit.py): the shown ones unless `status` asks for
        those taken off the shelf unread, the dropped drafts, or all; `/api/texts` is the app's."""
        return audit.list_texts(
            engine.conn,
            engine.clock(),
            language=language,
            story_id=story,
            days=days,
            limit=limit,
            status=status,
        )

    @routes.get("/api/audit/texts/{text_id}", dependencies=authed)
    async def audit_text(text_id: int) -> dict[str, Any]:
        text = store.get_text(engine.conn, text_id)
        status = store.text_status(engine.conn, text_id)
        if text is None or status not in audit.AUDITED:
            raise HTTPException(404, "No such text.")
        topic = store.get_topic(engine.conn, text.topic_id, text.language, include_removed=True)
        story = store.get_story(engine.conn, text.story_id) if text.story_id else None
        return audit.compact(
            text,
            rendered_text(text, engine),
            status,
            story,
            (story.title or "Your story") if story else (topic.name if topic else ""),
            audit.readings(engine.conn, text_id),
            audit.floor_of(engine.conn, text_id),
            audit.asked(engine.conn, text_id),
            audit.dropped_for(engine.conn, text_id),
        )

    @routes.post("/api/texts/{text_id}/listen", status_code=204, dependencies=authed)
    async def listened(text_id: int, body: ListenIn | None = None) -> Response:
        """A finished text heard again with its words hidden. Only counted: no reading, no
        difficulty change. 404 for a text that wasn't read to the end. With a `key`, a listen
        already counted under it isn't counted twice."""
        if not store.log_listen(
            engine.conn,
            text_id,
            engine.clock(),
            body.key if body else None,
            body.seconds if body else None,
        ):
            raise HTTPException(404, "No such text.")
        return Response(status_code=204)

    @routes.get("/api/texts/{text_id}", dependencies=authed)
    async def get_text(text_id: int) -> dict[str, Any]:
        text = store.get_text(engine.conn, text_id)
        if text is None or store.text_status(engine.conn, text_id) == "dropped":
            raise HTTPException(404, "No such text.")
        again = ctx.transcripts.again_state(text) if ctx.transcripts is not None else {}
        return rendered_text(text, engine) | again

    @routes.get("/api/texts/{text_id}/lines/{line}/audio", dependencies=authed)
    async def line_audio(
        text_id: int, line: int, speed: Literal["normal", "slow"] = "normal"
    ) -> FileResponse:
        text = store.get_text(engine.conn, text_id)
        if text is None:
            raise HTTPException(404, "No such text.")
        path = await engine.line_audio(text, line, slow=speed == "slow")
        if path is None:
            raise HTTPException(404, "No audio for this line.")
        return FileResponse(path, media_type="audio/mpeg")

    @routes.get("/api/texts/{text_id}/lines/{line}/slow", dependencies=authed)
    async def slow_line(text_id: int, line: int) -> dict[str, Any]:
        """Records the line slowly if it isn't yet, and says when each of its words is spoken in
        that recording (`times`, one [start, end] in milliseconds or null per word of the line, as
        `words` has them), so the reader can follow along: the normal recording's times don't fit."""
        text = store.get_text(engine.conn, text_id)
        if text is None or store.text_status(engine.conn, text_id) == "dropped":
            raise HTTPException(404, "No such text.")
        if await engine.line_audio(text, line, slow=True) is None:
            raise HTTPException(404, "No slow audio for this line.")
        words = rendered_text(text, engine)["lines"][line]["words"]
        for word in words:
            word.pop("time", None)
        marks = engine.audio.marks(text.id, line, slow=True) if engine.audio else None
        timing.add_times(words, marks)
        return {"times": [w.get("time") for w in words]}

    @routes.post("/api/texts/{text_id}/choice", status_code=204, dependencies=authed)
    async def choose(text_id: int, body: ChoiceIn) -> Response:
        match store.set_choice(engine.conn, text_id, body.choice):
            case "unknown":
                raise HTTPException(404, "That choice isn't on this text.")
            case "read":
                raise HTTPException(
                    409, "This episode is already read, so its choice can't change."
                )
        return Response(status_code=204)

    @routes.post("/api/texts/{text_id}/reading", status_code=204, dependencies=authed)
    async def reading(text_id: int, body: ReadingIn, background: BackgroundTasks) -> Response:
        right, asked = body.check_right, body.check_asked
        checked = right is not None and asked is not None
        if right is not None and asked is not None and right > asked:
            raise HTTPException(422, "check_right can't be more than check_asked.")
        by_ear = body.ear_right is not None and body.ear_asked is not None
        if by_ear and (body.ear_right or 0) > (body.ear_asked or 0):
            raise HTTPException(422, "ear_right can't be more than ear_asked.")
        try:
            engine.record_reading(
                text_id,
                Reading(
                    rating=body.rating,
                    finished=body.finished,
                    words_glossed=tuple(body.words_glossed),
                    words_flagged=tuple(body.words_flagged),
                    audio_speed=body.audio_speed,
                    listen_only=body.listen_only,
                    seconds=body.seconds,
                    listened_seconds=body.listened_seconds,
                    check_right=right if checked else None,
                    check_asked=asked if checked else None,
                    quiz_right=tuple(body.quiz_right),
                    quiz_wrong=tuple(body.quiz_wrong),
                    ear_right=body.ear_right if by_ear else None,
                    ear_asked=body.ear_asked if by_ear else None,
                ),
            )
        except NotFound as e:
            raise HTTPException(404, "No such text.") from e
        read = store.get_text(engine.conn, text_id)
        if read is not None and read.reason == "ear":
            # The next easy text to listen to, so one is waiting when the plan's turn for it comes.
            engine.ear_text(read.language)
        background.add_task(engine.top_up)
        return Response(status_code=204)

    @routes.get("/api/words", dependencies=authed)
    async def words() -> list[dict[str, Any]]:
        language = engine.language()
        entries, lexicon = engine.snapshot(language)
        known = engine.meanings(language)
        marked = store.marked_words(engine.conn, language)
        # Thai's romanization from the deck, which a compound's IPA put together from its parts is
        # checked against, as the word's popup does (reader.word_out). Japanese reads by Sudachi here.
        deck_translits = (
            {e.text: e.translit for e in entries if e.translit} if language == "th" else {}
        )
        pronounced = {
            w.word: ipa_for(
                w.word,
                lexicon,
                translit_for(w.word, {}, lexicon, deck_translits) if deck_translits else None,
                engine.ai_ipa(language),
            )
            for w in marked
        }
        return [
            {
                "word": w.word,
                "gloss": (gloss := gloss_for(w.word, w.glosses, lexicon, known)),
                "ipa": (pronounced.get(w.word) or (None, None))[0],
                "ipa_source": (pronounced.get(w.word) or (None, None))[1],
                # A compound known from its parts, with no meaning of its own: the parts' meanings.
                "parts": None if gloss else parts_for(w.word, lexicon, known),
                "lemma": lemma_for(w.word, lexicon),
                "status": lexicon.status(w.word),
                "deck": lexicon.entry_of(w.word) is not None,
                "wanikani": from_wanikani(w.word, lexicon),
                "kanji": kanji_for(w.word, lexicon),
                "times": w.times,
                "last_marked": instant(w.last_marked),
            }
            for w in marked
        ]

    @routes.post("/api/ranks", dependencies=authed)
    async def ranks(body: RanksIn) -> RanksOut:
        """Where each deck entry stands among its language's most common words (frequency.entry_place):
        its place (1 is the most common), None past the list's end, and the entries that are phrases,
        which no list of single words ranks. With `compounds`, a German or Norwegian word rarer than each of
        its parts lists them, for the MCP's check_words. Reads only: it never touches the deck or a card."""
        _, lexicon = engine.snapshot(body.language)
        words = list(dict.fromkeys(body.words))
        places = {w: entry_place(w, lexicon) for w in words}
        found = {
            w: parts
            for w in words
            if body.compounds and (parts := compound_parts(w, body.language))
        }
        return RanksOut(
            ranks={w: p.rank for w, p in places.items()},
            phrases=[w for w, p in places.items() if p.phrase],
            compounds={
                w: [CompoundPart(word=p.word, rank=p.rank) for p in parts]
                for w, parts in found.items()
            },
        )

    @routes.post("/api/words/clear", status_code=204, dependencies=authed)
    async def clear_word(body: ClearWord) -> Response:
        # Off the list /api/words answers with: the language being read.
        store.clear_word(engine.conn, body.word, engine.language(), engine.clock())
        return Response(status_code=204)

    return routes
