"""What a course unit's Listening and Replying cards ask in Review
(docs/read-and-listen/architecture.md, "Listening and Replying cards").

- **Listening:** short conversations between two people on the unit's topic, each with one question in
  English about what was said.
- **Replying:** lines someone says to the learner, each with an example answer. What the learner
  answers is corrected here (`Reply`, `read_reply`), and the one who asked says something back.

The app asks for a unit's set before its cards start (POST /api/unit-cards). It's written once, in the
background, and kept for good, so a card never waits on Claude: the phone keeps the whole set and
shows another one of it each time the card comes up.

Generate, then verify in code, never repair. An item is dropped when it breaks a rule the prompt gave
(`read_conversation`, `read_opener`): more words the learner doesn't know than `MAX_UNKNOWN`, or any
in the line that holds the answer; a Thai line with the other gender's words; a part missing. A
conversation's question must also be answered as marked by a second model that reads the conversation,
and not by one that doesn't (`confirmed`), so it has one right answer and can't be guessed. With fewer
than `MIN_ITEMS` left the writer is asked once more, with what was wrong.

Nothing here grades a card: the app only outlines a rating, and the learner chooses it.
"""

import asyncio
import logging
import random
import re
import sqlite3
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from typing import Any, Literal, cast

import anthropic

from franki_reader import drills, grammar, speaker, store
from franki_reader.comprehension import Checked, QuestionsFailed, ask_checker, plain
from franki_reader.corrections import KIND_PROPERTIES, NewCorrection, kind_ask, mistake_of
from franki_reader.coverage import Checker
from franki_reader.editor import EditFailed, ask_editor
from franki_reader.gender import GENDERS, kha_problems, polite_i_problems, wrong_gender_words
from franki_reader.generator import Usage
from franki_reader.languages import LANGUAGES, Code, Gender
from franki_reader.lesson import Learner
from franki_reader.lexicon import Entry
from franki_reader.mishearing import BY_SOUND, PHONE_SPELLS, adds_a_no, only_spelled, only_stumbled
from franki_reader.production import MAX_CHARS
from franki_reader.situations import SituationFailed, ask_claude, word_list
from franki_reader.typography import written

log = logging.getLogger(__name__)

Kind = Literal["listening", "replying"]

ASKED = 6  # items asked for in one call
MIN_ITEMS = 3  # a set with fewer isn't kept: the card would be learned by heart
LINES = 4  # lines in a conversation
CHOICES = 3  # answers to choose from
# Words outside the learner's and the unit's own, in one item.
MAX_UNKNOWN = 2
MAX_LINE = 90  # characters in a spoken line
MAX_ENGLISH = 110  # characters in a question, a context or a line's English
MAX_CHOICE = 45
MAX_NAME = 30
MAX_PLACE = 45
# A set that failed is tried again after an hour, and once a day from its third try.
RETRY_AFTER = timedelta(hours=1)
RETRY_LATER = timedelta(days=1)
QUICK_TRIES = 3
# Of what was wrong with a first draft, sent back with the second request.
MAX_PROBLEMS = 8

MAX_SAID = 300  # characters in a reply to correct
REPLY_TOKENS = 3000


@dataclass(frozen=True)
class Unit:
    """The course unit a set is for (src/tools/courses.ts), as the app sends it."""

    id: str
    title: str
    goal: str
    scene: str
    points: tuple[str, ...]
    words: tuple[tuple[str, str], ...]


@dataclass(frozen=True)
class SetRequest:
    language: Code
    kind: Kind
    unit: Unit
    entries: tuple[Entry, ...]
    # What was wrong with the first draft, for the second.
    problems: tuple[str, ...] = ()


# Writes a set: the answer as Claude gave it, and what that cost. Raises `EditFailed`.
WriteSet = Callable[[SetRequest], Awaitable[tuple[Any, Usage]]]


# ==== Writing a set ====

