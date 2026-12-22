"""What the learner can do, for Your level (ability.py): reading speed and understanding by ear."""

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from franki_reader import ability, by_ear
from franki_reader.languages import Code
from franki_reader.routes.context import AppContext
from franki_reader.study_day import study_day

EAR_WEEKS = 8


class ReadingSpeedOut(BaseModel):
    # The study day it was read on.
    day: str
    words_a_minute: float


class EarWeekOut(BaseModel):
    # How many weeks before the one asked about: 0 is that week.
    weeks_ago: int
    right: int
    asked: int


class AbilityOut(BaseModel):
    # The latest texts read, oldest first.
    speeds: list[ReadingSpeedOut]
    # The weeks with questions answered by ear, oldest first.
    by_ear: list[EarWeekOut]


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    engine = ctx.engine

    @routes.get("/api/ability", dependencies=ctx.authed)
    async def get_ability(language: Code, start: str) -> AbilityOut:
        """How fast the language's latest texts were read, and for the study week from `start` (the
        phone's start of its week, an ISO time with its offset) and the seven before it, how many of
        the questions asked before a text's words were seen were right."""
        try:
            at = datetime.fromisoformat(start)
        except ValueError as e:
            raise HTTPException(422, "The week's start isn't a time.") from e
        begin = at.astimezone(UTC).replace(tzinfo=None) if at.tzinfo else at
        weeks = by_ear.weeks(engine.conn, language, begin, EAR_WEEKS)
        return AbilityOut(
            speeds=[
                ReadingSpeedOut(
                    day=str(study_day(s.at, engine.rollover(), engine.zone)),
                    words_a_minute=round(s.words_a_minute, 1),
                )
                for s in ability.reading_speeds(engine.conn, language)
            ],
            by_ear=[
                EarWeekOut(weeks_ago=len(weeks) - 1 - i, right=w.right, asked=w.asked)
                for i, w in enumerate(weeks)
                if w.asked
            ],
        )

    return routes
