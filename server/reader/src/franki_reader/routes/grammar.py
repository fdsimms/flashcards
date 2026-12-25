"""Grammar points and the choices on them, drills, the forms a word can be marked as, and the
text difficulty."""

import random
from dataclasses import replace
from typing import Annotated, Any, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query
from pydantic import BaseModel, Field

from franki_reader import clips as clips_module
from franki_reader import (
    drills,
    exposure,
    form_primers,
    grammar,
    grammar_lessons,
    store,
)
from franki_reader.difficulty import EASIER_FLOOR, HARDER_FLOOR, STANDARD_FLOOR
from franki_reader.generator import PRACTICE_WORDS
from franki_reader.languages import (
    LANGUAGES,
    Code,
)
from franki_reader.routes.context import NO_CLAUDE, AppContext
from franki_reader.routes.views import instant, seen_json


class GrammarChoice(BaseModel):
    # "unset" takes the choice back, so a point with a grammar card follows its card again.
    state: Literal["practice", "avoid", "normal", "unset"]


class GrammarLevelIn(BaseModel):
    through: int = Field(ge=1, le=5)  # 5 is N5 (the easiest) up to 1 for N1


class GrammarStretchIn(BaseModel):
    uses: int = Field(ge=grammar.MIN_UNSET_USES, le=grammar.MAX_UNSET_USES)


class DrillsIn(BaseModel):
    points: list[str]
    count: int = Field(default=10, ge=1, le=drills.MAX_DRILL)


class DifficultyIn(BaseModel):
    level: Literal["harder", "standard", "easier"]


class GrammarAnswerIn(BaseModel):
    point: str = Field(max_length=80)
    drill: str = Field(max_length=80)
    kind: str = Field(max_length=20)
    correct: bool
    answered_at: str = Field(max_length=40)


class GrammarAnswersIn(BaseModel):
    answers: list[GrammarAnswerIn] = Field(max_length=2000)


