"""The weekly test's questions that Claude writes (docs/read-and-listen/architecture.md, Weekly test):
a short passage with gaps in it, and sentences with one mistake each, in one language, on the grammar
points the test asks. The rest of a test is made on the phone from the learner's skill cards and the
grammar drills' stock; these are the two kinds the phone can't make.

The app asks for them when a test is due (POST /api/weekly-test). They're written in the background,
one call a language a week, and kept for that week, so starting the test, or taking it again, never
waits on Claude. A week whose call fails is tried again after `RETRY_AFTER`, at most `MAX_TRIES`
times; until then the test goes ahead without them.

Generate, then verify in code, never repair:

- **A gap** is kept by drills.check's rules: the point's finder finds the point in the answer and in
  none of the wrong choices. A gap that fails is filled in with its answer and read as plain text, so
  the passage still reads as written. The passage is kept when at least `MIN_GAPS` gaps pass and it
  has at most `MAX_UNKNOWN_PASSAGE` words outside the known ones.
- **A mistake** is kept when the finder finds the point in the right word within the corrected
  sentence and not in the wrong word within the sentence as shown, the wrong word differs from the
  right one, and the corrected sentence has at most
  `drills.MAX_UNKNOWN` words outside the known ones.

Nothing here grades a card: the test's results stay on the phone.
"""

import json
import logging
import sqlite3
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Literal, cast

import anthropic
from anthropic.types.beta import BetaMessageParam, BetaOutputConfigParam, BetaTextBlockParam

from franki_reader import drills, grammar, store
from franki_reader.claude_errors import NoAnswer, answer_text, didnt_answer
from franki_reader.coverage import Checker
from franki_reader.generator import MODEL, Usage, system_prompt, usage_of
from franki_reader.grammar import Point
from franki_reader.languages import LANGUAGES, Code
from franki_reader.lexicon import Entry
from franki_reader.speaker import either_speaker

log = logging.getLogger(__name__)

PASSAGE_SENTENCES = 6  # sentences the passage is asked to have
PASSAGE_GAPS = 5  # gaps asked for in it
MIN_GAPS = 3  # gaps that must pass for the passage to be kept
MAX_UNKNOWN_PASSAGE = 3  # words in the whole passage outside the known ones
MISTAKES = 4  # sentences with a mistake asked for
MAX_POINTS = 8  # points one test's questions are written on
MAX_TRIES = 3  # calls a language's week may make
RETRY_AFTER = timedelta(hours=1)  # before a failed week is tried again
MAX_TOKENS = 8000

_REQUEST = """\
Write questions for a weekly grammar test in {language}, on these grammar points (id: name, what it does):
{points}

1. A passage: {sentences} short sentences that tell one small, connected everyday story, using only
words from the list. In {gaps} of the sentences, leave one gap where one of the points goes, using
a different point for each gap where there are enough. For each sentence give:
- before, answer, after: the sentence split at the gap (answer is the words that fill it); for a
  sentence with no gap, put the whole sentence in before and leave answer and after empty
- english: the sentence in English
- wrong: for a gap, {wrong} other forms that fit the gap's slot but not the point (the same verb in
  other tenses or moods, or other particles), each wrong in this sentence; empty for no gap
- point: the gap's point id; empty for no gap
- title: give the passage a short title in English

2. Mistakes: {mistakes} short, separate sentences of 4 to 10 words, each with exactly one mistake
in one of the points, the kind a learner makes (the wrong tense, the wrong ending, the wrong
particle). Use a different point for each where there are enough. Give:
- before, wrong, after: the sentence as the learner wrote it, split at the mistaken word or words
- right: what should be there instead of wrong
- english: the corrected sentence in English
- point: the point the mistake is in

The learner answers before seeing the English, so the {language} alone must make each answer the
only right one. Check each wrong choice and each mistake as a native speaker would: a wrong choice
put in the gap, or the mistaken sentence as written, must not make a correct sentence with another
meaning. Write the way an ordinary person talks. before + answer + after, and before + right +
after, must each read as the whole sentence{spacing}. Write plain text: no `|`, no asterisks, no
tildes. Do not use em dashes.{speaker}"""

