"""The places of role-plays with the tutor (role_play.py). The conversation in one is a situation like any other
(routes/situations.py)."""

from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Path, Response
from pydantic import BaseModel, Field

from franki_reader import acting, character_voices, role_play, store
from franki_reader.clips import speak_clip
from franki_reader.languages import Code
from franki_reader.reader import render_sentence
from franki_reader.routes.context import NO_CLAUDE, AppContext
from franki_reader.situations import SituationFailed

DrawingName = Annotated[str, Path(pattern=r"^[a-z0-9-]{1,40}$")]


class PlaceIn(BaseModel):
    language: Code
    # Where the learner wants to go: a scene's name, or their own words.
    place: str = Field(min_length=1, max_length=200)
    # Whether to record what she says before they go.
    speak: bool = False


class Worn(BaseModel):
    top: role_play.Top
    color: role_play.Color
    over: role_play.Over
    over_color: role_play.Color
    head: role_play.Head
    head_color: role_play.Color


class Standing(BaseModel):
    drawing: str
    where: role_play.Where
    size: role_play.Size


class StageOut(BaseModel):
    """What a place looks like, in the parts the app draws."""

    mood: role_play.Mood
    sky: role_play.Sky
    ground: role_play.Ground
    lights: bool
    front: role_play.Front
    wears: Worn
    behind: list[Standing]
    # What's on the table or counter in front of her.
    table: list[str]


class ThingToDraw(BaseModel):
    name: str = Field(pattern=r"^[a-z0-9-]{1,40}$")
    what: str = Field(min_length=1, max_length=role_play.MAX_WHAT)


class PlaceOut(BaseModel):
    title: str
    # Who the learner is there, and who the tutor plays.
    you: str
    who: str
    # What there is to get done, in the order it would come up.
    goals: list[str]
    # What she knows of the place, sent back with each turn and never shown.
    facts: list[str]
    stage: StageOut
    # Every drawing in `stage` that there is already, by name.
    drawings: dict[str, str]
    # The ones of those Claude drew for an earlier place, which the learner can say look wrong.
    made: list[str]
    # The ones there are none of, for `/api/situations/place/drawings`.
    to_draw: list[ThingToDraw]
    # What the tutor says before they go there, as a turn's line is (`/api/situations/turn`).
    ready: dict[str, Any]


class DrawIn(BaseModel):
    language: Code
    things: list[ThingToDraw] = Field(min_length=1, max_length=role_play.MAX_NEW)


class DrawOut(BaseModel):
    # By name; one that couldn't be drawn isn't there.
    drawings: dict[str, str]


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine
    write_place = ctx.write_place
    draw_things = ctx.draw_things

    async def ready(language: Code, speak: bool) -> tuple[dict[str, Any], int]:
        """Her line before they go, and the characters Azure billed for it: none once it's been recorded."""
        line, english = acting.READY
        voice = character_voices.voice_for(
            language, acting.TUTOR, "female", engine.voices_for(language)
        )
        audio, chars = (
            await speak_clip(engine, ctx.clips, language, "female", line, voice=voice)
            if speak
            else (None, 0)
        )
        snapshot, lexicon = engine.snapshot(language)
        words = render_sentence(
            line,
            lexicon,
            {**engine.meanings(language), **acting.GLOSSES},
            {e.text: e.translit for e in snapshot if e.translit},
            engine.ai_ipa(language),
        )
        return {
            "line": line,
            "english": english,
            "words": words,
            "unknown": [],
            "done": False,
            "repeat": False,
            "audio": audio,
            "voice": voice,
        }, chars

    @routes.post("/api/situations/place", dependencies=authed, response_model=PlaceOut)
    async def situation_place(body: PlaceIn) -> dict[str, Any]:
        """A place for a role-play: who is there, what to get done, and what it looks like. Never writes to Anki or
        grades a card."""
        if write_place is None:
            raise HTTPException(503, NO_CLAUDE.replace("check your writing", "play a situation"))
        entries, _ = engine.writing_lexicon(body.language)
        known = sum(e.tier != "unreviewed" for e in entries)
        try:
            place, used = await role_play.write_place(
                write_place,
                body.language,
                " ".join(body.place.split()),
                known,
                role_play.kept_drawings(engine.conn),
            )
        except SituationFailed as e:
            ctx.keep_failed_cost("situations", body.language, e.usage)
            raise HTTPException(503, str(e)) from e
        line, chars = await ready(body.language, body.speak)
        store.save_call_cost(
            engine.conn, "situations", body.language, engine.clock(), used.cost_usd(), chars
        )
        return {**place, "ready": line}

    @routes.post("/api/situations/place/drawings", dependencies=authed, response_model=DrawOut)
    async def situation_drawings(body: DrawIn) -> DrawOut:
        """Draws what a place needs that there is no drawing of, which takes a while, so the app asks while the learner
        reads what there is to do. Each is kept for the next place that has one."""
        kept = role_play.kept_drawings(engine.conn)
        out = {t.name: kept[t.name] for t in body.things if t.name in kept}
        missing = {t.name: t.what for t in body.things if t.name not in kept}
        if missing and draw_things is not None:
            drawn, used = await role_play.draw_things(draw_things, missing)
            role_play.keep_drawings(engine.conn, drawn, engine.clock())
            if used is not None:
                store.save_call_cost(
                    engine.conn, "situations", body.language, engine.clock(), used.cost_usd()
                )
            out |= drawn
        return DrawOut(drawings=out)

    @routes.delete("/api/situations/place/drawings/{name}", status_code=204, dependencies=authed)
    async def situation_drawing_wrong(name: DrawingName) -> Response:
        """The learner says a drawing looks wrong, so it's drawn anew the next time. One that isn't there is as good as
        deleted."""
        role_play.drop_drawing(engine.conn, name)
        return Response(status_code=204)

    return routes
