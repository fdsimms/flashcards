"""The weekly review's side here (week_store.py; docs/read-and-listen/architecture.md, "Weekly review"):
speaking time sent by the phone, and a week's time and misses in a language."""

from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field

from franki_reader import week_store
from franki_reader.languages import Code
from franki_reader.routes.context import AppContext

WEEK_DAYS = 7


class SpeakingIn(BaseModel):
    language: Code
    # A Situations conversation, or an audio lesson's turns.
    kind: Literal["situation", "lesson"]
    seconds: int = Field(ge=1, le=4 * 60 * 60)
    # The phone's id for it: one sent twice is kept once.
    key: str = Field(min_length=1, max_length=64)


class GrammarMissesOut(BaseModel):
    point: str
    name: str
    misses: int
    asked: int


class JournalMissesOut(BaseModel):
    kind: str
    name: str
    point: str | None
    count: int


class WeekOut(BaseModel):
    reading_seconds: int
    listening_seconds: int
    speaking_seconds: int
    grammar: list[GrammarMissesOut]
    journal: list[JournalMissesOut]


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine

    @routes.post("/api/speaking", status_code=204, dependencies=authed)
    async def log_speaking(body: SpeakingIn) -> Response:
        """Keeps time spent speaking, for the weekly review."""
        week_store.log_speaking(
            engine.conn, body.language, body.kind, body.seconds, body.key, engine.clock()
        )
        return Response(status_code=204)

    @routes.get("/api/week", dependencies=authed, response_model=WeekOut)
    async def get_week(language: Code, start: str) -> WeekOut:
        """A study week in a language, from `start` (the phone's start of its study week, an ISO time
        with its offset) for seven days: time spent reading, listening and speaking, and the grammar
        points and journal corrections missed most."""
        try:
            at = datetime.fromisoformat(start)
        except ValueError as e:
            raise HTTPException(422, "The week's start isn't a time.") from e
        begin = at.astimezone(UTC).replace(tzinfo=None) if at.tzinfo else at
        end = begin + timedelta(days=WEEK_DAYS)
        time = week_store.week_time(engine.conn, language, begin, end)
        return WeekOut(
            reading_seconds=time.reading_seconds,
            listening_seconds=time.listening_seconds,
            speaking_seconds=time.speaking_seconds,
            grammar=[
                GrammarMissesOut(point=g.point, name=g.name, misses=g.misses, asked=g.asked)
                for g in week_store.grammar_misses(engine.conn, language, begin, end)
            ],
            journal=[
                JournalMissesOut(kind=j.kind, name=j.name, point=j.point, count=j.count)
                for j in week_store.journal_misses(engine.conn, language, begin, end)
            ],
        )

    return routes