_GAP_FIELDS = ("before", "answer", "after", "english", "point")
_MISTAKE_FIELDS = ("before", "wrong", "right", "after", "english", "point")

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "passage": {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "sentences": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            **{k: {"type": "string"} for k in _GAP_FIELDS},
                            "wrong": {"type": "array", "items": {"type": "string"}},
                        },
                        "required": [*_GAP_FIELDS, "wrong"],
                        "additionalProperties": False,
                    },
                },
            },
            "required": ["title", "sentences"],
            "additionalProperties": False,
        },
        "mistakes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {k: {"type": "string"} for k in _MISTAKE_FIELDS},
                "required": list(_MISTAKE_FIELDS),
                "additionalProperties": False,
            },
        },
    },
    "required": ["passage", "mistakes"],
    "additionalProperties": False,
}


class WeekFailed(Exception):
    """Claude couldn't write a week's questions; logged, and tried again later. `usage` is what the
    failed call was billed for, when Claude answered at all."""

    def __init__(self, message: str, usage: Usage | None = None) -> None:
        super().__init__(message)
        self.usage = usage or Usage()


# Writes a language's questions on the points from its entries: the answer as Claude gave it, and
# what that cost.
WriteTest = Callable[[list[Entry], Code, tuple[Point, ...]], Awaitable[tuple[Any, Usage]]]


@dataclass(frozen=True)
class Sentence:
    """A sentence of the passage: a gap's (`point` set, `answer` and `wrong` filled), or plain text
    in `before` alone."""

    before: str
    answer: str
    after: str
    english: str
    wrong: tuple[str, ...]
    point: str | None


@dataclass(frozen=True)
class Passage:
    title: str
    sentences: tuple[Sentence, ...]


@dataclass(frozen=True)
class Mistake:
    before: str
    wrong: str
    right: str
    after: str
    english: str
    point: str


@dataclass(frozen=True)
class Written:
    passage: Passage | None
    mistakes: tuple[Mistake, ...]


def request_message(language: Code, points: tuple[Point, ...]) -> str:
    spaced = LANGUAGES[language].spaced
    return _REQUEST.format(
        language=LANGUAGES[language].name,
        points="\n".join(f"- {p.id}: {p.name} ({p.note})" for p in points),
        sentences=PASSAGE_SENTENCES,
        gaps=PASSAGE_GAPS,
        wrong=drills.WRONG,
        mistakes=MISTAKES,
        speaker=f"\n\n{said}" if (said := either_speaker(language)) else "",
        spacing=", spaces included" if spaced else ", with no spaces between words",
    )


def _strings(raw: dict[str, Any], keys: tuple[str, ...]) -> dict[str, str] | None:
    """The fields as strings, or None when one isn't."""
    out = {k: raw.get(k) for k in keys}
    return cast(dict[str, str], out) if all(isinstance(v, str) for v in out.values()) else None


def _plain(text: str) -> bool:
    """Free of what a line Claude writes mustn't carry: markup the reader uses, and em dashes."""
    return not any(c in text for c in "|*~—")


def check_sentence(raw: object, points: dict[str, Point], lexicon: Checker) -> Sentence | None:
    """A passage sentence: its gap kept by drills.check's rules, or filled in with its answer when
    the gap fails them. None only for a sentence that can't be read at all."""
    if not isinstance(raw, dict):
        return None
    fields = _strings(raw, _GAP_FIELDS)
    wrong_raw = raw.get("wrong")
    if fields is None or not isinstance(wrong_raw, list):
        return None
    before, answer, after = fields["before"], fields["answer"], fields["after"]
    english = fields["english"].strip()
    whole = before + answer + after
    if not whole.strip() or not english or not _plain(whole + english):
        return None
    point = points.get(fields["point"].strip())
    plain = Sentence(whole, "", "", english, (), None)
    if point is None or not answer.strip():
        return plain
    gap = drills.check(
        {
            "before": before,
            "answer": answer,
            "after": after,
            "english": english,
            "wrong": wrong_raw,
            "hint": "",
        },
        point,
        lexicon,
    )
    if gap is None:
        return plain
    return Sentence(gap.before, gap.answer, gap.after, gap.english, gap.wrong, point.id)


