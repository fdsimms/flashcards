"""A course unit's Listening and Replying cards: what they ask, and a reply corrected (unit_cards.py)."""

from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel, Field

from franki_reader import corrections, store, unit_cards
from franki_reader.languages import Code, Gender
from franki_reader.routes.context import NO_CLAUDE, AppContext
from franki_reader.routes.talk import TalkMistakeOut
from franki_reader.situations import SituationFailed
from franki_reader.speaker import Speaker, learner_of


class UnitWordIn(BaseModel):
    text: str = Field(min_length=1, max_length=100)
    english: str = Field(max_length=200)


class UnitIn(BaseModel):
    """The unit as the course has it (src/tools/courses.ts)."""

    id: str = Field(min_length=1, max_length=60)
    title: str = Field(min_length=1, max_length=120)
    goal: str = Field(max_length=300)
    scene: str = Field(max_length=300)
    points: list[str] = Field(default_factory=list, max_length=20)
    words: list[UnitWordIn] = Field(default_factory=list, max_length=80)


class UnitCardsIn(BaseModel):
    language: Code
    kind: unit_cards.Kind
    unit: UnitIn


class PersonOut(BaseModel):
    name: str
    gender: Gender
    # The Azure voice that says their lines, as chosen in Settings now.
    voice: str


class SaidOut(BaseModel):
    speaker: int  # an index into `people`
    text: str
    english: str


class ConversationOut(BaseModel):
    context: str
    people: list[PersonOut]
    lines: list[SaidOut]
    question: str
    choices: list[str]
    answer: int  # an index into `choices`
    line: int  # the index of the line that has the answer in it
    why: str  # the right answer as a sentence


class OpenerOut(BaseModel):
    who: str
    gender: Gender
    voice: str
    place: str
    text: str
    english: str
    example: str
    example_english: str
    # What they say back to the example.
    reply: str
    reply_english: str


class UnitCardsOut(BaseModel):
    # ready: the set is here. writing: ask again later. failed: not for now, and tried again when asked
    # later. off: the server has no Claude key.
    state: Literal["ready", "writing", "failed", "off"]
    conversations: list[ConversationOut] = Field(default_factory=list)
    openers: list[OpenerOut] = Field(default_factory=list)


class ReplyIn(BaseModel):
    language: Code
    unit: UnitIn
    who: str = Field(min_length=1, max_length=60)
    place: str = Field(max_length=100)
    gender: Gender
    # What was said to the learner, and what the learner answered.
    text: str = Field(min_length=1, max_length=200)
    english: str = Field(max_length=200)
    said: str = Field(min_length=1, max_length=unit_cards.MAX_SAID)
    # Out loud: the phone's speech recognition wrote it down.
    spoken: bool = False
    # The learner's own forms (speaker.py), and Thai's polite ending.
    speaker: Speaker | None = None
    particle: Literal["khrap", "kha"] | None = None


class ReplyOut(BaseModel):
    # The answer as it was taken: in the language's script, a misheard word put right.
    said: str
    right: bool
    corrected: str  # empty when it couldn't be understood
    corrected_english: str
    note: str
    # Something the unit teaches was wrong, or the line wasn't answered: Again is the rating that fits.
    missed: bool
    # What they say back; empty when there's nothing to say.
    reply: str
    reply_english: str
    # What kind of mistake it was, None when Claude named none, and the correction's id where it's kept
    # (corrections.py), to mark it as no mistake with.
    mistake: TalkMistakeOut | None
    correction: int | None


def _unit(unit: UnitIn) -> unit_cards.Unit:
    return unit_cards.Unit(
        id=unit.id,
        title=unit.title,
        goal=unit.goal,
        scene=unit.scene,
        points=tuple(unit.points),
        words=tuple((w.text, w.english) for w in unit.words),
    )


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    engine = ctx.engine
    # Sets being written, shared by every request (unit_cards.write_set).
    writing: set[unit_cards.Key] = set()

    async def write_set(language: Code, kind: unit_cards.Kind, unit: unit_cards.Unit) -> None:
        if ctx.write_unit_cards is not None:
            await unit_cards.write_set(
                engine.conn,
                engine.snapshot,
                ctx.write_unit_cards,
                ctx.check_unit_cards,
                language,
                kind,
                unit,
                engine.clock,
                writing,
            )

    @routes.post("/api/unit-cards", dependencies=ctx.authed)
    async def get_unit_cards(body: UnitCardsIn, background: BackgroundTasks) -> UnitCardsOut:
        """What a unit's Listening or Replying card asks, written in the background the first time it's
        asked for. Reads nothing of the deck but its words, and grades nothing."""
        key: unit_cards.Key = (body.language, body.unit.id, body.kind)
        state, items = unit_cards.state_of(
            engine.conn, key, engine.clock(), ctx.write_unit_cards is not None, writing
        )
        if state == "writing" and key not in writing:
            background.add_task(write_set, body.language, body.kind, _unit(body.unit))
        voices = engine.voices_for(body.language)

        def voiced(person: dict[str, Any]) -> dict[str, Any]:
            return {**person, "voice": voices[person["gender"]]}

        if body.kind == "listening":
            found = [{**i, "people": [voiced(p) for p in i["people"]]} for i in items]
            return UnitCardsOut.model_validate({"state": state, "conversations": found})
        return UnitCardsOut.model_validate({"state": state, "openers": [voiced(i) for i in items]})

    @routes.post("/api/unit-cards/reply", dependencies=ctx.authed)
    async def check_reply(body: ReplyIn) -> ReplyOut:
        """The learner's answer to a Replying card's line, corrected, and what the person says back. A
        correction is kept with the others (corrections.py). Never grades a card."""
        if ctx.check_unit_reply is None:
            raise HTTPException(503, NO_CLAUDE.replace("your writing", "your reply"))
        reply = unit_cards.Reply(
            language=body.language,
            unit=_unit(body.unit),
            who=" ".join(body.who.split()),
            place=" ".join(body.place.split()),
            gender=body.gender,
            text=" ".join(body.text.split()),
            english=" ".join(body.english.split()),
            said=" ".join(body.said.split()),
            spoken=body.spoken,
            learner=learner_of(body.language, body.speaker, body.particle),
        )
        try:
            answer, used = await unit_cards.corrected_reply(ctx.check_unit_reply, reply)
        except SituationFailed as e:
            ctx.keep_failed_cost("unit_cards", body.language, e.usage)
            raise HTTPException(503, str(e)) from e
        now = engine.clock()
        store.save_call_cost(engine.conn, "unit_cards", body.language, now, used.cost_usd())
        read = unit_cards.read_reply(answer, reply)
        found = unit_cards.corrections_of(read)
        kept = corrections.keep(engine.conn, body.language, "replies", found, now)
        correction = next((k.id for k in kept if k is not None and not k.dismissed), None)
        return ReplyOut.model_validate({**read, "correction": correction})

    return routes
