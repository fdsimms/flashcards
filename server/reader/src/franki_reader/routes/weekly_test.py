"""The weekly test's questions Claude writes: a passage with gaps and sentences with a mistake
(weekly_test.py)."""

from typing import Literal

from fastapi import APIRouter, BackgroundTasks
from pydantic import BaseModel, Field

from franki_reader import weekly_test
from franki_reader.languages import Code
from franki_reader.routes.context import AppContext


class WeeklyTestIn(BaseModel):
    language: Code
    # The study week, as its Monday's date (src/core/week.ts's weekKey).
    week: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    # The grammar points the test asks, by id; the questions are written on the first request's.
    points: list[str] = Field(default_factory=list, max_length=40)


class PassageSentenceOut(BaseModel):
    # A gap's sentence has `point`, `answer` and `wrong`; a sentence with no gap is `before` alone.
    before: str
    answer: str
    after: str
    english: str
    wrong: list[str]
    point: str | None


class PassageOut(BaseModel):
    title: str
    sentences: list[PassageSentenceOut]


class MistakeOut(BaseModel):
    # The sentence as shown is before + wrong + after; corrected, before + right + after.
    before: str
    wrong: str
    right: str
    after: str
    english: str
    point: str


class WeeklyTestOut(BaseModel):
    # ready: the questions are here. writing: ask again later. failed: not this time (the test goes
    # ahead without them). off: the server has no Claude key.
    state: Literal["ready", "writing", "failed", "off"]
    passage: PassageOut | None = None
    mistakes: list[MistakeOut] = Field(default_factory=list)


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine
    write = ctx.write_weekly_test
    # Weeks being written, shared by every request (weekly_test.write_week).
    writing: set[tuple[str, str]] = set()

    async def write_week(language: Code, week: str, points: list[str]) -> None:
        if write is not None:
            await weekly_test.write_week(
                engine.conn, engine.snapshot, write, language, week, points, engine.clock, writing
            )

    @routes.post("/api/weekly-test", dependencies=authed)
    async def get_weekly_test(body: WeeklyTestIn, background: BackgroundTasks) -> WeeklyTestOut:
        """A week's passage and mistakes in a language, written in the background the first time
        they're asked for. Reads nothing of the deck but its words, and grades nothing."""
        state, questions = weekly_test.state_of(
            engine.conn, body.language, body.week, engine.clock(), write is not None, writing
        )
        if state == "ready" and questions is not None:
            return WeeklyTestOut.model_validate({"state": "ready", **questions})
        if state == "writing" and not weekly_test.points_for_test(body.language, body.points):
            # Nothing this server knows to write about: the test goes ahead without them.
            return WeeklyTestOut(state="failed")
        if state == "writing" and (body.language, body.week) not in writing:
            background.add_task(write_week, body.language, body.week, body.points)
        return WeeklyTestOut(state=state)

    return routes
