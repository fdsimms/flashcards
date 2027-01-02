"""The owner's own writing checked by Claude (production.py) and sentences to say."""

from typing import Any

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel, Field

from franki_reader import (
    corrections,
    grammar,
    production,
    sentences,
    store,
)
from franki_reader.languages import Code
from franki_reader.lexicon import Entry
from franki_reader.routes.context import AppContext
from franki_reader.speaker import Speaker, learner_of
from franki_reader.stretch import reviewed_words
from franki_reader.stretch import waiting as waiting_for_review


class AttemptIn(BaseModel):
    kind: production.Kind
    language: Code
    attempt: str = Field(min_length=1, max_length=production.MAX_ATTEMPT)
    meaning: str = Field(default="", max_length=300)
    english: str = Field(default="", max_length=500)
    reference: str = Field(default="", max_length=500)
    # Speaking about yourself (speaker.py): the learner's own forms, checked by them. Left out, not
    # chosen yet (or an older app), and a form of either is right.
    speaker: Speaker | None = None
    # A Sentences attempt's first check: its correction is kept (corrections.py), so it can be
    # brought back in a scene. Left out for a second try, a pattern or a cram's line.
    keep: bool = False


class SentencesIn(BaseModel):
    language: Code
    count: int = Field(default=10, ge=1, le=20)


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine
    check_attempt = ctx.check_attempt
    write_sentences = ctx.write_sentences
    keep_failed_cost = ctx.keep_failed_cost
    # Languages whose sentences are being written (sentences.top_up).
    sentences_writing: set[Code] = set()

    NO_CLAUDE = (
        "Claude isn't set up on the server, so it can't check your writing"
        " (ANTHROPIC_API_KEY in server/.env turns this on)."
    )

    @routes.post("/api/production/check", dependencies=authed)
    async def check_attempt_route(body: AttemptIn) -> dict[str, Any]:
        """Never writes to Anki or grades a card: it only answers."""
        if check_attempt is None:
            raise HTTPException(503, NO_CLAUDE)
        if body.kind == "translate" and not body.english.strip():
            raise HTTPException(422, "A translation is checked against `english`: send it.")
        if body.kind == "frame" and not body.english.strip():
            raise HTTPException(422, "A pattern is checked against the `english` it says: send it.")
        request = production.AttemptRequest(
            body.language,
            body.kind,
            body.attempt.strip(),
            body.meaning.strip(),
            body.english.strip(),
            body.reference.strip(),
            learner_of(body.language, body.speaker, None),
            corrections.kind_ask(body.language, "the learner's writing")
            if body.keep and body.kind == "translate"
            else "",
        )
        try:
            answer, used = await check_attempt(request)
        except production.ProductionFailed as e:
            keep_failed_cost("production", body.language, e.usage)
            # Not 502, which the app reads as Caddy's "Reading and listening isn't running".
            raise HTTPException(503, str(e)) from e
        store.save_call_cost(
            engine.conn, "production", body.language, engine.clock(), used.cost_usd()
        )
        mistake = corrections.mistake_of(answer.pop("kind", None), request.attempt, body.language)
        if mistake is not None:
            note = answer["notes"][0] if answer["notes"] else ""
            found = corrections.NewCorrection(
                request.attempt, answer["corrected"], answer["english"], note, mistake
            )
            now = engine.clock()
            (kept,) = corrections.keep(engine.conn, body.language, "sentences", [found], now)
            if kept is not None and not kept.dismissed:
                answer["mistake"] = mistake
                answer["correction"] = kept.id
        return answer

    def practiced(language: Code) -> tuple[str, ...]:
        """The language's grammar points the owner set to Practice, in the catalog's order."""
        chosen = store.load_grammar(engine.conn)
        return tuple(p.id for p in grammar.points_for(language) if chosen.get(p.id) == "practice")

    async def top_up_sentences(language: Code, words: list[Entry]) -> None:
        if write_sentences is None:
            return
        await engine.refresh_lexicon(language)
        entries, full = engine.snapshot(language)
        days = engine.snapshot_days(language)
        held = frozenset(
            e.text
            for e in entries
            if e.tier != "unreviewed"
            and waiting_for_review(e, days)
            and e.text not in {w.text for w in words}
        )
        await sentences.top_up(
            engine.conn,
            language,
            words,
            lambda code, keep: engine.writing_lexicon(code, keep),
            full,
            held,
            write_sentences,
            engine.clock,
            sentences_writing,
            practiced(language),
        )

    @routes.post("/api/sentences", dependencies=authed)
    async def sentences_route(body: SentencesIn, background: BackgroundTasks) -> dict[str, Any]:
        """Never writes to Anki or grades a card: it only reads the snapshot of the deck."""
        entries, full = engine.snapshot(body.language)
        days = engine.snapshot_days(body.language)
        words = sentences.candidates(entries, days, engine.rng)
        reviewed = frozenset(e.text for e in reviewed_words(entries, days))
        served = sentences.serve(
            engine.conn,
            body.language,
            words,
            body.count,
            engine.clock(),
            reviewed,
            full,
            practiced(body.language),
        )
        if write_sentences is None:
            return {"sentences": served, "wait": "no_key"}
        wait = (
            None
            if served
            else sentences.wait_reason(
                engine.conn, body.language, words, engine.clock, sentences_writing
            )
        )
        background.add_task(top_up_sentences, body.language, words)
        return {"sentences": served, "wait": wait}

    return routes