_SYSTEM = """\
You are a native {language} speaker who writes short spoken {language} for someone learning it. Each \
line must be what a person would really say there, plain and correct: never a word-for-word \
translation of an English sentence, and never stretched to fit a word in. Use only the learner's words \
(listed below, and the course unit's words in the request) in any of their forms, and people's names. \
Plain text only: no `|`, no asterisks, no tildes, no em dashes.

The learner's words, each with its meaning:
{words}"""

_UNIT = """\
The learner is on a course unit called "{title}". By its end they can: {goal}. Its scene: {scene}."""

_LISTENING = """\
Write {asked} conversations for the learner to listen to, each at a different everyday moment this \
unit is about, using its words and grammar. The learner hears one without seeing it, then answers a \
question about it. For each give:
- context: one short English sentence that names both people and says where they are or what they are \
doing ("Ton is showing Nok a photo."). It must not give the answer away.
- people: the two who talk, one man and one woman. For each, `name` in English letters, `written` as \
{language} writes the name, and `gender`.
- lines: exactly {lines}, the two taking turns. For each, `speaker` (1 or 2, the person's place in \
`people`), `text`, one short sentence or two very short ones, and `english`.
- question: one short question in English about something only this conversation says. Common sense \
must not answer it.
- choices: {choices} short answers in English, of the same kind and length. Exactly one is right by the \
conversation, and the others are believable but wrong by it.
- answer: the number of the right one, from 1.
- line: the number of the line that has the answer in it, from 1. Every word of that line must be one \
the learner knows.
- why: the right answer as one short English sentence ("She lives with her mom.")."""

_REPLYING = """\
Write {asked} lines that someone says to the learner, who answers out loud. Each is at a different \
everyday moment this unit is about, from a different person, and calls for an answer that uses the \
unit's words and grammar. For each give:
- who: the person, by a short name in English ("Auntie Wan"), and `gender`.
- place: where they are, in a few English words ("At her noodle shop").
- text: the one short line they say, a question or something that asks for an answer, and `english`.
- example: a short, natural answer the learner could give, with `example_english`. It uses this unit's \
grammar where it has any.
- reply: what the person says back to that answer, one short line, and `reply_english`.
Someone who hears only `text` must be able to answer it."""

_AGAIN = """

A first draft had these problems. Write a new set without them:
{problems}"""


def _strings(*names: str) -> dict[str, Any]:
    return {n: {"type": "string"} for n in names}


def _object(properties: dict[str, Any]) -> dict[str, Any]:
    return {
        "type": "object",
        "properties": properties,
        "required": list(properties),
        "additionalProperties": False,
    }


def _list(properties: dict[str, Any]) -> dict[str, Any]:
    return {"type": "array", "items": _object(properties)}


_GENDER = {"type": "string", "enum": list(GENDERS)}

SCHEMAS: dict[Kind, dict[str, Any]] = {
    "listening": _object(
        {
            "items": _list(
                {
                    **_strings("context", "question", "why"),
                    "people": _list({**_strings("name", "written"), "gender": _GENDER}),
                    "lines": _list({"speaker": {"type": "integer"}, **_strings("text", "english")}),
                    "choices": {"type": "array", "items": {"type": "string"}},
                    "answer": {"type": "integer"},
                    "line": {"type": "integer"},
                }
            )
        }
    ),
    "replying": _object(
        {
            "items": _list(
                {
                    **_strings("who", "place", "text", "english", "example", "example_english"),
                    **_strings("reply", "reply_english"),
                    "gender": _GENDER,
                }
            )
        }
    ),
}


def points_of(language: Code, ids: Sequence[str]) -> str:
    """The unit's grammar points this server knows, one a line, for a prompt."""
    found = (grammar.POINTS.get(i) for i in ids)
    return "\n".join(f"- {p.name}: {p.note}" for p in found if p and p.language == language)