def check_passage(raw: object, points: dict[str, Point], lexicon: Checker) -> Passage | None:
    """The passage, kept only if the code agrees with it (see the module's docstring)."""
    if not isinstance(raw, dict) or not isinstance(raw.get("sentences"), list):
        return None
    title = raw.get("title")
    if not isinstance(title, str) or not title.strip() or not _plain(title):
        return None
    sentences = [check_sentence(s, points, lexicon) for s in raw["sentences"]]
    if any(s is None for s in sentences):
        return None
    kept = tuple(s for s in sentences if s is not None)
    if sum(1 for s in kept if s.point) < MIN_GAPS:
        return None
    unknown = sum(len(drills.unknown_in(s.before + s.answer + s.after, lexicon)) for s in kept)
    if unknown > MAX_UNKNOWN_PASSAGE:
        return None
    return Passage(title.strip(), kept)


def check_mistake(raw: object, points: dict[str, Point], lexicon: Checker) -> Mistake | None:
    """A sentence with a mistake, kept only if the code agrees with it (see the module's docstring)."""
    if not isinstance(raw, dict):
        return None
    fields = _strings(raw, _MISTAKE_FIELDS)
    if fields is None:
        return None
    before, after = fields["before"], fields["after"]
    wrong, right, english = (
        fields["wrong"].strip(),
        fields["right"].strip(),
        fields["english"].strip(),
    )
    point = points.get(fields["point"].strip())
    if point is None or not wrong or not right or not english:
        return None
    if wrong.casefold() == right.casefold() or not _plain(before + wrong + right + after + english):
        return None
    corrected = before + right + after
    if not drills.found_in(corrected, right, point, lexicon):
        return None
    # A "mistake" that's the point too would be marked wrong when it isn't.
    if drills.found_in(before + wrong + after, wrong, point, lexicon):
        return None
    if len(drills.unknown_in(corrected, lexicon)) > drills.MAX_UNKNOWN:
        return None
    return Mistake(before, wrong, right, after, english, point.id)


def checked(raw: object, points: tuple[Point, ...], lexicon: Checker) -> Written:
    """What of Claude's answer passes: the passage or none, and the mistakes that pass."""
    by_id = {p.id: p for p in points}
    if not isinstance(raw, dict):
        return Written(None, ())
    passage = check_passage(raw.get("passage"), by_id, lexicon)
    found = raw.get("mistakes")
    mistakes = [check_mistake(m, by_id, lexicon) for m in found] if isinstance(found, list) else []
    return Written(passage, tuple(m for m in mistakes if m is not None)[:MISTAKES])


def written_json(w: Written) -> dict[str, Any]:
    """A week's questions as they're kept and sent."""
    return {
        "passage": (
            {
                "title": w.passage.title,
                "sentences": [
                    {
                        "before": s.before,
                        "answer": s.answer,
                        "after": s.after,
                        "english": s.english,
                        "wrong": list(s.wrong),
                        "point": s.point,
                    }
                    for s in w.passage.sentences
                ],
            }
            if w.passage
            else None
        ),
        "mistakes": [
            {
                "before": m.before,
                "wrong": m.wrong,
                "right": m.right,
                "after": m.after,
                "english": m.english,
                "point": m.point,
            }
            for m in w.mistakes
        ],
    }


