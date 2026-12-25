"""Questions about a text, for the check after reading (docs/read-and-listen/architecture.md, Client,
Check what you understood).

Once a text passes its checks, one Claude call writes `QUESTIONS` multiple-choice questions about what
happens in it, each in the text's language with its English, and each answered by one line. They're
kept on the text, so the check at the end costs nothing to open and a text is never asked about
twice. The app adds questions of its own that cost nothing (a line to recognize by ear, the meaning
of a word looked up or practiced), and scores them all.

Generate, then verify: a question is kept only if the code agrees with it. Its line exists, it has
`CHOICES` different choices (in both languages) with one right answer, it has no markup, and the
question and choices together use at most `MAX_UNKNOWN` words that are neither known nor in the text
itself (the text's own words and names were just read). Its right answer uses a word of its line, and
each wrong one a word of the text, either beyond the question's own words, so no choice is a person or
thing the story never had (a father in a story with only a mother), which gave the answer away.
Anything else is dropped, never repaired. A failed call leaves the text with no questions of this
kind; it's still served.

An editor reads the ones that passed as a native speaker would, and corrects or drops what is wrong
(question_editor.py). Then a cheaper model answers them, once with the text and once without it
(`claude_check`), and `confirmed` keeps only those it answers as marked with the text and can't answer
without it. The code can't tell a reason from two sentences side by side: "Why does James want to
stay?" was once marked "to pay for the ticket", the line's next sentence. A failed check keeps the
questions the code passed, as before it.

A course unit's text (course_unit.py) opens with its words hidden, so it gets as many questions about
those first lines as well, asked before they show.

Nothing here grades a card: answers stay with the reading.
"""

import asyncio
import json
import logging
import random
from collections.abc import Awaitable, Callable, Iterable
from dataclasses import dataclass
from typing import Any, Protocol, cast

import anthropic
from anthropic.types.beta import BetaMessageParam, BetaOutputConfigParam

from franki_reader.claude_errors import NoAnswer, answer_text, didnt_answer
from franki_reader.coverage import (
    Checker,
    is_word,
    line_names,
    parse_line,
    segment_line,
    text_names,
)
from franki_reader.generator import CHEAP_MODEL, MODEL, Line, Usage, usage_of
from franki_reader.languages import LANGUAGES, Code
from franki_reader.typography import written

log = logging.getLogger(__name__)

# Kept for a text: the check after reading asks two of them (src/reader/check.ts), and a course
# unit's check asks three (src/tools/unitCheck.ts).
QUESTIONS = 3
ASKED = 5  # asked for, so one or two can fail their checks
CHOICES = 4  # a question's choices, the right one among them
MAX_UNKNOWN = 1  # words in a question and its choices that are neither known nor in the text
MAX_TOKENS = 4000
# For a text whose opening is asked about too, which is more questions.
MAX_TOKENS_OPENING = 8000

_SYSTEM = """\
You write short reading comprehension questions in {language} for an English-speaking learner \
who has just read a text in {language}."""

_REQUEST = """\
Here is the text, one line per row: its number, the line, and its English.

{lines}

Write {count} multiple-choice questions about what happens in it: who does something, what, \
why, where or when.{opening} Each must be answered by one line, and must not be answerable without having \
understood the text. When a line says why someone does something, in so many words (because, so, \
in order to), make one of them a "why" question about it, so the check asks for more than a fact a \
line states. Two things said side by side are not a reason and its result: "I want to stay here. I \
want to pay for the ticket." gives no reason for staying, so ask no "why" about it. Ask the question \
in other words than the line's, so it can't be matched to the line by its wording alone. Give:
- line: the number of the line that answers it
- question: the question in {language}, short and plain
- english: the question in English
- choices: {choices} answers, each with its {language} text and its English. Exactly one is right \
by the text; the others are clearly wrong by the text, yet something that could have happened in \
this story: take them from it (another of its people, places, things or events), so a learner who \
didn't read it can't rule them out. Never a person or thing the text doesn't have, and nothing \
absurd ("the train wants a new teacher"). Keep them about the same length.
- answer: the position of the right answer in choices, counting from 0

Use only words that are in the text or that a learner at this level surely knows, and keep the \
answers short, a few words each{spacing}. The exception is a "why" question: its answers give the whole reason, built from the line's own \
words, not just a bare fact. Say the reason the way a native {language} speaker would, in one \
clause with at most one connector, and do not repeat in the answer what the question already says. \
Never copy the shape of an English sentence ("because ..., so ...") into {language}. The wrong \
answers to a "why" question are other reasons of a similar size, each a real clause. Write every \
answer as correct, natural {language}: a name takes the endings its sentence needs, like any noun. Plain text: no `|`, no asterisks, no tildes, no em \
dashes."""

