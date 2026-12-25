"""An editor's pass over a finished text, by a stronger model than its writer
(docs/read-and-listen/architecture.md, Generation and coverage, "An editor reads every text").

The writer has few words to work with and every one is counted, so a draft that passes every check in
code can still say things no native speaker would. This is one more call once a draft has passed (or is
the closest attempt kept): the editor reads the text as a native speaker, and returns only what it
changed (`Edits`). `apply` puts the changes into the draft and runs the writer's own checks over the
result (`generator.assess`), so an edit can't bring in what those keep out. A pass that fails leaves the
text as it was written.
"""

import copy
import json
import logging
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass, replace
from typing import Any, Literal, cast, get_args

import anthropic
from anthropic.types.beta import BetaMessageParam, BetaOutputConfigParam
from franki_speech.thai_romanization import from_ipa_vowels

from franki_reader import grammar
from franki_reader.claude_errors import NoAnswer, answer_text, didnt_answer
from franki_reader.coverage import MINIMUM, Checker
from franki_reader.generator import (
    NATURAL_ENGLISH,
    REQUEST_TIMEOUT_SECONDS,
    Effort,
    Generated,
    TextRequest,
    Usage,
    assess,
    usage_of,
)
from franki_reader.languages import LANGUAGES, Code
from franki_reader.typography import QUOTATION_MARKS

log = logging.getLogger(__name__)

EDIT_MODEL = "claude-opus-5-6"
EDIT_EFFORT: Effort = "medium"
MAX_TOKENS = 32000

# How far under the text's known-word target the right words may take it. The writer was sent back until
# it met the target, and stretching a known word over a missing one is how it did.
SLACK = 0.02

Part = Literal["line", "choice", "recap", "title"]


@dataclass(frozen=True)
class Change:
    part: Part
    n: int  # which line or choice, from 1; 1 for the recap and the title, which there is one of
    problem: str
    text: str  # the whole corrected line, marked up as the writer marks one
    english: str


@dataclass(frozen=True)
class Edits:
    changes: tuple[Change, ...] = ()
    # Of the words the changes bring in, as the draft gives its own: word, english, maybe translit.
    glosses: tuple[dict[str, str], ...] = ()


class EditFailed(Exception):
    """The editor couldn't be asked, or its answer couldn't be read. `usage` is what the call was
    billed for, if it got an answer at all."""

    def __init__(self, message: str, usage: Usage | None = None) -> None:
        super().__init__(message)
        self.usage = usage or Usage()


# A draft that passed and the request it was written for; returns the changes and what the call cost.
# Raises `EditFailed`.
EditText = Callable[[Generated, TextRequest], Awaitable[tuple[Edits, Usage]]]

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "changes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "part": {"type": "string", "enum": list(get_args(Part))},
                    "n": {"type": "integer"},
                    "problem": {"type": "string"},
                    "text": {"type": "string"},
                    "english": {"type": "string"},
                },
                "required": ["part", "n", "problem", "text", "english"],
                "additionalProperties": False,
            },
        },
        "glosses": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "word": {"type": "string"},
                    "english": {"type": "string"},
                    # Optional, and only asked for in Thai.
                    "translit": {"type": "string"},
                },
                "required": ["word", "english"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["changes", "glosses"],
    "additionalProperties": False,
}

_SYSTEM = """\
You are a native {language} editor. A writer has written a short text for someone learning \
{language}, built almost entirely from words the learner already knows. With so few words to \
choose from, the writer's lines go wrong in the same few ways. The learner takes every line as \
correct {language} and learns from it, so nothing wrong may reach them.

Read every line, and what comes after the last one (the choices, the recap) and the title, as a \
native speaker who cares about the language would. Look for:
- a word stretched to a meaning, or put with a partner, it doesn't have in {language}, because the \
right word was missing (rain that "gets big", snow that is "emptied out"). The English often shows \
what was meant.
- an English phrase or sentence shape carried over word for word, or a line nobody would say in \
that situation to that person.
- a grammar mistake: a wrong ending, tense or aspect, a missing particle, classifier, connective \
or small verb.
- a practice word or a grammar point put into a line that has no use for it.
- a line that contradicts a line before it, or doesn't follow from it.
- in a choice, something its English says that the {language} doesn't (what the choice costs or \
risks).
- English that isn't what a native English speaker would write, or that says more or less than the \
line.

Change what is wrong, and only that. A line that is merely plain is fine: this is a learner's text, \
so don't make it richer, longer or more literary, and don't change a line for taste. Most lines \
should come back untouched.

When you change a line:
- Use the plainest word that is right. Prefer words already in the text and the most common everyday \
words; when the right word is one the learner may not know, use it anyway and gloss it. Being right \
matters more than being known, but bring in as few new words as you can, and never two new words \
where one will do.
- Keep each practice word in the text at least once, in a line where a native speaker would use it: \
rewrite the line around the word rather than drop it. The same goes for each grammar point being \
practiced.
- Keep what happens, the order and number of the lines, the names, who says each quotation and how \
many quotations a line has.
- Quotations take {marks}.
- Mark the line up as the others are: {markup}. Wrap a practice word in asterisks and a name in \
tildes every time, as the text does.
- Give its English again, a natural translation of the corrected line. {natural_english}

Return only what you changed, in "changes": which part it is ("line", "choice", "recap" or \
"title"), its number (1 for the recap and the title), what was wrong in a few words, the whole \
corrected text and its whole English. In "glosses", give a short English gloss for every word you \
brought in that the text didn't have, without any markup, in the sense it has there{translit}. If \
nothing is wrong, return empty lists.
"""

