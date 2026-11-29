"""Talk it through in English, for a cram (cram_say.py)."""

from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from franki_reader import cram_say, cram_themes, store
from franki_reader.languages import LANGUAGES, Code
from franki_reader.routes.context import NO_CLAUDE, AppContext


class TurnIn(BaseModel):
    asker: Literal["claude", "you"]
    text: str = Field(min_length=1, max_length=cram_say.MAX_TURN_CHARS)


class QuestionIn(BaseModel):
    language: Code
    # What the lesson is for, as the learner named the cram.
    topic: str = Field(default="", max_length=cram_themes.MAX_TITLE * 2)
    # The chat so far, oldest first; empty asks the opening question.
    turns: list[TurnIn] = Field(default_factory=list, max_length=cram_say.MAX_TURNS)


class QuestionOut(BaseModel):
    question: str


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine
    write = ctx.write_cram_say

    def check(language: Code) -> cram_say.WriteSay:
        if write is None:
            raise HTTPException(503, NO_CLAUDE.replace("check your writing", "ask questions"))
        if language == "en":
            raise HTTPException(422, f"Not made in {LANGUAGES[language].name} words.")
        return write

    @routes.post("/api/cram/say/ask", dependencies=authed)
    async def cram_say_ask(body: QuestionIn) -> QuestionOut:
        """The next question of a talk in English about a lesson's topic, written by Claude. Reads
        nothing of the deck, writes no card and grades nothing."""
        writer = check(body.language)
        turns = tuple(cram_say.Turn(t.asker, " ".join(t.text.split())) for t in body.turns)
        try:
            text, used = await writer.question(body.language, " ".join(body.topic.split()), turns)
        except cram_say.SayFailed as e:
            ctx.keep_failed_cost("cram_say", body.language, e.usage)
            raise HTTPException(503, str(e)) from e
        store.save_call_cost(
            engine.conn, "cram_say", body.language, engine.clock(), used.cost_usd()
        )
        question = cram_say.clean_question(text)
        if not question:
            raise HTTPException(503, "Claude had no question. Try again.")
        return QuestionOut(question=question)

    return routes