_OPENING = """ Lines 1 to {last} are played to the learner before they see any of the text. {asked} \
of the questions are about those lines, each answered by a different one of them: something said \
plainly there, short enough to keep in mind while listening. The other {rest} are about later lines."""

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "questions": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "line": {"type": "integer"},
                    "question": {"type": "string"},
                    "english": {"type": "string"},
                    "choices": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "text": {"type": "string"},
                                "english": {"type": "string"},
                            },
                            "required": ["text", "english"],
                            "additionalProperties": False,
                        },
                    },
                    "answer": {"type": "integer"},
                },
                "required": ["line", "question", "english", "choices", "answer"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["questions"],
    "additionalProperties": False,
}


class QuestionsFailed(Exception):
    """Claude couldn't write the questions; logged, and the text is served without them. `usage` is
    what the failed call was billed for, when Claude answered at all."""

    def __init__(self, message: str, usage: Usage | None = None) -> None:
        super().__init__(message)
        self.usage = usage or Usage()


@dataclass(frozen=True)
class Answer:
    text: str
    english: str


@dataclass(frozen=True)
class Question:
    line: int  # the index of the line that answers it, from 0
    question: str
    english: str
    choices: tuple[Answer, ...]
    answer: int  # the index of the right one in `choices`

    def as_json(self) -> dict[str, Any]:
        return {
            "line": self.line,
            "question": self.question,
            "english": self.english,
            "choices": [{"text": c.text, "english": c.english} for c in self.choices],
            "answer": self.answer,
        }


def from_json(raw: Any) -> Question:
    """A stored question, as `as_json` wrote it."""
    return Question(
        line=raw["line"],
        question=raw["question"],
        english=raw["english"],
        choices=tuple(Answer(c["text"], c["english"]) for c in raw["choices"]),
        answer=raw["answer"],
    )


class WriteQuestions(Protocol):
    """Writes raw questions about a text's lines, and what that cost. With `opening`, that many of
    the first lines get questions of their own (a course unit's text, course_unit.py)."""

    def __call__(
        self, language: Code, lines: tuple[Line, ...], opening: int = 0
    ) -> Awaitable[tuple[list[Any], Usage]]: ...


def request_message(language: Code, lines: tuple[Line, ...], opening: int = 0) -> str:
    spaced = LANGUAGES[language].spaced
    numbered = "\n".join(
        f"{i + 1} | {parse_line(ln.text, spaced)[0]} | {ln.english}" for i, ln in enumerate(lines)
    )
    return _REQUEST.format(
        lines=numbered,
        count=ASKED + opening,
        opening=_OPENING.format(last=opening, asked=opening, rest=ASKED) if opening else "",
        language=LANGUAGES[language].name,
        choices=CHOICES,
        spacing="" if spaced else ", with no spaces between words",
    )


def _key(word: str, spaced: bool) -> str:
    return word.casefold() if spaced else word


def text_words(lines: Iterable[Line], lexicon: Checker) -> tuple[set[str], list[str]]:
    """The words of a text as the checker splits them, and its names (to take out of a question
    before it's split, since a name the text marks can split into unknown pieces)."""
    lines = list(lines)
    marked = text_names((ln.text for ln in lines), lexicon.spaced)
    words: set[str] = set()
    names: list[str] = []
    for line in lines:
        names.extend(line_names(line.text, lexicon.spaced))
        words.update(_key(p, lexicon.spaced) for p, _ in segment_line(line.text, lexicon, marked))
    return words, sorted(set(names), key=len, reverse=True)


def _words(text: str, lexicon: Checker) -> set[str]:
    """The words of a plain string, each by its spelling and its deck entry, so a form shares a word
    with another form of it (kaffen with kaffe)."""
    out: set[str] = set()
    for t in lexicon.segment(text):
        if is_word(t):
            out.add(_key(t, lexicon.spaced))
            out.add(_key(lexicon.entry_of(t) or t, lexicon.spaced))
    return out


def _line_words(line: Line, lexicon: Checker, names: frozenset[str]) -> set[str]:
    words: set[str] = set()
    for p, _ in segment_line(line.text, lexicon, names):
        if is_word(p):
            words |= {_key(p, lexicon.spaced), _key(lexicon.entry_of(p) or p, lexicon.spaced)}
    return words


def _shares(
    choice: str, words: set[str], names: list[str], question: str, lexicon: Checker
) -> bool:
    """Whether `choice` names one of the text's names or uses one of `words`, beyond the question's
    own: a choice made only of the question's words says nothing about the text."""
    asked = _words(question, lexicon)
    if any(n in choice and n not in question for n in names):
        return True
    return bool((_words(choice, lexicon) - asked) & words)


def unknown_words(text: str, lexicon: Checker, words: set[str], names: list[str]) -> int:
    for name in names:
        text = text.replace(name, " ")
    return sum(
        1
        for t in lexicon.segment(text)
        if is_word(t) and lexicon.status(t) != "known" and _key(t, lexicon.spaced) not in words
    )