def about(language: Code, unit: Unit) -> str:
    """What a prompt says about the unit: its goal, words and grammar."""
    points = points_of(language, unit.points)
    parts = [
        _UNIT.format(title=unit.title, goal=unit.goal.rstrip("."), scene=unit.scene.rstrip(".")),
        "Its words:\n" + "\n".join(f"- {word}: {meaning}" for word, meaning in unit.words),
        f"Its grammar:\n{points}" if points else "",
    ]
    return "\n\n".join(p for p in parts if p)


def _either_learner(language: Code) -> str:
    said = speaker.either_speaker(language)
    if not said:
        return ""
    return (
        f"\n\nAbout what the learner says (`example`): {said} What is said to the learner must not show"
        " whether they are a man or a woman either."
    )


def system_message(request: SetRequest) -> str:
    return _SYSTEM.format(
        language=LANGUAGES[request.language].name, words=word_list(list(request.entries))
    )


def request_message(request: SetRequest) -> str:
    language = LANGUAGES[request.language]
    asked = (_LISTENING if request.kind == "listening" else _REPLYING).format(
        asked=ASKED, language=language.name, lines=LINES, choices=CHOICES
    )
    message = f"{about(request.language, request.unit)}\n\n{asked}"
    if request.kind == "replying":
        message += _either_learner(request.language)
    if not language.spaced:
        message += "\n\nWrite with no spaces between words, as usual."
    if request.problems:
        message += _AGAIN.format(problems="\n".join(f"- {p}" for p in request.problems))
    return message


def claude_sets(client: anthropic.AsyncAnthropic) -> WriteSet:
    async def write(request: SetRequest) -> tuple[Any, Usage]:
        return await ask_editor(
            client,
            system_message(request),
            request_message(request),
            SCHEMAS[request.kind],
            doing="write a unit's cards",
        )

    return write


# ==== Checking what was written ====


def _key(word: str) -> str:
    return word.casefold()


def unknown(text: str, lexicon: Checker, unit: Unit, names: Sequence[str] = ()) -> list[str]:
    """The words of a line that are neither known, nor the unit's (in any form), nor a name."""
    for name in sorted(names, key=len, reverse=True):
        text = text.replace(name, " ")
    # A unit's word in the pieces a line splits it into too: 勉強する is two, s'habiller is two.
    taught = {
        _key(w) for word, _ in unit.words for w in (word, *word.split(), *lexicon.segment(word))
    }
    return [
        w
        for w in drills.unknown_in(text, lexicon)
        if _key(w) not in taught and _key(lexicon.entry_of(w) or w) not in taught
    ]


def _english(raw: object, most: int = MAX_ENGLISH) -> str | None:
    text = plain(raw)
    return text if text and len(text) <= most else None


def _spoken(raw: object, language: Code) -> str | None:
    text = plain(raw)
    return written(text, language) if text and len(text) <= MAX_LINE else None


def _thai_problems(
    language: Code, who: str, gender: Gender, text: str, lexicon: Checker
) -> list[str]:
    """A Thai line's words that don't fit who says it. The checks read the words split by `|`."""
    if language != "th":
        return []
    a_person = "a man" if gender == "male" else "a woman"
    said = [
        f"{who} is {a_person}, who wouldn't say {w}, in: {text}"
        for w in wrong_gender_words(language, text, gender)
    ]
    split = "|".join(lexicon.segment(text))
    return (
        said + polite_i_problems(language, [(who, gender, split)]) + kha_problems(language, [split])
    )


Read = tuple[dict[str, Any] | None, list[str]]


