"""Which corrected lines are worth practicing (corrections.py, "Mistakes that come back"), and what each says.

A line comes back in a later conversation for the learner to say right, with somebody else and about
something else. Two that came back on 2 January 2027 had nothing to practice: a word said twice while
thinking, and a line that had named the wrong town. Claude is asked that about each new correction once, in
a call of its own after the feedback, so nobody waits for it, and what it turns down is never brought back
or counted. The same call says what each line means, which is what the learner is shown while they try to
say it again: the ones from before that day came without it.
"""

import sqlite3
from collections.abc import Awaitable, Callable
from typing import Any

import anthropic

from franki_reader.corrections import Correction, Sorted, save_sorted, unsorted
from franki_reader.generator import Usage
from franki_reader.languages import LANGUAGES, Code
from franki_reader.situations import SituationFailed, ask_claude

TOKENS = 4000

SYSTEM = (
    "You look after a language learner's list of mistakes to practice. Each one comes back in a later "
    "conversation, with somebody else and about something else, for them to say right there. Below are lines "
    "they said or wrote, each with its correction and why it changed. For each, give its `number` and "
    "`again`: whether they could make the same mistake in another conversation. It is true for a word used "
    "where another belongs, a word missing or not needed, the order of the words, an ending, or a set phrase "
    "said wrong. It is false when there is nothing to get right next time: the correction put in what they "
    "meant that once (another person, place, thing or fact), took out a word they repeated or started over "
    "while thinking, changed a word that a phone wrote down wrong for one that sounds like it, or only made "
    "a line that was fine shorter, longer or more natural. When a line changed in more than one way, go by "
    "the change that its note is mainly about. Give `english` as well: what the corrected line says, in plain "
    "natural English, all of it and nothing added. They will see only that while they try to say it again."
)

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "mistakes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "number": {"type": "integer"},
                    "again": {"type": "boolean"},
                    "english": {"type": "string"},
                },
                "required": ["number", "again", "english"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["mistakes"],
    "additionalProperties": False,
}

# Claude's answer about these corrections, and what asking cost.
JudgeWorth = Callable[[Code, list[Correction]], Awaitable[tuple[dict[str, Any], Usage]]]


def message(language: Code, mistakes: list[Correction]) -> str:
    listed = "\n\n".join(
        f"{i}. {c.written}\nCorrected: {c.corrected}\nNote: {c.note}"
        for i, c in enumerate(mistakes, 1)
    )
    return f"Language: {LANGUAGES[language].name}\n\n{listed}"


def read(answer: dict[str, Any], mistakes: list[Correction]) -> dict[int, Sorted]:
    """What was said of each correction, by its id. One Claude left out isn't there, so it's asked about
    again, and so is one worth practicing that came without its English."""
    out: dict[int, Sorted] = {}
    for item in answer.get("mistakes") or []:
        if not isinstance(item, dict):
            continue
        number, again, english = item.get("number"), item.get("again"), item.get("english")
        if isinstance(number, int) and isinstance(again, bool) and 1 <= number <= len(mistakes):
            says = english.replace("—", ", ") if isinstance(english, str) else ""
            out.setdefault(mistakes[number - 1].id, Sorted(again, says))
    return out


class Sorter:
    """Sorts a language's new corrections, one call at a time: two screens asking at once don't pay twice."""

    def __init__(self, judge: JudgeWorth | None) -> None:
        self._judge = judge
        self._busy: set[Code] = set()

    @property
    def on(self) -> bool:
        return self._judge is not None

    async def sort(
        self, conn: sqlite3.Connection, language: Code, cost: Callable[[Usage], None]
    ) -> None:
        """Asks about those nobody has asked about yet. A call that fails leaves them for the next time."""
        if self._judge is None or language in self._busy:
            return
        waiting = unsorted(conn, language)
        if not waiting:
            return
        self._busy.add(language)
        try:
            answer, used = await self._judge(language, waiting)
            cost(used)
            save_sorted(conn, read(answer, waiting))
        except SituationFailed as e:
            cost(e.usage)
        finally:
            self._busy.discard(language)


def claude_worth(client: anthropic.AsyncAnthropic) -> JudgeWorth:
    async def judge(language: Code, mistakes: list[Correction]) -> tuple[dict[str, Any], Usage]:
        messages = [{"role": "user", "content": message(language, mistakes)}]
        return await ask_claude(client, SYSTEM, messages, SCHEMA, TOKENS)

    return judge