_THAI_MARKUP = (
    "| between every word, and a space instead only where a clause or sentence ends, which is where "
    "the voice pauses. The title alone has neither"
)
_THAI_TRANSLIT = (
    ', and "translit", its pronunciation in Latin letters with tone marks and a hyphen between '
    "syllables (nǎng-sǔue for หนังสือ)"
)


def system_prompt(language: Code) -> str:
    info = LANGUAGES[language]
    thai = language == "th"
    return _SYSTEM.format(
        language=info.name,
        marks=QUOTATION_MARKS[language],
        markup=_THAI_MARKUP if thai else info.writing.removeprefix("put "),
        natural_english=NATURAL_ENGLISH,
        translit=_THAI_TRANSLIT if thai else "",
    )


def request_message(result: Generated, request: TextRequest) -> str:
    """The text as the editor reads it: who is in it, what it practices, then every part with its
    number and its English."""
    parts = []
    if request.form == "dialogue":
        who = ", ".join(
            f"{s} ({', '.join(x for x in (result.roles.get(s, ''), result.genders.get(s, '')) if x)})"
            for s in ("A", "B")
        )
        parts.append(f"A dialogue about {request.topic}, between {who}.")
    elif request.story is None:
        parts.append(f"A short story about {request.topic}, told by a narrator.")
    else:
        parts.append(
            f"Episode {request.story.episode} of an ongoing story, told by a narrator. Characters "
            f"and setting: {request.story.cast or result.cast or 'as in the lines'}"
        )
        speakers = (*request.story.speakers, *result.speakers)
        if speakers:
            parts.append(
                "Who speaks: " + ", ".join(f"{s.name} ({s.gender}, {s.age})" for s in speakers)
            )
        speech = {**dict(request.story.speech), **dict(result.speech)}
        if speech:
            parts.append(
                "How they talk:\n" + "\n".join(f"- {name}: {how}" for name, how in speech.items())
            )
    meanings = {e.text: e.meaning for e in request.stretch}
    if result.stretch:
        parts.append(
            "Practice words: " + ", ".join(f"{w} ({meanings.get(w, '')})" for w in result.stretch)
        )
    if request.practice:
        parts.append("Grammar being practiced: " + _names(request.practice))
    if request.avoid:
        parts.append("Grammar to keep out: " + _names(request.avoid))
    parts.append(
        "Lines:\n"
        + "\n".join(
            _numbered(n, ln.text, ln.english, _said_by(ln.speaker, ln.quotes, request))
            for n, ln in enumerate(result.lines, 1)
        )
    )
    if result.choices:
        parts.append(
            "Choices for what happens next, one of which the reader picks:\n"
            + "\n".join(_numbered(n, c.text, c.english) for n, c in enumerate(result.choices, 1))
        )
    if result.recap_line:
        parts.append(f"Recap:\n{_numbered(1, result.recap_line, result.recap_english)}")
    parts.append(f"Title:\n{_numbered(1, result.title, result.title_english)}")
    return "\n\n".join(parts)


def _names(points: Sequence[str]) -> str:
    return "; ".join(grammar.POINTS[p].name for p in points)


def _said_by(speaker: str, quotes: Sequence[str], request: TextRequest) -> str:
    if request.form == "dialogue":
        return speaker
    return f"quotations by {', '.join(quotes)}" if quotes else ""


def _numbered(n: int, text: str, english: str, note: str = "") -> str:
    return f"{n}.{f' ({note})' if note else ''} {text}\n   {english}"


def read(answer: Any) -> Edits:
    """The editor's answer, checked field by field. A change with no text or no English is left out:
    there's nothing to put in the line's place."""
    if not isinstance(answer, dict):
        raise EditFailed("The edits weren't an object")
    raw, words = answer.get("changes"), answer.get("glosses")
    if not isinstance(raw, list) or not isinstance(words, list):
        raise EditFailed("The edits had no list of changes or glosses")
    changes = []
    for c in raw:
        if not isinstance(c, dict) or c.get("part") not in get_args(Part):
            continue
        text, english = str(c.get("text") or "").strip(), str(c.get("english") or "").strip()
        if text and english and isinstance(c.get("n"), int):
            changes.append(
                Change(c["part"], c["n"], str(c.get("problem") or "").strip(), text, english)
            )
    glosses = []
    for g in words:
        if isinstance(g, dict) and g.get("word") and g.get("english"):
            gloss = {k: str(g[k]) for k in ("word", "english", "translit") if g.get(k)}
            if "translit" in gloss:  # asked for in Thai only
                gloss["translit"] = from_ipa_vowels(gloss["translit"])
            glosses.append(gloss)
    return Edits(tuple(changes), tuple(glosses))


