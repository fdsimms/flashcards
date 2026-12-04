"""Talk it through in English, for a cram (docs/read-and-listen/architecture.md, Talk it through).

The learner works out what they want to talk about at a lesson by saying it in English first. Claude
plays a friend asking about the lesson's topic (`ask`, the cheap model), one short English question
at a time, never repeating an earlier one: plain text out, nothing to check beyond its length. What
the learner answers becomes their talking point (`cram_themes.Seeds.said`), written there.

Nothing here reads the deck, writes a note or grades anything.
"""

import re
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Literal, cast

import anthropic
from anthropic.types.beta import BetaMessageParam

from franki_reader.claude_errors import CUT_OFF, CutOff, NoAnswer, answer_text, didnt_answer
from franki_reader.cram_themes import _plain
from franki_reader.generator import CHEAP_MODEL, Usage, usage_of
from franki_reader.languages import LANGUAGES, Code

ASK_TOKENS = 300
# The most turns of a chat the next question is asked from, and how long a turn may be.
MAX_TURNS = 20
MAX_TURN_CHARS = 600
MAX_QUESTION = 200

Asker = Literal["claude", "you"]


@dataclass(frozen=True)
class Turn:
    asker: Asker
    text: str


class SayFailed(Exception):
    """Written to be shown as it is. `usage` is what the failed call was billed for, when Claude
    answered at all."""

    def __init__(self, message: str, usage: Usage | None = None) -> None:
        super().__init__(message)
        self.usage = usage or Usage()


# What Claude wrote and what asking cost: the next question.
WriteQuestion = Callable[[Code, str, tuple[Turn, ...]], Awaitable[tuple[str, Usage]]]


class WriteSay:
    """The call, so the app wires one thing."""

    def __init__(self, question: WriteQuestion) -> None:
        self.question = question


ASK_SYSTEM = """\
You are a friendly person helping someone get ready to talk about something in {language} (at a \
lesson, on a trip, with friends), by first talking it through with them in English. The message gives what the lesson is \
for and what has been said so far. Ask the one next question a curious friend would ask about it: \
what happened, how it went, how they felt, who was there, what was hard or funny, or what they \
would tell the person they'll be talking with. Make it a different question from any asked already. Ask in English, in \
one short sentence, and answer with the question only. Write American English, without em dashes."""


def ask_message(topic: str, turns: tuple[Turn, ...]) -> str:
    parts = [f"What the lesson is for: {topic}" if topic else "The lesson has no set topic.", ""]
    if not turns:
        parts.append("Nothing has been said yet. Open with the first question.")
    for t in turns:
        parts.append(f"{'Friend' if t.asker == 'claude' else 'Learner'}: {t.text}")
    return "\n".join(parts)


def clean_question(raw: str) -> str:
    """The question as shown: one line, without quotes around it, short enough to read at a glance."""
    q = _plain(raw).strip("\"'“”‘’")
    if len(q) > MAX_QUESTION:
        # Claude sometimes comments on the last answer first. The question is the last sentence
        # ending in "?", so keep that rather than refusing the whole reply.
        q = _last_question(q)
    return q if q and len(q) <= MAX_QUESTION else ""


def _last_question(text: str) -> str:
    sentences = re.findall(r"[^.!?]*\?", text)
    return sentences[-1].strip().strip("\"'“”‘’").strip() if sentences else ""


def claude_say(client: anthropic.AsyncAnthropic) -> WriteSay:
    async def question(language: Code, topic: str, turns: tuple[Turn, ...]) -> tuple[str, Usage]:
        try:
            response = await client.beta.messages.create(
                model=CHEAP_MODEL,
                max_tokens=ASK_TOKENS,
                system=ASK_SYSTEM.format(language=LANGUAGES[language].name),
                messages=cast(
                    list[BetaMessageParam],
                    [{"role": "user", "content": ask_message(topic, turns)}],
                ),
            )
        except anthropic.APIError as e:
            raise SayFailed(
                didnt_answer(e, ". Try again in a moment.", doing="ask a question")
            ) from e
        used = usage_of(response)
        try:
            text = answer_text(response)
        except CutOff as e:
            raise SayFailed(CUT_OFF, used) from e
        except NoAnswer as e:
            raise SayFailed("Claude didn't answer. Try again in a moment.", used) from e
        if not text:
            raise SayFailed("Claude didn't answer. Try again in a moment.", used)
        return text, used

    return WriteSay(question)


__all__ = [
    "SayFailed",
    "Turn",
    "WriteSay",
    "claude_say",
    "clean_question",
]