def points_for_test(language: Code, point_ids: list[str]) -> tuple[Point, ...]:
    """The points asked for that this server knows in the language, at most `MAX_POINTS`."""
    found = (grammar.POINTS.get(pid) for pid in dict.fromkeys(point_ids))
    return tuple(p for p in found if p is not None and p.language == language)[:MAX_POINTS]


State = Literal["ready", "writing", "failed", "off"]


def state_of(
    conn: sqlite3.Connection,
    language: Code,
    week: str,
    now: datetime,
    can_write: bool,
    writing: set[tuple[str, str]],
) -> tuple[State, dict[str, Any] | None]:
    """Where a week's questions are: kept (with them), being written, failed for now (tried
    `MAX_TRIES` times, or within `RETRY_AFTER` of the last try), or off (no Claude key)."""
    kept = store.weekly_test(conn, language, week)
    if kept is not None and kept.questions is not None:
        return "ready", kept.questions
    if (language, week) in writing:
        return "writing", None
    if not can_write:
        return "off", None
    if kept is not None and (
        kept.tries >= MAX_TRIES or (kept.tried_at is not None and now - kept.tried_at < RETRY_AFTER)
    ):
        return "failed", None
    return "writing", None


async def write_week(
    conn: sqlite3.Connection,
    snapshot: Callable[[Code], tuple[list[Entry], Checker]],
    write: WriteTest,
    language: Code,
    week: str,
    point_ids: list[str],
    now: Callable[[], datetime],
    writing: set[tuple[str, str]],
) -> None:
    """Writes a week's questions, unless they're kept, being written (`writing`, shared between
    requests) or not to be tried yet (`state_of`). A call that kept nothing counts as a try; its
    cost is kept either way."""
    key = (language, week)
    points = points_for_test(language, point_ids)
    if not points or key in writing:
        return
    if state_of(conn, language, week, now(), True, writing)[0] != "writing":
        return
    writing.add(key)
    try:
        entries, lexicon = snapshot(language)
        raw, used = await write(entries, language, points)
        result = checked(raw, points, lexicon)
        store.save_call_cost(conn, "weekly_test", language, now(), used.cost_usd())
        kept = result.passage is not None or bool(result.mistakes)
        store.save_weekly_test(conn, language, week, written_json(result) if kept else None, now())
    except WeekFailed as e:
        log.warning("Couldn't write the weekly test for %s, week of %s: %s", language, week, e)
        if e.usage != Usage():
            store.save_call_cost(conn, "weekly_test", language, now(), e.usage.cost_usd())
        store.save_weekly_test(conn, language, week, None, now())
    finally:
        writing.discard(key)


def claude_test(client: anthropic.AsyncAnthropic) -> WriteTest:
    output_config: BetaOutputConfigParam = {
        "effort": "medium",
        "format": {"type": "json_schema", "schema": SCHEMA},
    }

    async def write(
        entries: list[Entry], language: Code, points: tuple[Point, ...]
    ) -> tuple[Any, Usage]:
        # The texts' own word list, cached, as the drills' and texts' requests send it.
        system: list[BetaTextBlockParam] = [
            {
                "type": "text",
                "text": system_prompt(entries, language),
                "cache_control": {"type": "ephemeral"},
            }
        ]
        messages = [{"role": "user", "content": request_message(language, points)}]
        try:
            response = await client.beta.messages.create(
                model=MODEL,
                max_tokens=MAX_TOKENS,
                system=system,
                messages=cast(list[BetaMessageParam], messages),
                output_config=output_config,
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
        except anthropic.APIError as e:
            raise WeekFailed(didnt_answer(e)) from e
        used = usage_of(response)
        try:
            text = answer_text(response)
        except NoAnswer as e:
            raise WeekFailed(f"No questions ({e.reason})", used) from e
        try:
            return json.loads(text), used
        except json.JSONDecodeError as e:
            raise WeekFailed("The answer wasn't valid JSON", used) from e

    return write