def read_conversation(raw: object, language: Code, unit: Unit, lexicon: Checker) -> Read:
    """A conversation as it's kept, or None and what was wrong with it."""
    if not isinstance(raw, dict):
        return None, []
    people: list[dict[str, str]] = []
    names: list[str] = []
    for p in raw.get("people") or []:
        name, own = (
            (_english(p.get("name"), MAX_NAME), plain(p.get("written")))
            if isinstance(p, dict)
            else (None, None)
        )
        if name and own and p.get("gender") in GENDERS:
            people.append({"name": name, "gender": p["gender"]})
            names += [own, name]
    if len(people) != 2 or people[0]["gender"] == people[1]["gender"]:
        return None, ["Each conversation needs two people with names, one man and one woman."]
    if people[0]["name"] == people[1]["name"]:
        return None, ["The two people in a conversation need different names."]
    given = raw.get("lines")
    if not isinstance(given, list) or len(given) != LINES:
        return None, [f"Each conversation must have exactly {LINES} lines."]
    lines: list[dict[str, Any]] = []
    problems: list[str] = []
    strange: list[list[str]] = []
    for item in given:
        who = item.get("speaker") if isinstance(item, dict) else None
        text = _spoken(item.get("text"), language) if isinstance(item, dict) else None
        english = _english(item.get("english")) if isinstance(item, dict) else None
        if who not in (1, 2) or text is None or english is None:
            return None, ["Each line needs its speaker, its text and its English, short and plain."]
        person = people[who - 1]
        problems += _thai_problems(
            language, person["name"], cast(Gender, person["gender"]), text, lexicon
        )
        strange.append(unknown(text, lexicon, unit, names))
        lines.append({"speaker": who - 1, "text": text, "english": english})
    if len({ln["speaker"] for ln in lines}) != 2:
        problems.append("Both people must speak in each conversation.")
    line = raw.get("line")
    if not isinstance(line, int) or isinstance(line, bool) or not 1 <= line <= LINES:
        return None, [*problems, "`line` must be the number of the line that has the answer in it."]
    if new := strange[line - 1]:
        problems.append(
            f"The line with the answer has words the learner doesn't know ({', '.join(new)}): {lines[line - 1]['text']}"
        )
    if (new := [w for ws in strange for w in ws]) and len(new) > MAX_UNKNOWN:
        problems.append(
            f"Too many words the learner doesn't know in one conversation: {', '.join(new)}"
        )
    context, question, why = (_english(raw.get(k)) for k in ("context", "question", "why"))
    raw_choices = raw.get("choices")
    choices = (
        [_english(c, MAX_CHOICE) for c in raw_choices] if isinstance(raw_choices, list) else []
    )
    answer = raw.get("answer")
    if context is None or question is None or why is None:
        return None, [
            *problems,
            "Each conversation needs its context, question and why, short and plain.",
        ]
    if (
        len(choices) != CHOICES
        or None in choices
        or len({str(c).casefold() for c in choices}) != CHOICES
    ):
        return None, [
            *problems,
            f"Each question needs {CHOICES} different short answers: {question}",
        ]
    if not isinstance(answer, int) or isinstance(answer, bool) or not 1 <= answer <= CHOICES:
        return None, [*problems, f"`answer` must be the number of the right answer: {question}"]
    if problems:
        return None, problems
    # The writer tends to put the right answer first, so they're kept in another order.
    order = list(range(CHOICES))
    random.Random(question).shuffle(order)
    return {
        "context": context,
        "people": people,
        "lines": lines,
        "question": question,
        "choices": [choices[i] for i in order],
        "answer": order.index(answer - 1),
        "line": line - 1,
        "why": why,
    }, []