def apply(
    result: Generated, edits: Edits, lexicon: Checker, request: TextRequest, least: float = MINIMUM
) -> tuple[Generated, tuple[Change, ...]]:
    """`result` with the edits made, and the changes that are in it. All of them when the edited
    text still passes (`_keeps`); otherwise they're tried in order and each one that would break it
    is left out, so one bad edit doesn't cost the rest. `least` is a known-word share it may never
    go under, whatever its target."""
    everything = [c for c in edits.changes if _place(result.draft, c) is not None]
    floor = max(least, min(result.coverage.ratio, request.floor - SLACK))

    def edited(changes: Sequence[Change]) -> Generated:
        draft = _changed(result.draft, changes, edits.glosses)
        return assess(draft, lexicon, request, result.attempts)[0]

    kept: list[Change] = everything
    best = edited(kept) if kept else result
    if kept and not _keeps(best, result, lexicon, request, floor):
        kept, best = [], result
        for change in everything:
            tried = edited([*kept, change])
            if _keeps(tried, result, lexicon, request, floor):
                kept, best = [*kept, change], tried
    if not kept:
        return result, ()
    best = replace(
        best, passed=True, floor_met=best.coverage.meets(request.floor), usage=result.usage
    )
    return best, tuple(kept)


def _keeps(
    edited: Generated, before: Generated, lexicon: Checker, request: TextRequest, floor: float
) -> bool:
    """Whether an edited text can be shown in place of the one the writer's checks passed: enough
    known words, every practice word and practiced grammar point still there, and no more mistakes of
    the kinds code can see (`Generated.faults`)."""

    def practiced(text: Generated) -> set[str]:
        found = grammar.find_in_lines([ln.text for ln in text.lines], lexicon, request.practice)
        return {p for p in request.practice if found[p]}

    return (
        edited.coverage.ratio >= floor
        and set(before.stretch) <= set(edited.stretch)
        and practiced(before) <= practiced(edited)
        and len(edited.faults) <= len(before.faults)
    )


def _place(draft: dict[str, Any], change: Change) -> dict[str, Any] | None:
    """The part of a draft a change is for, or None when the draft has no such part."""
    if change.part == "title":
        return draft
    if change.part == "recap":
        recap = draft.get("recap_line")
        return recap if isinstance(recap, dict) else None
    parts = draft.get("lines" if change.part == "line" else "choices") or []
    if change.part == "choice":
        # Numbered as the editor saw them, which is without any the draft left half empty.
        parts = [c for c in parts if c["text"].strip() and c["english"].strip()]
    return parts[change.n - 1] if 1 <= change.n <= len(parts) else None


def _changed(
    draft: dict[str, Any], changes: Sequence[Change], glosses: Sequence[dict[str, str]]
) -> dict[str, Any]:
    draft = copy.deepcopy(draft)
    for change in changes:
        place = _place(draft, change)
        assert place is not None
        if change.part == "title":
            place["title"], place["title_english"] = change.text, change.english
        else:
            place["text"], place["english"] = change.text, change.english
    # Later ones win when the draft is read, so a word the editor glossed gets its meaning.
    draft["glosses"] = [*draft["glosses"], *glosses]
    return draft


async def ask_editor(
    client: anthropic.AsyncAnthropic, system: str, message: str, schema: dict[str, Any], doing: str
) -> tuple[Any, Usage]:
    """One call to the editor, its answer as parsed JSON and what it cost. `doing` is what the call
    was for ("edit the text"), for the message when it couldn't be asked. Raises `EditFailed`."""
    output_config: BetaOutputConfigParam = {
        "effort": EDIT_EFFORT,
        "format": {"type": "json_schema", "schema": schema},
    }
    messages = [{"role": "user", "content": message}]
    try:
        response = await client.beta.messages.create(
            model=EDIT_MODEL,
            max_tokens=MAX_TOKENS,
            system=system,
            messages=cast(list[BetaMessageParam], messages),
            output_config=output_config,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
    except anthropic.APIError as e:
        raise EditFailed(didnt_answer(e, doing=doing)) from e
    used = usage_of(response)
    try:
        return json.loads(answer_text(response)), used
    except NoAnswer as e:
        raise EditFailed(f"No edits ({e.reason})", used) from e
    except json.JSONDecodeError as e:
        raise EditFailed("The edits weren't valid JSON", used) from e


def claude_edit(client: anthropic.AsyncAnthropic) -> EditText:
    async def edit(result: Generated, request: TextRequest) -> tuple[Edits, Usage]:
        answer, used = await ask_editor(
            client,
            system_prompt(request.language),
            request_message(result, request),
            SCHEMA,
            doing="edit the text",
        )
        try:
            return read(answer), used
        except EditFailed as e:
            raise EditFailed(str(e), used) from e

    return edit
