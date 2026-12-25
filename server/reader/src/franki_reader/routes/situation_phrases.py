"""A phrase selected in a finished Situations conversation, explained and asked about as a text's is
(routes/explain.py). The app holds the conversation, so it sends all of it, and nothing is kept here."""

from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from franki_reader import ask_phrase, situations, store
from franki_reader.ask_card import Turn
from franki_reader.explain import MAX_CHARS, ExplainFailed, PhraseRequest
from franki_reader.languages import Code
from franki_reader.once import Once
from franki_reader.routes.context import AppContext
from franki_reader.routes.explain import PhraseTurnIn


class PhraseLineIn(BaseModel):
    """A line of the conversation: what was said, what it says in English, and for one of the
    learner's that needed it, the correction."""

    speaker: situations.Speaker
    text: str = Field(min_length=1, max_length=situations.MAX_LINE)
    # Of the correction when there is one.
    english: str = Field(default="", max_length=MAX_CHARS)
    corrected: str = Field(default="", max_length=2 * situations.MAX_LINE)


class SituationPhraseIn(BaseModel):
    language: Code
    scene: str = Field(min_length=1, max_length=200)
    # The other person's first name.
    name: str = Field(min_length=1, max_length=80)
    lines: list[PhraseLineIn] = Field(min_length=1, max_length=situations.MAX_LINES)
    # The line the phrase is in, or whose correction it is in (`in_correction`).
    index: int = Field(ge=0, lt=situations.MAX_LINES)
    in_correction: bool = False
    phrase: str = Field(min_length=1, max_length=2 * situations.MAX_LINE)
    simple: bool = False
    in_language: bool = False


class AskSituationPhraseIn(SituationPhraseIn):
    # The questions so far, ending with the new one.
    turns: list[PhraseTurnIn] = Field(min_length=1, max_length=40)


def context_line(line: PhraseLineIn, name: str) -> str:
    """A line for the prompt: "Nok: ... (English)", or the learner's with its correction."""
    who = name if line.speaker == "them" else "Learner"
    if line.corrected:
        meaning = f" ({line.english})" if line.english else ""
        return f"{who}: {line.text} [corrected: {line.corrected}{meaning}]"
    return f"{who}: {line.text}" + (f" ({line.english})" if line.english else "")


def selected(body: SituationPhraseIn) -> tuple[str, str]:
    """The text the phrase is in and its English. Raises what the app shows when it isn't there."""
    if body.index >= len(body.lines):
        raise HTTPException(404, "No such line.")
    line = body.lines[body.index]
    text = line.corrected if body.in_correction else line.text
    if "".join(body.phrase.split()) not in "".join(text.split()):
        raise HTTPException(400, "That phrase isn't in this line. Select it again.")
    # The English is of the correction where there is one, so what was said has none of its own.
    return text, line.english if body.in_correction or not line.corrected else ""


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    engine = ctx.engine
    explain_phrase = ctx.explain_phrase
    ask_about_phrase = ctx.ask_about_phrase
    # A second request for an explanation being written (a double tap) waits for that one.
    explaining: Once[dict[str, Any]] = Once()

    @routes.post("/api/situations/phrase", dependencies=ctx.authed)
    async def explain_conversation_phrase(body: SituationPhraseIn) -> dict[str, Any]:
        line, english = selected(body)
        if explain_phrase is None:
            raise HTTPException(
                503,
                "Claude isn't set up on the server, so it can't explain phrases"
                " (ANTHROPIC_API_KEY in server/.env turns explanations on).",
            )
        explain = explain_phrase

        async def ask() -> dict[str, Any]:
            try:
                answer, used = await explain(
                    PhraseRequest(
                        body.language,
                        body.phrase.strip(),
                        line,
                        english,
                        tuple(context_line(ln, body.name) for ln in body.lines),
                        body.simple,
                        body.scene,
                        body.index,
                        body.in_language,
                        conversation=True,
                    )
                )
            except ExplainFailed as e:
                ctx.keep_failed_cost("phrase", body.language, e.usage)
                # Not 502, which the app reads as Caddy's "Reading and listening isn't running".
                raise HTTPException(503, str(e)) from e
            store.save_call_cost(
                engine.conn, "phrase", body.language, engine.clock(), used.cost_usd()
            )
            return answer

        return await explaining.run((body.model_dump_json(),), ask)

    @routes.post("/api/situations/ask", dependencies=ctx.authed)
    async def ask_about_conversation_phrase(body: AskSituationPhraseIn) -> dict[str, str]:
        line, english = selected(body)
        if body.turns[-1].role != "user":
            raise HTTPException(422, "The last turn has to be your question.")
        if ask_about_phrase is None:
            raise HTTPException(
                503,
                "Claude isn't set up on the server, so it can't answer questions about a phrase"
                " (ANTHROPIC_API_KEY in server/.env turns it on).",
            )
        try:
            answer, used = await ask_about_phrase(
                ask_phrase.PhraseQuestion(
                    body.language,
                    body.phrase.strip(),
                    line,
                    english,
                    tuple(context_line(ln, body.name) for ln in body.lines),
                    body.scene,
                    body.index,
                    [Turn(t.role, t.content.strip()) for t in body.turns],
                    body.in_language,
                    conversation=True,
                )
            )
        except ask_phrase.AskPhraseFailed as e:
            ctx.keep_failed_cost("ask_phrase", body.language, e.usage)
            raise HTTPException(503, str(e)) from e
        store.save_call_cost(
            engine.conn, "ask_phrase", body.language, engine.clock(), used.cost_usd()
        )
        return {"answer": answer}

    return routes