def read_opener(raw: object, language: Code, unit: Unit, lexicon: Checker) -> Read:
    """A line to reply to as it's kept, or None and what was wrong with it."""
    if not isinstance(raw, dict):
        return None, []
    who, place = _english(raw.get("who"), MAX_NAME), _english(raw.get("place"), MAX_PLACE)
    gender = raw.get("gender")
    if who is None or place is None or gender not in GENDERS:
        return None, ["Each needs who says it, where they are and their gender, short and plain."]
    said: dict[str, str] = {}
    for part in ("text", "example", "reply"):
        text = _spoken(raw.get(part), language)
        english = _english(raw.get("english" if part == "text" else f"{part}_english"))
        if text is None or english is None:
            return None, [f"Each needs a short `{part}` and its English."]
        said[part], said["english" if part == "text" else f"{part}_english"] = text, english
    problems: list[str] = []
    for part in ("text", "reply"):
        problems += _thai_problems(language, who, gender, said[part], lexicon)
    if any(wrong_gender_words(language, said["example"], g) for g in GENDERS):
        problems.append(f"The example answer must be right for a man or a woman: {said['example']}")
    if new := unknown(said["text"], lexicon, unit):
        problems.append(
            f"The line has words the learner doesn't know ({', '.join(new)}): {said['text']}"
        )
    new = [w for part in ("example", "reply") for w in unknown(said[part], lexicon, unit)]
    if len(new) > MAX_UNKNOWN:
        problems.append(f"Too many words the learner doesn't know in the answers: {', '.join(new)}")
    if problems:
        return None, problems
    return {"who": who, "gender": gender, "place": place.rstrip("."), **said}, []


def read_set(
    raw: Any, request: SetRequest, lexicon: Checker
) -> tuple[list[dict[str, Any]], list[str]]:
    """The items that pass, each about something else, and what was wrong with the rest."""
    read = read_conversation if request.kind == "listening" else read_opener
    given = raw.get("items") if isinstance(raw, dict) else None
    kept: list[dict[str, Any]] = []
    problems: list[str] = []
    for item in given if isinstance(given, list) else []:
        found, wrong = read(item, request.language, request.unit, lexicon)
        problems += wrong
        if found is not None and all(first_words(found) != first_words(k) for k in kept):
            kept.append(found)
    return kept[:ASKED], problems


def first_words(item: dict[str, Any]) -> str:
    """What tells one item from another: the first thing said in it."""
    return str(item["lines"][0]["text"] if "lines" in item else item["text"])


# Answers each conversation's question, once with it and once without, and what that cost. Raises
# `QuestionsFailed`.
CheckSet = Callable[[Code, list[dict[str, Any]]], Awaitable[tuple[list[Checked], Usage]]]

_CHECK_READ = """\
Here are {n} short conversations, each with a question about it. Answer each question from its own \
conversation alone. Answer 0 when no choice is right by it, or more than one is.

{questions}"""

_CHECK_UNREAD = """\
Each of these {n} questions is about a short conversation you have not heard, and can't. Answer a \
question only when it and its choices alone make one choice clearly right; when it would be a guess, \
answer 0.

{questions}"""


def check_message(items: list[dict[str, Any]], with_lines: bool) -> str:
    """The questions as the checking model reads them, numbered from 1, with or without what's said."""
    parts = []
    for n, item in enumerate(items, 1):
        said = [
            f"{item['people'][ln['speaker']]['name']}: {ln['text']} ({ln['english']})"
            for ln in item["lines"]
        ]
        choices = [f"  {i}. {c}" for i, c in enumerate(item["choices"], 1)]
        parts.append(
            "\n".join(
                [
                    f"{n}. {item['context']}",
                    *(said if with_lines else []),
                    item["question"],
                    *choices,
                ]
            )
        )
    template = _CHECK_READ if with_lines else _CHECK_UNREAD
    return template.format(n=len(items), questions="\n\n".join(parts))


def read_checks(raw: Any, count: int) -> list[int | None]:
    """The checking model's answers as indices into each question's choices, None where it gave none."""
    out: list[int | None] = [None] * count
    items = raw.get("answers") if isinstance(raw, dict) else None
    for item in items if isinstance(items, list) else []:
        n, choice = (
            (item.get("question"), item.get("choice")) if isinstance(item, dict) else (None, None)
        )
        if (
            isinstance(n, int)
            and isinstance(choice, int)
            and 1 <= n <= count
            and 1 <= choice <= CHOICES
        ):
            out[n - 1] = choice - 1
    return out


