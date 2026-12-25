"""The course unit the learner is on, for the story to be written with (docs/read-and-listen/architecture.md,
Stories: a course unit's episode).

The course itself lives in the app (src/tools/courses.ts), which works out the unit under way from the
cards. The app says which one it is whenever that changes, and the next episode of the language's
pinned story is written with its words, so reading the story is the unit's own reading and listening.
The unit's grammar needs nothing here: its points have cards, and a text already practices the points
whose cards are being learned (`store.from_cards`).

An episode written this way names its unit (`texts.unit`). It gets questions on its opening lines,
heard before they're seen, beside the ones on the rest (comprehension.py), and two questions a
character asks the learner to answer aloud (character_asks.py). Nothing here grades a card.
"""

import json
import random
import sqlite3
from collections.abc import Collection, Mapping
from dataclasses import dataclass
from datetime import datetime

from franki_reader.languages import Code
from franki_reader.lexicon import Entry
from franki_reader.stretch import STRETCH_CHOICES, pick_stretch, waiting

# How many of an episode's first lines are heard with their words hidden, then asked about. The app
# hides as many (src/reader/unitText.ts, `OPENING_LINES`; its test reads this file).
OPENING_LINES = 3
# Fewer of the unit's words than this among the practice words offered, and others are offered too.
OWN_CHOICES = 8


@dataclass(frozen=True)
class CourseUnit:
    id: str  # the app's own id for it
    title: str
    goal: str  # what the learner can do by its end, starting with the verb
    scene: str  # a place to use it in, in a few words
    words: tuple[str, ...]  # the unit's words the learner has started, as the deck has them


def save(conn: sqlite3.Connection, language: Code, unit: CourseUnit | None, now: datetime) -> None:
    """Keeps the unit under way in a language, in place of the last; None when there is none."""
    with conn:
        if unit is None:
            conn.execute("DELETE FROM course_units WHERE language = ?", (language,))
            return
        conn.execute(
            "INSERT OR REPLACE INTO course_units (language, unit, title, goal, scene, words,"
            " updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                language,
                unit.id,
                unit.title,
                unit.goal,
                unit.scene,
                json.dumps(list(unit.words), ensure_ascii=False),
                now.isoformat(),
            ),
        )


def load(conn: sqlite3.Connection, language: Code) -> CourseUnit | None:
    row = conn.execute(
        "SELECT unit, title, goal, scene, words FROM course_units WHERE language = ?", (language,)
    ).fetchone()
    if row is None:
        return None
    unit, title, goal, scene, words = row
    return CourseUnit(unit, title, goal, scene, tuple(json.loads(words)))


def usable(unit: CourseUnit, entries: list[Entry], days: int) -> CourseUnit:
    """The unit with only the words a text may show now: studied, and not due today and unreviewed
    (`stretch.waiting`), whose review comes before their next sight."""
    shown = {e.text for e in entries if e.tier != "unreviewed" and not waiting(e, days)}
    return CourseUnit(
        unit.id, unit.title, unit.goal, unit.scene, tuple(w for w in unit.words if w in shown)
    )


def choices(
    unit: CourseUnit,
    entries: list[Entry],
    rng: random.Random,
    practiced: Mapping[str, int],
    days: int,
    today: Collection[str],
    leeches: bool,
) -> list[Entry]:
    """The practice words to offer an episode: the unit's own that any text could practice today, then
    others only when the unit has too few, so an episode is about the unit while it can be."""
    words = set(unit.words)
    own = pick_stretch(
        [e for e in entries if e.text in words], STRETCH_CHOICES, rng, practiced, days, today=today
    )
    if len(own) >= OWN_CHOICES:
        return own
    others = [e for e in entries if e.text not in words]
    return own + pick_stretch(
        others,
        STRETCH_CHOICES - len(own),
        rng,
        practiced,
        days,
        today=today,
        leeches=leeches,
    )