def plain(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    value = " ".join(value.split())
    if not value or any(c in value for c in "|*~—"):
        return None
    return value


def check(
    raw: object,
    lines: tuple[Line, ...],
    lexicon: Checker,
    language: Code,
    unknown: int = MAX_UNKNOWN,
) -> Question | None:
    """A question Claude wrote, kept only if the code agrees with it (see the module's docstring),
    with its punctuation as `language` writes it. Claude numbers lines from 1; the question keeps the
    index from 0. `unknown` is the most words it may have that are neither known nor in the text."""
    if not isinstance(raw, dict):
        return None
    line, answer = raw.get("line"), raw.get("answer")
    if not isinstance(line, int) or isinstance(line, bool) or not 1 <= line <= len(lines):
        return None
    if not isinstance(answer, int) or isinstance(answer, bool) or not 0 <= answer < CHOICES:
        return None
    question, english = plain(raw.get("question")), plain(raw.get("english"))
    choices_raw = raw.get("choices")
    if question is None or english is None or not isinstance(choices_raw, list):
        return None
    if len(choices_raw) != CHOICES:
        return None
    choices: list[Answer] = []
    for c in choices_raw:
        if not isinstance(c, dict):
            return None
        text, meaning = plain(c.get("text")), plain(c.get("english"))
        if text is None or meaning is None:
            return None
        choices.append(Answer(written(text, language), meaning))
    for side in ([c.text for c in choices], [c.english for c in choices]):
        if len({s.casefold() for s in side}) != CHOICES:
            return None
    question = written(question, language)
    words, names = text_words(lines, lexicon)
    if (
        sum(unknown_words(s, lexicon, words, names) for s in [question, *(c.text for c in choices)])
        > unknown
    ):
        return None
    marked = text_names((ln.text for ln in lines), lexicon.spaced)
    in_line = _line_words(lines[line - 1], lexicon, marked)
    in_text = set().union(*(_line_words(ln, lexicon, marked) for ln in lines))
    for i, c in enumerate(choices):
        if not _shares(c.text, in_line if i == answer else in_text, names, question, lexicon):
            return None
    return Question(line - 1, question, english, tuple(choices), answer)


def passed(
    raw: Iterable[object], lines: tuple[Line, ...], lexicon: Checker, language: Code
) -> tuple[Question, ...]:
    """The questions that pass `check`, each answered by a different line, in the order written."""
    kept: list[Question] = []
    for item in raw:
        q = check(item, lines, lexicon, language)
        if q is not None and all(k.line != q.line for k in kept):
            kept.append(q)
    return tuple(kept)


def keep(
    raw: Iterable[object], lines: tuple[Line, ...], lexicon: Checker, language: Code
) -> tuple[Question, ...]:
    """The questions that pass `check`, at most `QUESTIONS`, each answered by a different line."""
    return passed(raw, lines, lexicon, language)[:QUESTIONS]


def most(questions: tuple[Question, ...], opening: int = 0) -> tuple[Question, ...]:
    """The questions a text keeps: at most `QUESTIONS`, and for one with an `opening`, as many about
    its first `opening` lines and then as many about the rest."""
    early = tuple(q for q in questions if q.line < opening)
    later = tuple(q for q in questions if q.line >= opening)
    return early[:QUESTIONS] + later[:QUESTIONS]


@dataclass(frozen=True)
class Checked:
    """What the checking model answered to a question, as an index into its choices, or None for
    none: once given the text (`read`), once not (`unread`)."""

    read: int | None
    unread: int | None


def confirmed(questions: tuple[Question, ...], answers: list[Checked]) -> tuple[Question, ...]:
    """The questions the checking model answered as marked with the text and couldn't answer
    without it. A question it gave no answers for is dropped."""
    return tuple(
        q
        for q, a in zip(questions, answers, strict=False)
        if a.read == q.answer and a.unread != q.answer
    )


# Answers questions that passed `check`, as one `Checked` a question in the same order, and what
# that cost. Raises `QuestionsFailed`.
CheckQuestions = Callable[
    [Code, tuple[Line, ...], tuple[Question, ...]], Awaitable[tuple[list[Checked], Usage]]
]

_CHECK_SYSTEM = """You take a multiple-choice reading test in {language}. Answer each question with the number of \
its right choice."""

_CHECK_READ = """Here is the text, one line per row with its English:

{lines}

Answer each question below from the text alone. Answer 0 when no choice is right by the text, or \
more than one is.

{questions}"""

_CHECK_UNREAD = """You have not read the text these questions are about, and you can't. Answer a question only when \
the question and its choices alone make one choice clearly right; when it would be a guess, answer \
0.

{questions}"""

CHECK_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "answers": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"question": {"type": "integer"}, "choice": {"type": "integer"}},
                "required": ["question", "choice"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["answers"],
    "additionalProperties": False,
}