def claude_set_check(client: anthropic.AsyncAnthropic) -> CheckSet:
    async def check(language: Code, items: list[dict[str, Any]]) -> tuple[list[Checked], Usage]:
        (read, read_cost), (unread, unread_cost) = await asyncio.gather(
            ask_checker(client, language, check_message(items, True)),
            ask_checker(client, language, check_message(items, False)),
        )
        answers = zip(read_checks(read, len(items)), read_checks(unread, len(items)), strict=True)
        return [Checked(r, u) for r, u in answers], read_cost + unread_cost

    return check


def confirmed(
    items: list[dict[str, Any]], answers: list[Checked]
) -> tuple[list[dict[str, Any]], list[str]]:
    """The conversations whose question the checking model answered as marked after reading them and
    couldn't answer without, and what was wrong with the others."""
    kept, problems = [], []
    for item, a in zip(items, answers, strict=False):
        if a.read != item["answer"]:
            problems.append(
                f"The conversation doesn't make one answer clearly right: {item['question']}"
            )
        elif a.unread == item["answer"]:
            problems.append(
                f"The question can be answered without the conversation: {item['question']}"
            )
        else:
            kept.append(item)
    return kept, problems


# ==== A unit's set ====

State = Literal["ready", "writing", "failed", "off"]
Key = tuple[str, str, str]  # language, unit id, kind


def state_of(
    conn: sqlite3.Connection, key: Key, now: datetime, can_write: bool, writing: set[Key]
) -> tuple[State, list[dict[str, Any]]]:
    """Where a set is: kept (with it), being written or about to be, failed for now, or off (no
    Claude key)."""
    kept = store.unit_card_set(conn, *key)
    if kept is not None and kept.items:
        return "ready", kept.items
    if key in writing:
        return "writing", []
    if not can_write:
        return "off", []
    if kept is not None and kept.tried_at is not None:
        wait = RETRY_AFTER if kept.tries < QUICK_TRIES else RETRY_LATER
        if now - kept.tried_at < wait:
            return "failed", []
    return "writing", []


async def write_set(
    conn: sqlite3.Connection,
    snapshot: Callable[[Code], tuple[list[Entry], Checker]],
    write: WriteSet,
    check: CheckSet | None,
    language: Code,
    kind: Kind,
    unit: Unit,
    now: Callable[[], datetime],
    writing: set[Key],
) -> None:
    """Writes a unit's set, unless it's kept, being written (`writing`, shared between requests) or
    not to be tried yet (`state_of`). A second call is made when the first leaves fewer than
    `MIN_ITEMS`; what passed in either is kept. Each call's cost is kept whatever came of it."""
    key: Key = (language, unit.id, kind)
    if key in writing or state_of(conn, key, now(), True, writing)[0] != "writing":
        return
    writing.add(key)

    def spent(used: Usage) -> None:
        if used != Usage():
            store.save_call_cost(conn, "unit_cards", language, now(), used.cost_usd())

    kept: list[dict[str, Any]] = []
    try:
        entries, lexicon = snapshot(language)
        problems: list[str] = []
        for _ in range(2):
            request = SetRequest(
                language, kind, unit, tuple(entries), tuple(problems[:MAX_PROBLEMS])
            )
            raw, used = await write(request)
            spent(used)
            items, problems = read_set(raw, request, lexicon)
            if kind == "listening" and items and check is not None:
                answers, used = await check(language, items)
                spent(used)
                items, unclear = confirmed(items, answers)
                problems += unclear
            known = {first_words(k) for k in kept}
            kept += [i for i in items if first_words(i) not in known]
            if len(kept) >= MIN_ITEMS:
                break
            log.info("Unit cards for %s %s %s: %d kept. %s", *key, len(kept), "; ".join(problems))
    except (EditFailed, QuestionsFailed) as e:
        log.warning("Couldn't write the %s cards for %s, %s: %s", kind, language, unit.id, e)
        spent(e.usage)
    finally:
        enough = len(kept) >= MIN_ITEMS
        store.save_unit_card_set(conn, *key, kept[:ASKED] if enough else None, now())
        writing.discard(key)


