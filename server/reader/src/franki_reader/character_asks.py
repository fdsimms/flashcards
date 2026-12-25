"""The two questions a character asks the learner after a course unit's text, to answer aloud
(docs/read-and-listen/architecture.md, Stories: a course unit's episode).

Situations asks the learner to pick a scene and set it up, which is a thing to get round to. Here
someone from the text just read, in the voice they have in it, asks two short questions about the
learner's own life with the unit's words: the speaking comes at the end of reading, with nothing to
choose. One Claude call writes both with the text, so opening them costs nothing and they are recorded
with its lines. The second makes sense whatever the learner says to the first, since it's already
written. What the learner answers is checked as a line in Situations is (`/api/situations/feedback`),
only once they've said it.

Generate, then verify: the speaker is one of the people offered, there are exactly two lines, each is
plain text with its English and at most `MAX_UNKNOWN` word that is neither known nor in the text, and a Thai
speaker keeps to their own gender's words. One that fails goes back once with what was wrong; a second
miss leaves the text with no questions of this kind, and it's still served.

Nothing here grades a card.
"""

from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from typing import Any

import anthropic

from franki_reader.cast import CastVoice, find
from franki_reader.comprehension import plain, text_words, unknown_words
from franki_reader.course_unit import CourseUnit
from franki_reader.coverage import Checker, parse_line
from franki_reader.editor import ask_editor
from franki_reader.gender import GENDERS, kha_problems, polite_i_problems, wrong_gender_words
from franki_reader.generator import Line, Usage
from franki_reader.languages import LANGUAGES, Code, Gender
from franki_reader.typography import written

ASKED = 2  # lines a character says, each answered by the learner
MAX_UNKNOWN = 1  # words in one line that are neither known nor in the text
MAX_LINE = 160
MAX_PLACE = 90


@dataclass(frozen=True)
class Person:
    """Someone in the text who can ask: `key` is the name a story knows them by, or a dialogue's
    speaker letter."""

    key: str
    name: str
    gender: Gender
    speech: str = ""  # how they talk, in a line


@dataclass(frozen=True)
class Ask:
    text: str
    english: str


@dataclass(frozen=True)
class Asks:
    speaker: str  # a Person's `key`
    name: str
    gender: Gender
    place: str  # where the learner meets them, in English
    lines: tuple[Ask, ...]

    def as_json(self) -> dict[str, Any]:
        return {
            "speaker": self.speaker,
            "name": self.name,
            "gender": self.gender,
            "place": self.place,
            "lines": [{"text": ln.text, "english": ln.english} for ln in self.lines],
        }


def from_json(raw: Any) -> Asks:
    """Stored questions, as `as_json` wrote them."""
    return Asks(
        raw["speaker"],
        raw["name"],
        raw["gender"],
        raw["place"],
        tuple(Ask(ln["text"], ln["english"]) for ln in raw["lines"]),
    )


@dataclass(frozen=True)
class AsksRequest:
    language: Code
    lines: tuple[Line, ...]
    people: tuple[Person, ...]
    unit: CourseUnit
    # What was wrong with the last try, for the second.
    problems: tuple[str, ...] = ()


# Writes a character's questions as raw JSON, and what that cost. Raises `EditFailed`.
WriteAsks = Callable[[AsksRequest], Awaitable[tuple[Any, Usage]]]

_SYSTEM = """\
You write what a character from a short {language} text says to the reader, an English-speaking \
learner of {language} who has just read it. You write as a native speaker talks."""

_REQUEST = """\
Here is the text, one line per row with its English:

{lines}

After it, one of these people meets the learner and asks them two short questions, which the learner \
answers aloud:
{people}

{unit}

Pick the person it would be most natural to be asked by. The learner is themselves here, a visitor \
to this place: not a character, and not someone who saw what happened. So ask about the learner's own life, \
what they like or what they want, never about the text, and nothing that has a right answer. Each \
question must be easy to answer with one short sentence made of the course's words. Say nothing that \
takes the learner for a man or a woman, or that a stranger would find rude.

The two are one short conversation. The second follows on from the first, and makes sense whatever \
the learner answered: no "why?", and nothing that only follows a yes. The person may greet the \
learner in the first, but each line is at most two short sentences and ends with its question.

Use only words that are in the text, in the course's list, or that a learner at this level surely \
knows{spacing}. Plain text: no `|`, no asterisks, no tildes, no em dashes.

Give:
- speaker: the person's name exactly as listed
- place: where the learner meets them, in English, as one short sentence to the learner that starts \
with "You" ("You stop at Auntie Wan's noodle shop"). It gives nothing of the plot away.
- lines: the two lines in order, each with its {language} text and its English"""