def rotation_json(swap: store.Rotation) -> dict[str, Any]:
    """A swap for the shelf's notice, with the points' names (rotation.py)."""

    def point(pid: str) -> dict[str, str] | None:
        found = grammar.POINTS.get(pid)
        return {"id": pid, "name": found.name} if found else None

    return {
        "id": swap.id,
        "language": swap.language,
        "graduated": point(swap.graduated),
        "started": point(swap.started) if swap.started else None,
        "texts": swap.texts,
        "days": swap.days,
        "drill_right": swap.drill_right,
        "drill_asked": swap.drill_asked,
        "at": instant(swap.at),
    }


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine
    write_drills = ctx.write_drills
    write_grammar_lesson = ctx.write_grammar_lesson
    clips = ctx.clips
    # Points whose drill questions are being written, shared by every request (drills.top_up).
    drills_writing: set[str] = set()

    def grammar_points() -> dict[str, Any]:
        language = engine.language()
        choices = store.load_grammar(engine.conn)
        seen = engine.grammar_exposure(language)
        cards = store.card_grammar(engine.conn)
        return {
            "max_practice": grammar.MAX_PRACTICE,
            # The points follow the grammar cards (a course language with some): the screen says so.
            "follows_cards": store.follows_cards(engine.conn, language),
            # The known points the next texts are asked to work in, least seen first.
            "least": list(engine.review_points(language)),
            "stretch": {
                "uses": store.load_difficulty(engine.conn, language).unset_uses,
                # What to suggest practicing when the dial goes up, null when every point is
                # practiced or known.
                "next": (
                    {"id": nxt.id, "name": nxt.name}
                    if not store.follows_cards(engine.conn, language)
                    and (nxt := grammar.next_to_learn(language, choices))
                    else None
                ),
            },
            "points": [
                {
                    "id": p.id,
                    "name": p.name,
                    "note": p.note,
                    "example": p.example,
                    "state": choices.get(p.id, "unset"),
                    # It has a grammar card, which sets Practice and Know it (store.from_cards).
                    "has_card": p.id in cards,
                    # How far that card has come, so the screen credits it only with what it set.
                    "card": cards.get(p.id),
                    "seen": seen_json(seen[p.id]),
                    # The JLPT level, 5 for N5 up to 1 for N1; left out for a language with none.
                    **({"jlpt": p.jlpt} if p.jlpt else {}),
                }
                for p in grammar.points_for(language)
            ],
        }

    @routes.get("/api/grammar", dependencies=authed)
    async def get_grammar() -> dict[str, Any]:
        return grammar_points()

    @routes.get("/api/grammar/choices", dependencies=authed)
    async def get_grammar_choices() -> dict[str, Any]:
        # Every language's, not just the one being read: Forms practice asks for the deck's.
        choices = store.load_grammar(engine.conn)
        return {
            "choices": {pid: state for pid, state in choices.items() if pid in grammar.POINTS},
            # Know it only by the catalog's default: not drilled until the owner chooses.
            "defaults": sorted(store.default_grammar(engine.conn)),
            # How far each point's grammar card has come, for the points with one.
            "cards": store.card_grammar(engine.conn),
        }

    async def top_up_drills(point_ids: tuple[str, ...]) -> None:
        if write_drills is not None:
            await drills.top_up(
                engine.conn, engine.snapshot, write_drills, point_ids, engine.clock, drills_writing
            )

    @routes.post("/api/drills", dependencies=authed)
    async def drill(body: DrillsIn, background: BackgroundTasks) -> dict[str, Any]:
        points = tuple(dict.fromkeys(body.points))
        questions = drills.serve(
            engine.conn, engine.snapshot, points, body.count, engine.clock(), engine.rng
        )
        # A word_named point's rivals supply some of its questions, so their stock is written too.
        background.add_task(top_up_drills, drills.with_rivals(points))
        asked = {q.get("for", q["point"]) for q in questions}
        return {
            "questions": questions,
            # Points that got no question: not in this server's catalog, or nothing read and no
            # questions written yet (being written now when Claude is set up).
            "missing": [p for p in points if p not in asked],
            "writing": write_drills is not None,
        }

    @routes.get("/api/forms", dependencies=authed)
    async def get_forms(language: Code) -> dict[str, Any]:
        """The primers for a language's word forms (the chip on a word's popup opens one). Static:
        nothing here asks Claude."""
        return {"forms": list(form_primers.primers(language))}

    @routes.post("/api/grammar/answers", dependencies=authed)
    async def grammar_answers(body: GrammarAnswersIn) -> dict[str, Any]:
        """Practice answers from the phone, so rotation can tell when a point is learned. Sent again
        after a failure, so one already kept is skipped; a point this server doesn't know is too."""
        saved = store.add_grammar_answers(
            engine.conn,
            (
                store.GrammarAnswer(a.point, a.drill, a.kind, a.correct, a.answered_at)
                for a in body.answers
                if a.point in grammar.POINTS
            ),
        )
        return {"saved": saved}

    @routes.get("/api/grammar/written", dependencies=authed)
    async def grammar_written() -> dict[str, Any]:
        """The grammar points Claude wrote (written_points.py), every language's, in the catalog's
        own fields, for the app to put beside the catalog it bundles."""
        return {
            "points": [
                {
                    "id": p.id,
                    "language": p.language,
                    "name": p.name,
                    "note": p.note,
                    "example": p.example,
                    "explanation": p.explanation,
                    "related": list(p.related),
                    "level": p.level,
                    "word_named": p.word_named,
                }
                for p in store.written_points(engine.conn)
            ]
        }

    @routes.get("/api/grammar/rotations", dependencies=authed)
    async def grammar_rotations() -> dict[str, Any]:
        """The language's automatic grammar swaps not closed or undone yet, for the shelf."""
        swaps = store.new_rotations(engine.conn, engine.language())
        return {"rotations": [rotation_json(r) for r in swaps]}

    @routes.post("/api/grammar/rotations/{rotation_id}/dismiss", dependencies=authed)
    async def dismiss_rotation(rotation_id: int) -> dict[str, Any]:
        if store.get_rotation(engine.conn, rotation_id) is None:
            raise HTTPException(404, "No such change.")
        store.set_rotation_state(engine.conn, rotation_id, "dismissed")
        return {"ok": True}

    @routes.post("/api/grammar/rotations/{rotation_id}/undo", dependencies=authed)
    async def undo_rotation(rotation_id: int) -> dict[str, Any]:
        if store.get_rotation(engine.conn, rotation_id) is None:
            raise HTTPException(404, "No such change.")
        if (why := engine.undo_rotation(rotation_id)) is not None:
            raise HTTPException(409, why)
        return {"ok": True}

    async def lesson_json(point: grammar.Point, background: BackgroundTasks) -> dict[str, Any]:
        """A point's lesson as the app shows it: its examples, each with its recording's key for
        `/api/situations/audio/{key}` (recorded again when the clip cache has dropped it, None when
        it can't be), or the write under way or failed. Asking for a lesson that has none starts
        one."""
        lesson = store.get_grammar_lesson(engine.conn, point.id)
        if lesson is None:
            if write_grammar_lesson is None:
                raise HTTPException(503, NO_CLAUDE.replace("check your writing", "write a lesson"))
            start_lesson(point.id, background)
            return {"status": "writing", "note": "", "examples": []}
        examples = []
        for ex in lesson.examples:
            key, chars = await clips_module.speak_clip(
                engine, clips, point.language, grammar_lessons.VOICE_GENDER, ex["line"]
            )
            if chars:
                store.save_call_cost(
                    engine.conn, "grammar_lessons", point.language, engine.clock(), 0.0, chars
                )
            examples.append({**ex, "audio": key})
        return {"status": lesson.status, "note": lesson.note, "examples": examples}

    def start_lesson(point_id: str, background: BackgroundTasks) -> None:
        if write_grammar_lesson is None:
            return
        if store.start_grammar_lesson(engine.conn, point_id, engine.clock()):
            background.add_task(
                grammar_lessons.write_lesson,
                engine.conn,
                engine.snapshot,
                write_grammar_lesson,
                point_id,
                engine.clock(),
            )

    @routes.get("/api/grammar/{point_id}/lesson", dependencies=authed)
    async def get_grammar_lesson(point_id: str, background: BackgroundTasks) -> dict[str, Any]:
        point = grammar.POINTS.get(point_id)
        if point is None:
            raise HTTPException(404, "No such grammar point.")
        return await lesson_json(point, background)

    @routes.post("/api/grammar/{point_id}/lesson", dependencies=authed)
    async def rewrite_grammar_lesson(point_id: str, background: BackgroundTasks) -> dict[str, Any]:
        """Writes the lesson's examples again (after a failure, or for fresh ones)."""
        point = grammar.POINTS.get(point_id)
        if point is None:
            raise HTTPException(404, "No such grammar point.")
        if write_grammar_lesson is None:
            raise HTTPException(503, NO_CLAUDE.replace("check your writing", "write a lesson"))
        start_lesson(point.id, background)
        return await lesson_json(point, background)

    @routes.get("/api/grammar/{point_id}", dependencies=authed)
    async def get_grammar_point(
        point_id: str,
        examples: Annotated[int, Query(ge=1, le=6)] = exposure.EXAMPLES,
        shuffle: int | None = None,
    ) -> dict[str, Any]:
        # After /api/grammar/choices, so "choices" isn't taken for a point's id.
        point = grammar.POINTS.get(point_id)
        if point is None:
            raise HTTPException(404, "No such grammar point.")
        choices = store.load_grammar(engine.conn)
        _, lexicon = engine.snapshot(point.language)
        return {
            "id": point.id,
            "state": choices.get(point.id, "unset"),
            # Know it by the catalog's default rather than the owner's choice.
            "default": point.id in store.default_grammar(engine.conn),
            "has_card": point.id in store.card_grammar(engine.conn),
            "max_practice": grammar.MAX_PRACTICE,
            "seen": seen_json(engine.grammar_exposure(point.language)[point.id]),
            "choices": {
                p.id: choices.get(p.id, "unset") for p in grammar.points_for(point.language)
            },
            "examples": [
                {
                    "text_id": e.text_id,
                    "title": e.title,
                    "line": e.line,
                    "english": e.english,
                    "words": list(e.words),
                }
                for e in exposure.examples(
                    engine.conn,
                    lexicon,
                    point.id,
                    examples,
                    None if shuffle is None else random.Random(shuffle),
                )
            ],
        }

    # Before /api/grammar/{point_id}, which would take "stretch" for a point.
    @routes.put("/api/grammar/stretch", dependencies=authed)
    async def set_grammar_stretch(body: GrammarStretchIn) -> dict[str, Any]:
        language = engine.language()
        current = store.load_difficulty(engine.conn, language)
        store.save_difficulty(engine.conn, replace(current, unset_uses=body.uses), language)
        return grammar_points()

    @routes.put("/api/difficulty", dependencies=authed)
    async def set_difficulty(body: DifficultyIn) -> dict[str, Any]:
        """Text difficulty for the current language (Settings: Harder 93%, Standard 95% or Easier
        97% known words), from the next text written. Answers as `next` in GET /api/progress does."""
        language = engine.language()
        current = store.load_difficulty(engine.conn, language)
        floor = {"harder": HARDER_FLOOR, "standard": STANDARD_FLOOR, "easier": EASIER_FLOOR}[
            body.level
        ]
        changed = replace(current, floor=floor)
        store.save_difficulty(engine.conn, changed, language)
        return {
            "floor": changed.floor,
            "stretch": PRACTICE_WORDS["dialogue"],
            "story_stretch": PRACTICE_WORDS["story"],
        }

    # Before /api/grammar/{point_id}, which would take "level" for a point.
    @routes.put("/api/grammar/level", dependencies=authed)
    async def set_grammar_level(body: GrammarLevelIn) -> dict[str, Any]:
        language = engine.language()
        changes = grammar.level_choices(language, body.through, store.load_grammar(engine.conn))
        if not changes:
            raise HTTPException(422, f"{LANGUAGES[language].name} has no JLPT levels.")
        store.set_grammar_many(engine.conn, changes, engine.clock())
        return grammar_points()

    @routes.put("/api/grammar/{point_id}", dependencies=authed)
    async def choose_grammar(
        point_id: str, body: GrammarChoice, background: BackgroundTasks
    ) -> dict[str, Any]:
        point = grammar.POINTS.get(point_id)
        if point is None:
            raise HTTPException(404, "No such grammar point.")
        if body.state != "unset" and point_id in store.card_grammar(engine.conn):
            # The app doesn't offer it; an older one still does.
            raise HTTPException(
                409, "This grammar point follows its grammar card, so it can't be set here."
            )
        choices = store.load_grammar(engine.conn)
        practiced = [
            pid
            for pid, state in choices.items()
            if state == "practice"
            and pid != point_id
            and pid in grammar.POINTS
            and grammar.POINTS[pid].language == point.language
        ]
        if body.state == "practice" and len(practiced) >= grammar.MAX_PRACTICE:
            raise HTTPException(
                422,
                f"Practice at most {grammar.MAX_PRACTICE} at a time. Set one to Know it first.",
            )
        store.set_grammar_many(
            engine.conn, {point_id: None if body.state == "unset" else body.state}, engine.clock()
        )
        if body.state in ("practice", "normal"):
            # Drilled from now on (docs/grammar.md, step 5): its questions are written ahead.
            background.add_task(top_up_drills, (point_id,))
        return grammar_points()

    return routes