# ==== Correcting a reply ====


@dataclass(frozen=True)
class Reply:
    language: Code
    unit: Unit
    who: str
    place: str
    gender: Gender
    text: str  # what was said to the learner
    english: str
    said: str  # what the learner answered
    spoken: bool  # out loud, so a phone's speech recognition wrote it down
    learner: Learner | None = None
    # What a first try took a misheard answer as, when it can't be right (`corrected_reply`).
    doubted: str = ""


CheckReply = Callable[[Reply], Awaitable[tuple[dict[str, Any], Usage]]]

_REPLY_SYSTEM = """\
You are a native {language} speaker with two jobs. Someone learning {language} was told one line and \
answered it. First, as their tutor, correct the answer. Then, as the person who said the line, say one \
short thing back.

As the tutor give:
- `heard`: an empty string, unless what they answered was written in Latin letters instead of \
{language}'s own script, or a phone misheard it (below). Then it is what they said, in the right script, \
with their mistakes left in.
- `corrected`: their answer with only its mistakes fixed, and exactly their answer when it has none. \
Never correct style: a plain answer that a speaker would accept is right, and so is a short one, and a \
softening or polite word that can be said there stays (the นะ in ขอบคุณนะครับ). Never \
add something they didn't say. An empty string when you can't tell what they meant.
- `corrected_english`: what `corrected` says in English, all of it.
- `note`: when something was wrong, one short plain English sentence on the most important thing that \
changed, naming the word in {language}. When the answer is correct {language} but doesn't answer the \
line, or can't be understood, say so. Otherwise an empty string.
- `missed`: true when what was wrong is something the unit below teaches (one of its grammar points, or \
one of its words, wrong or left out), when the answer doesn't answer the line, or when it can't be \
understood. False for any other mistake, and when nothing was wrong.

As the other person give:
- `reply`: one short natural line back to what the learner meant, in simple words, in the person's own \
voice. Don't correct them and don't ask anything. An empty string when you can't tell what they meant.
- `reply_english`: what it says in English.

{how}

Keep `note` under {most} characters. Do not use em dashes.

{unit}"""

_SPOKEN = (
    "They answered out loud and a phone's speech recognition wrote it down, with no punctuation. It"
    f" mishears. {BY_SOUND} Give their answer with that word in `heard`. A misheard word is the phone's"
    " mistake and not theirs: never write a `note` about one, and `missed` is never true because of one."
    " The sounds people make while thinking (um, อ่า, เอ่อ) and a word started over aren't mistakes:"
    " leave them out of `heard` and `corrected`."
    f" {PHONE_SPELLS}"
)
_DOUBTED = (
    "\n\nA first try took this as {heard}, which has a no in it that the phone wrote no word for. They"
    " didn't say that. Take it as words that sound like what the phone wrote, adding none."
)
_TYPED = "They typed their answer. Missing punctuation and capital letters aren't mistakes."

REPLY_SCHEMA: dict[str, Any] = _object(
    {
        **_strings("heard", "corrected", "corrected_english", "note"),
        "missed": {"type": "boolean"},
        **_strings("reply", "reply_english"),
        **KIND_PROPERTIES,
    }
)


def reply_system(reply: Reply) -> str:
    text = _REPLY_SYSTEM.format(
        language=LANGUAGES[reply.language].name,
        how=_SPOKEN if reply.spoken else _TYPED,
        most=MAX_CHARS,
        unit=about(reply.language, reply.unit),
    )
    judged = speaker.judge_note(reply.language, reply.learner)
    return text + (f"\n\n{judged}" if judged else "") + kind_ask(reply.language, "their answer")


def reply_message(reply: Reply) -> str:
    who = "a man" if reply.gender == "male" else "a woman"
    return (
        f"{reply.who} ({who}). {reply.place}.\n"
        f"{reply.who} said: {reply.text} ({reply.english})\n"
        f"The learner answered: {reply.said}"
        + (_DOUBTED.format(heard=reply.doubted) if reply.doubted else "")
    )


