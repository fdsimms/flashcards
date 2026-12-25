"""The course unit the learner is on (course_unit.py; docs/read-and-listen/architecture.md, Stories: a
course unit's episode)."""

from typing import Annotated

from fastapi import APIRouter, Response
from pydantic import BaseModel, Field

from franki_reader import course_unit
from franki_reader.languages import Code
from franki_reader.routes.context import AppContext


class CourseUnitIn(BaseModel):
    id: str = Field(min_length=1, max_length=60)
    title: str = Field(max_length=100)
    # What the learner can do by its end, starting with the verb.
    goal: str = Field(max_length=300)
    scene: str = Field(max_length=200)
    # The unit's words the learner has started, as the deck has them.
    words: list[Annotated[str, Field(max_length=200)]] = Field(max_length=100)


class CourseUnitBody(BaseModel):
    language: Code
    # None once every unit has been started, or with no course in the language.
    unit: CourseUnitIn | None


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    engine = ctx.engine

    @routes.put("/api/course-unit", status_code=204, dependencies=ctx.authed)
    async def set_course_unit(body: CourseUnitBody) -> Response:
        """Kept for the next episode of the language's pinned story. Nothing is written for it now."""
        unit = None
        if body.unit is not None:
            words = (" ".join(w.split()) for w in body.unit.words)
            unit = course_unit.CourseUnit(
                body.unit.id,
                body.unit.title.strip(),
                body.unit.goal.strip().rstrip("."),
                body.unit.scene.strip(),
                tuple(dict.fromkeys(w for w in words if w)),
            )
        course_unit.save(engine.conn, body.language, unit, engine.clock())
        return Response(status_code=204)

    return routes
