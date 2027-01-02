"""An answer to a question the owner types about a phrase they selected in a line of a text.

Asked only when the owner sends a question in the phrase popup, never ahead of time. The app sends
the phrase and the conversation so far (kept only while the popup is open), and the server adds the
line and the whole text, so each follow-up is one call. It only returns text: nothing here reads or
writes the collection, grades anything, or adds a card.
"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import cast

import anthropic
from anthropic.types.beta import BetaMessageParam

from franki_reader.ask_card import MAX_TURNS, Turn
from franki_reader.claude_errors import CUT_OFF, CutOff, NoAnswer, answer_text, didnt_answer
from franki_reader.explain import (
    CALIBRATION,
    CONVERSATION,
    ENGLISH,
    IN_LANGUAGE,
    line_label,
    whole_text,
)
from franki_reader.generator import CHEAP_MODEL, Usage, usage_of
from franki_reader.languages import LANGUAGES, Code

MAX_TOKENS = 1200

SYSTEM = (
    "You answer an adult learner's question about a phrase they selected in one line of a short "
    "text in the language they are learning. Answer in a few short sentences, using the phrase "
    "itself, its words or short examples in the language where they help, each with an English "
    "translation. Stay on what was asked: the phrase's meaning here, its grammar, how its words "
    "combine, its tone, how it differs from a similar phrase, or another example. The whole text "
    "is there only so you can see what the phrase refers to. Use it only when it sharpens the "
    "answer, and never retell or summarize it. If you are not sure of an answer, say so. Do not "
    "use em dashes, headings or markdown (no asterisks, bold or bullet lists): the reply is "
    "shown as plain text." + ENGLISH + CALIBRATION
)

# Of a conversation: the learner often says what they meant, having been corrected to something else.
MEANT = (
    " When they tell you what they were trying to say, give the word they were missing with how it is "
    "said, then their whole line with it in. When what the phone wrote sounds like that word, say so, and "
    "that they may well have said it right."
)


class AskPhraseFailed(Exception):
    """Written to be shown as it is. `usage` is what the failed call was billed for, when Claude
    answered at all."""

    def __init__(self, message: str, usage: Usage | None = None) -> None:
        super().__init__(message)
        self.usage = usage or Usage()


@dataclass(frozen=True)
class PhraseQuestion:
    language: Code
    phrase: str  # as it appears in the line
    line: str
    english: str
    # The whole text as for PhraseRequest (the selected line too); `index` is the line's place in it.
    context: tuple[str, ...]
    title: str
    index: int
    # The conversation, oldest first, ending with the learner's new question.
    turns: list[Turn]
    in_language: bool = False  # the answer in the phrase's language rather than English
    # As for PhraseRequest: the phrase's last line when it runs on past `index`.
    through: int | None = None
    # The text is a Situations conversation the learner had.
    conversation: bool = False


# The answer, and what asking cost.
AskPhrase = Callable[[PhraseQuestion], Awaitable[tuple[str, Usage]]]


def system_for(question: PhraseQuestion) -> str:
    """The prompt, with its English-only instruction swapped for the learner's choice of writing
    the answer in the language itself."""
    system = SYSTEM + (CONVERSATION + MEANT if question.conversation else "")
    if question.in_language:
        return system.replace(ENGLISH, IN_LANGUAGE.replace("each `note`", "the answer"))
    return system


def phrase_context(question: PhraseQuestion) -> str:
    lines = [f"Language: {LANGUAGES[question.language].name}"]
    lines.extend(whole_text(question.context, question.title, question.index, question.through))
    lines.append(f"{line_label(question.index, question.through)}: {question.line}")
    lines.append(f"English: {question.english}")
    lines.append(f"Selected phrase: {question.phrase}")
    return "\n".join(lines)


def messages_for(question: PhraseQuestion) -> list[BetaMessageParam]:
    """The phrase and its text go in front of the first question, and the conversation is cut to
    its latest MAX_TURNS turns. The model needs the roles to alternate, starting and ending with
    the learner, so a cut that would start on an answer drops that answer too."""
    turns = question.turns[-MAX_TURNS:]
    while turns and turns[0].role != "user":
        turns = turns[1:]
    if not turns:
        return []
    first = f"{phrase_context(question)}\n\nMy question: {turns[0].content}"
    out = [{"role": "user", "content": first}]
    out += [{"role": t.role, "content": t.content} for t in turns[1:]]
    return cast(list[BetaMessageParam], out)


def claude_ask_phrase(client: anthropic.AsyncAnthropic) -> AskPhrase:
    async def ask(question: PhraseQuestion) -> tuple[str, Usage]:
        messages = messages_for(question)
        if not messages or question.turns[-1].role != "user":
            raise AskPhraseFailed("Type a question about this phrase first.")
        try:
            response = await client.beta.messages.create(
                model=CHEAP_MODEL,
                max_tokens=MAX_TOKENS,
                system=system_for(question),
                messages=messages,
            )
        except anthropic.APIError as e:
            raise AskPhraseFailed(
                didnt_answer(e, ". Try again in a moment.", doing="answer a phrase question")
            ) from e
        used = usage_of(response)
        # An answer cut off at the limit is still shown, since most of it is useful.
        try:
            text = answer_text(response, keep_cut_off=True)
        except CutOff as e:
            raise AskPhraseFailed(CUT_OFF, used) from e
        except NoAnswer as e:
            raise AskPhraseFailed(
                "Claude didn't answer that. Try asking it another way.", used
            ) from e
        if not text.strip():
            raise AskPhraseFailed("Claude didn't answer that. Try asking it another way.", used)
        return text.strip(), used

    return ask
