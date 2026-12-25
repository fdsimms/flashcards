"""The weekly review's side here (week_store.py; docs/read-and-listen/architecture.md, "Weekly review"):
speaking time and the time videos and episodes played, sent by the phone, and a week's time and misses
in a language."""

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
    # A Situations conversation, an audio lesson's turns, or a One-minute talk.
    kind: Literal["situation", "lesson", "talk"]
    seconds: int = Field(ge=1, le=4 * 60 * 60)
    # The phone's id for it: one sent twice is kept once.
    key: str = Field(min_length=1, max_length=64)


class HeardMediaIn(BaseModel):
    """Time a video or a podcast episode played, sent as it stops."""

    language: Code
    kind: Literal["video", "podcast"]
    seconds: int = Field(ge=1, le=4 * 60 * 60)
    # The phone's id for it: one sent twice is kept once.
    key: str = Field(min_length=1, max_length=64)


class MissIn(BaseModel):
    # The phone's id for it: one sent twice is kept once.
    key: str = Field(min_length=1, max_length=200)
    language: Code
    # The reason given on Again, or a Forms practice miss.
    source: Literal["card", "forms"]
    reason: str = Field(min_length=1, max_length=40)
    # When, as the phone has it (an ISO time).
    at: str = Field(min_length=10, max_length=40)


class MissesIn(BaseModel):
    misses: list[MissIn] = Field(max_length=500)


class MissCountOut(BaseModel):
    source: str
    reason: str
    count: int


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
    # The reasons given on Again and Forms practice misses, sent by the phone.
    misses: list[MissCountOut]
    grammar: list[GrammarMissesOut]
    journal: list[JournalMissesOut]
    # What Situations, Sentences, One-minute talk and Replying cards corrected, each counted as the journal's.
    situations: list[JournalMissesOut]
    sentences: list[JournalMissesOut]
    talk: list[JournalMissesOut]
    replies: list[JournalMissesOut]


def _misses_out(misses: list[week_store.JournalMisses]) -> list[JournalMissesOut]:
    return [
        JournalMissesOut(kind=j.kind, name=j.name, point=j.point, count=j.count) for j in misses
    ]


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

    @routes.post("/api/heard-media", status_code=204, dependencies=authed)
    async def log_heard(body: HeardMediaIn) -> Response:
        """Keeps time a video or an episode played, which counts as listening."""
        week_store.log_heard(
            engine.conn, body.language, body.kind, body.seconds, body.key, engine.clock()
        )
        return Response(status_code=204)

    @routes.post("/api/misses", dependencies=authed)
    async def add_misses(body: MissesIn) -> dict[str, int]:
        """Keeps what went wrong on the phone (a reason given on Again, a Forms practice miss), each
        key once, for the weekly review."""
        saved = week_store.add_misses(
            engine.conn,
            [week_store.Miss(m.key, m.language, m.source, m.reason, m.at) for m in body.misses],
        )
        return {"saved": saved}

    @routes.get("/api/week", dependencies=authed, response_model=WeekOut)
    async def get_week(language: Code, start: str) -> WeekOut:
        """A study week in a language, from `start` (the phone's start of its study week, an ISO time
        with its offset) for seven days: time spent reading, listening and speaking, the phone's
        misses (reasons given on Again, Forms practice), the grammar points missed most, and what
        the journal, Situations, Sentences, One-minute talk and Replying cards corrected."""
        try:
            at = datetime.fromisoformat(start)
        except ValueError as e:
            raise HTTPException(422, "The week's start isn't a time.") from e
        begin = at.astimezone(UTC).replace(tzinfo=None) if at.tzinfo else at
        end = begin + timedelta(days=WEEK_DAYS)
        time = week_store.week_time(engine.conn, language, begin, end)
        corrected = week_store.correction_misses(engine.conn, language, begin, end)
        return WeekOut(
            reading_seconds=time.reading_seconds,
            listening_seconds=time.listening_seconds,
            speaking_seconds=time.speaking_seconds,
            misses=[
                MissCountOut(source=m.source, reason=m.reason, count=m.count)
                for m in week_store.phone_misses(engine.conn, language, begin, end)
            ],
            grammar=[
                GrammarMissesOut(point=g.point, name=g.name, misses=g.misses, asked=g.asked)
                for g in week_store.grammar_misses(engine.conn, language, begin, end)
            ],
            journal=_misses_out(week_store.journal_misses(engine.conn, language, begin, end)),
            situations=_misses_out(corrected["situations"]),
            sentences=_misses_out(corrected["sentences"]),
            talk=_misses_out(corrected["talk"]),
            replies=_misses_out(corrected["replies"]),
        )

    return routes
