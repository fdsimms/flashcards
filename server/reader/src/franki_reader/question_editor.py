"""An editor's pass over the questions of the check after reading (comprehension.py), by the model
that edits the texts (editor.py; docs/read-and-listen/architecture.md, Generation and coverage, "An
editor reads every text").

The code can tell that a question's words are the text's, not that a native speaker would ask it, and
the model that answers the questions only says whether they can be answered. So the editor reads the
ones the code passed beside the text, before they're answered, and returns only those it corrected, or
says one is past correcting. `apply` checks a corrected question as a new one is checked: one that
doesn't pass is dropped, as it was wrong before the edit too. A pass that fails leaves the questions as
they were written.
"""

from collections.abc import Awaitable, Callable, Iterable
from dataclasses import dataclass
from typing import Any

import anthropic

from franki_reader.comprehension import CHOICES, MAX_UNKNOWN, Question, check
from franki_reader.coverage import Checker, parse_line
from franki_reader.editor import EditFailed, ask_editor
from franki_reader.generator import NATURAL_ENGLISH, Line, Usage
from franki_reader.languages import LANGUAGES, Code
from franki_reader.typography import QUOTATION_MARKS

# The right word may be one the learner doesn't know, as in a text (editor.py, `SLACK`): a question
# the editor corrected may have one more than a question may as written.
EDITED_UNKNOWN = MAX_UNKNOWN + 1


@dataclass(frozen=True)
class QuestionEdit:
    n: int  # which question, from 1
    problem: str
    drop: bool = False  # past correcting
    question: str = ""
    english: str = ""
    choices: tuple[tuple[str, str], ...] = ()  # each one's text and English, in the order they were


# A text's lines and its questions; returns the edits and what the call cost. Raises `EditFailed`.
EditQuestions = Callable[
    [Code, tuple[Line, ...], tuple[Question, ...]],
    Awaitable[tuple[tuple[QuestionEdit, ...], Usage]],
]

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "changes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "n": {"type": "integer"},
                    "problem": {"type": "string"},
                    "drop": {"type": "boolean"},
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
                },
                "required": ["n", "problem", "drop", "question", "english", "choices"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["changes"],
    "additionalProperties": False,
}

_SYSTEM = """\
You are a native {language} editor. A writer has written multiple-choice questions, in {language} \
with their English, about a short text someone learning {language} has just read. The learner takes \
every question and every choice as correct {language} and learns from it, the wrong choices too, so \
nothing wrong may reach them.

Read each question and its choices beside the text, as a native speaker who cares about the \
language would. Look for:
- a word used in a meaning, or put with a partner, it doesn't have in {language}.
- an English phrase or sentence shape carried over word for word, or a question nobody would ask \
that way.
- a grammar mistake: a wrong ending, tense or aspect, a missing particle, classifier, connective \
or small verb, a name without the ending its sentence needs, an answer that doesn't fit the \
question's grammar.
- a right answer the text doesn't give, or a wrong one it makes right too.
- English that says more or less than the {language}, or that isn't what a native English speaker \
would write.

Change what is wrong, and only that. A question that is merely plain is fine: don't change one for \
taste. Most should come back untouched.

When you change a question:
- Use the plainest word that is right, one from the text where you can.
- Keep what it asks, which choice is right, and the order and number of the choices. Keep the \
choices about the same length, so none stands out.
- Quotations take {marks}.
- Plain text: no `|`, no asterisks, no tildes, no em dashes{spacing}.
- Its English is a natural translation of the corrected {language}. {natural_english}

Return only the questions you changed, in "changes": the question's number, what was wrong in a few \
words, then the whole question again with every choice, corrected or not, and "drop" false. When a \
question can't be put right without asking something else, return it with "drop" true and the rest \
empty. If nothing is wrong, return an empty list.
"""


def system_prompt(language: Code) -> str:
    info = LANGUAGES[language]
    return _SYSTEM.format(
        language=info.name,
        marks=QUOTATION_MARKS[language],
        spacing="" if info.spaced else ", and no spaces between words",
        natural_english=NATURAL_ENGLISH,
    )


def request_message(
    language: Code, lines: tuple[Line, ...], questions: tuple[Question, ...]
) -> str:
    """The text as the learner read it, then every question with its number, its choices and which
    of them is marked right."""
    spaced = LANGUAGES[language].spaced
    text = "\n".join(
        f"{n}. {parse_line(ln.text, spaced)[0]}\n   {ln.english}" for n, ln in enumerate(lines, 1)
    )
    asked = []
    for n, q in enumerate(questions, 1):
        choices = "\n".join(
            f"   {i}. {c.text} ({c.english}){' [right]' if i == q.answer + 1 else ''}"
            for i, c in enumerate(q.choices, 1)
        )
        asked.append(f"{n}. (line {q.line + 1}) {q.question} ({q.english})\n{choices}")
    return f"The text:\n{text}\n\nThe questions:\n" + "\n\n".join(asked)


def read(answer: Any) -> tuple[QuestionEdit, ...]:
    """The editor's answer, checked field by field. A change that neither drops its question nor gives
    all of it again is left out: there's nothing to put in the question's place."""
    raw = answer.get("changes") if isinstance(answer, dict) else None
    if not isinstance(raw, list):
        raise EditFailed("The edits had no list of changes")
    edits = []
    for c in raw:
        if not isinstance(c, dict) or not isinstance(c.get("n"), int):
            continue
        problem = str(c.get("problem") or "").strip()
        if c.get("drop") is True:
            edits.append(QuestionEdit(c["n"], problem, drop=True))
            continue
        question, english = (str(c.get(k) or "").strip() for k in ("question", "english"))
        given = c.get("choices")
        choices = tuple(
            (str(x.get("text") or "").strip(), str(x.get("english") or "").strip())
            for x in (given if isinstance(given, list) else [])
            if isinstance(x, dict)
        )
        if question and english and len(choices) == CHOICES and all(t and e for t, e in choices):
            edits.append(
                QuestionEdit(c["n"], problem, question=question, english=english, choices=choices)
            )
    return tuple(edits)


def apply(
    questions: tuple[Question, ...],
    edits: Iterable[QuestionEdit],
    lines: tuple[Line, ...],
    lexicon: Checker,
    language: Code,
) -> tuple[Question, ...]:
    """The questions with the edits made, without any the editor dropped or whose correction doesn't
    pass the checks a written question passes (`comprehension.check`)."""
    changed = {e.n: e for e in edits}
    kept = []
    for n, q in enumerate(questions, 1):
        edit = changed.get(n)
        if edit is None:
            kept.append(q)
            continue
        if edit.drop:
            continue
        raw = {
            "line": q.line + 1,
            "question": edit.question,
            "english": edit.english,
            "choices": [{"text": t, "english": e} for t, e in edit.choices],
            "answer": q.answer,
        }
        corrected = check(raw, lines, lexicon, language, unknown=EDITED_UNKNOWN)
        if corrected is not None:
            kept.append(corrected)
    return tuple(kept)


def claude_edit_questions(client: anthropic.AsyncAnthropic) -> EditQuestions:
    async def edit(
        language: Code, lines: tuple[Line, ...], questions: tuple[Question, ...]
    ) -> tuple[tuple[QuestionEdit, ...], Usage]:
        answer, used = await ask_editor(
            client,
            system_prompt(language),
            request_message(language, lines, questions),
            SCHEMA,
            doing="edit the questions",
        )
        try:
            return read(answer), used
        except EditFailed as e:
            raise EditFailed(str(e), used) from e

    return edit