_SOUND = re.compile(r"[\W_]+")


def same(a: str, b: str) -> bool:
    """Whether two lines say the same words: punctuation, spaces and capitals aside."""
    return _SOUND.sub("", a).casefold() == _SOUND.sub("", b).casefold()


def read_reply(answer: dict[str, Any], reply: Reply) -> dict[str, Any]:
    """Claude's answer as the app shows it. `right` is worked out from the words, so a changed line is
    never called right, nor a line with only its punctuation changed wrong."""
    got = {
        k: " ".join(v.split()) if isinstance(v := answer.get(k), str) else ""
        for k in ("heard", "corrected", "corrected_english", "note", "reply", "reply_english")
    }
    said = got["heard"] or reply.said
    corrected = written(got["corrected"], reply.language) if got["corrected"] else ""
    right = bool(corrected) and (
        same(said, corrected)
        or only_stumbled(reply.language, said, corrected)
        or (reply.spoken and only_spelled(reply.language, said, corrected))
    )
    missed = answer.get("missed") is True or not corrected
    # The person's own line, dropped rather than said in the other gender's words.
    back = got["reply"]
    if not got["reply_english"] or wrong_gender_words(reply.language, back, reply.gender):
        back = ""
    return {
        "said": said,
        "right": right,
        "corrected": said if right else corrected,
        "corrected_english": got["corrected_english"][:MAX_CHARS],
        # A note beside "Nothing to correct." would say nothing: it's kept when the answer missed.
        "note": got["note"][:MAX_CHARS] if missed or not right else "",
        "missed": missed,
        "reply": written(back, reply.language) if back else "",
        "reply_english": got["reply_english"] if back else "",
        "mistake": None if right or not corrected else mistake_of(answer, said, reply.language),
    }


# Shown over an example answer, in place of a guess that can't be right.
UNHEARD = "This is what your phone wrote down, and it isn't clear from it what you said."


async def corrected_reply(check: CheckReply, reply: Reply) -> tuple[dict[str, Any], Usage]:
    """Claude's answer about a reply, asked once more when it took a misheard yes as a no (`adds_a_no`).
    A second try that does the same is left as an answer nobody could make out, never shown as what
    the learner said."""

    def doubted(answer: dict[str, Any]) -> str:
        """What it took the answer as, when that can't be right, else nothing."""
        raw = answer.get("heard")
        heard = " ".join(raw.split()) if isinstance(raw, str) and reply.spoken else ""
        return heard if adds_a_no(reply.language, reply.said, heard) else ""

    answer, used = await check(reply)
    if not (heard := doubted(answer)):
        return answer, used
    log.info("A reply in %s was taken as a no the phone never wrote.", reply.language)
    try:
        answer, more = await check(replace(reply, doubted=heard))
    except SituationFailed as e:
        raise SituationFailed(str(e), used + e.usage) from e
    if doubted(answer):
        nothing = dict.fromkeys(("heard", "corrected", "corrected_english", "reply"), "")
        answer = {**answer, **nothing, "note": UNHEARD}
    return answer, used + more


def corrections_of(read: dict[str, Any]) -> list[NewCorrection]:
    """The correction to keep for the Mistakes page: one Claude named the mistake of."""
    if read["mistake"] is None:
        return []
    said, corrected, english = read["said"], read["corrected"], read["corrected_english"]
    return [NewCorrection(said, corrected, english, read["note"], read["mistake"])]


def claude_replies(client: anthropic.AsyncAnthropic) -> CheckReply:
    async def check(reply: Reply) -> tuple[dict[str, Any], Usage]:
        messages = [{"role": "user", "content": reply_message(reply)}]
        return await ask_claude(client, reply_system(reply), messages, REPLY_SCHEMA, REPLY_TOKENS)

    return check
