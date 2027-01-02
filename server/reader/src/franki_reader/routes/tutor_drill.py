"""What a drill with the tutor asks (tutor_drill.py). The drill itself is a situation like any other (routes/situations.py)."""

from typing import Annotated, Any

from fastapi import APIRouter, HTTPException
from franki_speech.icons import drawing_of
from pydantic import BaseModel, Field, StringConstraints

from franki_reader import drilled, store, tutor_drill
from franki_reader.languages import Code
from franki_reader.reader import render_sentence
from franki_reader.routes.context import NO_CLAUDE, AppContext
from franki_reader.situations import SituationFailed

Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class DrillUse(BaseModel):
    """One thing a word is used for: `word` is what has to be said, `where` where it goes."""

    key: str = Field(pattern=r"^[\w-]{1,20}$")
    word: Short
    means: Short
    text: Short
    english: Short
    where: Short


class DrillUsesIn(BaseModel):
    language: Code
    # What the learner wants to drill, in their own words.
    typed: str = Field(min_length=1, max_length=100)


class DrillUsesOut(BaseModel):
    word: str
    means: str
    uses: list[DrillUse]


class DrillIn(BaseModel):
    language: Code
    uses: list[DrillUse] = Field(min_length=1, max_length=tutor_drill.MAX_USES)
    # How many rounds of each use by itself, and how many with all of them mixed.
    each: int = Field(ge=0, le=tutor_drill.MAX_ROUNDS)
    mixed: int = Field(ge=1, le=tutor_drill.MAX_ROUNDS)
    # The answers of the ones they've had, for more of a drill that's going on.
    avoid: list[Annotated[str, StringConstraints(max_length=tutor_drill.MAX_ANSWER)]] = Field(
        default_factory=list, max_length=tutor_drill.MAX_AVOID
    )


class DrillCue(BaseModel):
    """What's on the pad to answer with: a drawing by name, or a word and what it means."""

    drawing: str
    word: str
    english: str


class DrillRound(BaseModel):
    use: str
    # With all the uses mixed, where nothing says which one it takes.
    mixed: bool
    kind: drilled.Kind
    ask: str
    ask_english: str
    tell: str
    cues: list[DrillCue]
    answer: str
    answer_english: str
    also: list[str]
    glosses: dict[str, str]
    # The answer word by word, for the app to see which use it has.
    words: list[dict[str, Any]]


class DrillOut(BaseModel):
    rounds: list[DrillRound]
    # Every drawing in them, by name.
    drawings: dict[str, str]


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine
    find = ctx.find_uses
    write = ctx.write_rounds
    no_claude = NO_CLAUDE.replace("check your writing", "play a situation")

    @routes.post("/api/situations/drill/uses", dependencies=authed, response_model=DrillUsesOut)
    async def situation_drill_uses(body: DrillUsesIn) -> dict[str, Any]:
        """What the learner typed, as something to drill: how it's said, what it means, and the uses there are of it."""
        if find is None:
            raise HTTPException(503, no_claude)
        try:
            got, used = await tutor_drill.find_uses(
                find, body.language, " ".join(body.typed.split())
            )
        except SituationFailed as e:
            ctx.keep_failed_cost("situations", body.language, e.usage)
            raise HTTPException(503, str(e)) from e
        store.save_call_cost(
            engine.conn, "situations", body.language, engine.clock(), used.cost_usd()
        )
        if got is None:
            raise HTTPException(422, "That isn't something to drill. Type a word or a phrase.")
        return got

    @routes.post("/api/situations/drill", dependencies=authed, response_model=DrillOut)
    async def situation_drill(body: DrillIn) -> dict[str, Any]:
        """Every round of a drill, or more of one that's going on. Never writes to Anki or grades a card."""
        if write is None:
            raise HTTPException(503, no_claude)
        language = body.language
        entries, checker = engine.writing_lexicon(language)
        # Without their meanings, since several requests each have the list.
        words = ", ".join(sorted({e.text for e in entries if e.tier != "unreviewed"}))
        try:
            rounds, used = await tutor_drill.write_drill(
                write,
                language,
                words,
                checker,
                [tutor_drill.Use(**u.model_dump()) for u in body.uses],
                body.each,
                body.mixed,
                body.avoid,
            )
        except SituationFailed as e:
            ctx.keep_failed_cost("situations", language, e.usage)
            raise HTTPException(503, str(e)) from e
        store.save_call_cost(engine.conn, "situations", language, engine.clock(), used.cost_usd())
        snapshot, lexicon = engine.snapshot(language)
        translits = {e.text: e.translit for e in snapshot if e.translit}
        meanings, ipa = engine.meanings(language), engine.ai_ipa(language)
        names = {c["drawing"] for r in rounds for c in r["cues"] if c["drawing"]}
        return {
            "rounds": [
                {
                    **r,
                    "words": render_sentence(
                        r["answer"], lexicon, {**meanings, **r["glosses"]}, translits, ipa
                    ),
                }
                for r in rounds
            ],
            "drawings": {n: d for n in sorted(names) if (d := drawing_of(n))},
        }

    return routes