_AGAIN = """

Your last try was turned down. Write both lines again without these problems:
{problems}"""

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "speaker": {"type": "string"},
        "place": {"type": "string"},
        "lines": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"text": {"type": "string"}, "english": {"type": "string"}},
                "required": ["text", "english"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["speaker", "place", "lines"],
    "additionalProperties": False,
}


def story_people(
    lines: tuple[Line, ...], voices: Mapping[str, CastVoice], speech: Mapping[str, str]
) -> tuple[Person, ...]:
    """The characters of a story who can ask: the ones who speak in this episode, else every one with
    a voice, so whoever asks sounds as they do in the story."""
    heard = {name for ln in lines for q in ln.quotes if (name := find(voices, q))}
    return tuple(
        Person(name, name, v.gender, speech.get(find(speech, name) or "", ""))
        for name, v in voices.items()
        if not heard or name in heard
    )


def dialogue_people(roles: Mapping[str, str], genders: Mapping[str, str]) -> tuple[Person, ...]:
    """A dialogue's speakers, by their letter, each named for their role."""
    people: list[Person] = []
    for key, role in roles.items():
        gender = genders.get(key)
        if role.strip() and gender in GENDERS:
            people.append(Person(key, role.strip(), "male" if gender == "male" else "female"))
    return tuple(people)


def request_message(request: AsksRequest) -> str:
    language = LANGUAGES[request.language]
    unit = request.unit
    about = [
        f'The learner is on a course unit called "{unit.title}".' if unit.title else "",
        f"By its end they can: {unit.goal}." if unit.goal else "",
        f"Its words they know: {', '.join(unit.words)}." if unit.words else "",
    ]
    message = _REQUEST.format(
        lines="\n".join(
            f"{parse_line(ln.text, language.spaced)[0]} | {ln.english}" for ln in request.lines
        ),
        people="\n".join(
            f"- {p.name} ({'a man' if p.gender == 'male' else 'a woman'})"
            + (f". How they talk: {p.speech}" if p.speech else "")
            for p in request.people
        ),
        unit=" ".join(a for a in about if a),
        language=language.name,
        spacing="" if language.spaced else ", with no spaces between words",
    )
    if request.problems:
        message += _AGAIN.format(problems="\n".join(f"- {p}" for p in request.problems))
    return message


def read(raw: Any, request: AsksRequest, lexicon: Checker) -> tuple[Asks | None, tuple[str, ...]]:
    """What Claude wrote as `Asks`, or None and what was wrong with it."""
    language = request.language
    if not isinstance(raw, dict):
        return None, ("The answer had none of its parts.",)
    by_name = {p.name: p for p in request.people}
    named = find(by_name, str(raw.get("speaker") or ""))
    if named is None:
        return None, (f"The speaker must be one of: {', '.join(by_name)}.",)
    person = by_name[named]
    problems: list[str] = []
    place = (plain(raw.get("place")) or "").rstrip(".")
    if not place or len(place) > MAX_PLACE:
        problems.append(f"The place must be one short sentence, at most {MAX_PLACE} characters.")
    given = raw.get("lines")
    given = given if isinstance(given, list) else []
    if len(given) != ASKED:
        problems.append(f"There must be exactly {ASKED} lines.")
    words, names = text_words(request.lines, lexicon)
    lines: list[Ask] = []
    for item in given:
        text = plain(item.get("text")) if isinstance(item, dict) else None
        english = plain(item.get("english")) if isinstance(item, dict) else None
        if text is None or english is None or len(text) > MAX_LINE:
            problems.append("Each line needs its text and its English, short and in plain text.")
            continue
        text = written(text, language)
        if unknown_words(text, lexicon, words, names) > MAX_UNKNOWN:
            problems.append(f"Too many words the learner doesn't know, in: {text}")
        if wrong := wrong_gender_words(language, text, person.gender):
            who = "a man" if person.gender == "male" else "a woman"
            problems.append(f"{person.name} is {who}, who wouldn't say {', '.join(wrong)}: {text}")
        split = "|".join(lexicon.segment(text))  # as the model writes a line, which these read
        problems += polite_i_problems(language, [(person.name, person.gender, split)])
        problems += kha_problems(language, [split])
        lines.append(Ask(text, english))
    if problems:
        return None, tuple(problems)
    return Asks(person.key, person.name, person.gender, place, tuple(lines)), ()


def claude_asks(client: anthropic.AsyncAnthropic) -> WriteAsks:
    async def write(request: AsksRequest) -> tuple[Any, Usage]:
        return await ask_editor(
            client,
            _SYSTEM.format(language=LANGUAGES[request.language].name),
            request_message(request),
            SCHEMA,
            doing="write a character's questions",
        )

    return write