def shuffled(q: Question) -> list[int]:
    """The order the checking model sees `q`'s choices in, as indices into them: shuffled, the same
    every time, since the writer tends to put the right one first."""
    order = list(range(len(q.choices)))
    random.Random(q.question).shuffle(order)
    return order


def check_message(questions: tuple[Question, ...]) -> str:
    """The questions as the checking model reads them, numbered from 1, each choice numbered from 1
    in its `shuffled` order."""
    parts = []
    for n, q in enumerate(questions, 1):
        choices = "\n".join(
            f"  {i}. {q.choices[c].text} ({q.choices[c].english})"
            for i, c in enumerate(shuffled(q), 1)
        )
        parts.append(f"{n}. {q.question} ({q.english})\n{choices}")
    return "\n\n".join(parts)


def read_answers(raw: Any, questions: tuple[Question, ...]) -> list[int | None]:
    """The checking model's answers as indices into each question's own choices, None where it
    gave none, chose none, or named a choice the question hasn't."""
    out: list[int | None] = [None] * len(questions)
    items = raw.get("answers") if isinstance(raw, dict) else None
    for item in items if isinstance(items, list) else []:
        if not isinstance(item, dict):
            continue
        n, choice = item.get("question"), item.get("choice")
        if not isinstance(n, int) or not isinstance(choice, int) or not 1 <= n <= len(questions):
            continue
        order = shuffled(questions[n - 1])
        if 1 <= choice <= len(order):
            out[n - 1] = order[choice - 1]
    return out


def claude_check(client: anthropic.AsyncAnthropic) -> CheckQuestions:
    output_config: BetaOutputConfigParam = {
        "effort": "low",
        "format": {"type": "json_schema", "schema": CHECK_SCHEMA},
    }

    async def ask(language: Code, content: str) -> tuple[Any, Usage]:
        try:
            response = await client.beta.messages.create(
                model=CHEAP_MODEL,
                max_tokens=MAX_TOKENS,
                system=_CHECK_SYSTEM.format(language=LANGUAGES[language].name),
                messages=[{"role": "user", "content": content}],
                output_config=output_config,
            )
        except anthropic.APIError as e:
            raise QuestionsFailed(didnt_answer(e, doing="check the questions")) from e
        used = usage_of(response)
        try:
            return json.loads(answer_text(response)), used
        except NoAnswer as e:
            raise QuestionsFailed(f"No answers ({e.reason})", used) from e
        except json.JSONDecodeError as e:
            raise QuestionsFailed("The answers weren't valid JSON", used) from e

    async def answer(
        language: Code, lines: tuple[Line, ...], questions: tuple[Question, ...]
    ) -> tuple[list[Checked], Usage]:
        spaced = LANGUAGES[language].spaced
        text = "\n".join(f"{parse_line(ln.text, spaced)[0]} | {ln.english}" for ln in lines)
        asked = check_message(questions)
        (read, read_cost), (unread, unread_cost) = await asyncio.gather(
            ask(language, _CHECK_READ.format(lines=text, questions=asked)),
            ask(language, _CHECK_UNREAD.format(questions=asked)),
        )
        checked = [
            Checked(r, u)
            for r, u in zip(
                read_answers(read, questions), read_answers(unread, questions), strict=True
            )
        ]
        return checked, read_cost + unread_cost

    return answer


def claude_questions(client: anthropic.AsyncAnthropic) -> WriteQuestions:
    output_config: BetaOutputConfigParam = {
        "effort": "medium",
        "format": {"type": "json_schema", "schema": SCHEMA},
    }

    async def write(
        language: Code, lines: tuple[Line, ...], opening: int = 0
    ) -> tuple[list[Any], Usage]:
        messages = [{"role": "user", "content": request_message(language, lines, opening)}]
        try:
            response = await client.beta.messages.create(
                model=MODEL,
                max_tokens=MAX_TOKENS_OPENING if opening else MAX_TOKENS,
                system=_SYSTEM.format(language=LANGUAGES[language].name),
                messages=cast(list[BetaMessageParam], messages),
                output_config=output_config,
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
        except anthropic.APIError as e:
            raise QuestionsFailed(didnt_answer(e)) from e
        used = usage_of(response)
        try:
            text = answer_text(response)
        except NoAnswer as e:
            raise QuestionsFailed(f"No questions ({e.reason})", used) from e
        try:
            questions = json.loads(text).get("questions")
        except (json.JSONDecodeError, AttributeError) as e:
            raise QuestionsFailed("The answer wasn't valid JSON", used) from e
        return (questions if isinstance(questions, list) else []), used

    return write
