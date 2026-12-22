"""Which languages get a Read & Listen task today, for the other app (dundundun) to show.

Franki decides this, not dundundun: which language to read next is a question about what the owner
has been reading, and Franki holds that. `/api/status` lists the answer (`read_and_listen_today`).

Each language is Every day (`daily`), Rotate or Off (Settings, Daily reading tasks). Every day
languages are listed on each study day. Rotating languages take turns, `rotate_count` of them a
day, the one read least recently first: a language never read goes before any that was, and of
those the one with most texts waiting, so a language that has just been started isn't passed over
for its name. A text doesn't have to be waiting: the task opens Read & Listen, where one is
written when asked for. A rotating language is only in the turns once it has been read before or
has a text waiting, so a language nobody has started isn't picked first just for never having been
read. A rotating language read to the end today counts as
one of today's turns, whether or not it was the one picked, and once the turns are filled by what was
read, a pick still unread is dropped: a day has `rotate_count` rotation tasks, not one more.

A language being maintained (Settings, Languages; status.py `maintained_languages`) is Off whatever its
mode says: Today's plan brings it an easy text every two weeks instead. Its own mode is kept, so it
comes back as it was once the language is being learned again.

The picks are kept for the study day (`store.load_read_plan`), so the list stays the same as texts
are read and written, and changing the count mid-day never takes a language away."""

import sqlite3
from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from franki_reader import store
from franki_reader.languages import LANGUAGES

Mode = Literal["daily", "rotate", "off"]
MODES: tuple[Mode, ...] = ("daily", "rotate", "off")
DEFAULT_MODE: Mode = "rotate"
ROTATE_COUNT_RANGE = (1, 10)


def default_mode(language: str) -> Mode:
    """A language's daily task mode until the learner chooses one."""
    known = next((info for code, info in LANGUAGES.items() if code == language), None)
    return DEFAULT_MODE if known is None or known.rotates_by_default else "off"


@dataclass(frozen=True)
class Reading:
    """One language as the plan sees it."""

    language: str
    name: str
    waiting: int  # texts waiting on the shelf
    last_read: datetime | None  # when a text in it was last read to the end (naive UTC)


@dataclass(frozen=True)
class Entry:
    language: str
    name: str
    mode: Mode
    waiting: int
    done: bool  # a text in it was read to the end since the study day began


def _turn_order(r: Reading) -> tuple[bool, datetime, int, str]:
    """Least recently read first; never read before any, then the most texts waiting, then name."""
    return (r.last_read is not None, r.last_read or datetime.min, -r.waiting, r.name)


def plan(
    readings: list[Reading],
    modes: dict[str, Mode],
    rotate_count: int,
    day_start: datetime,
    picked: list[str],
) -> list[Entry]:
    """Today's list: the Every day languages, then the rotating ones. `day_start` is naive UTC, as
    the readings' times are. `picked` is the rotating languages chosen earlier today."""

    def mode_of(r: Reading) -> Mode:
        return modes.get(r.language, default_mode(r.language))

    def done(r: Reading) -> bool:
        return r.last_read is not None and r.last_read >= day_start

    daily = [r for r in readings if mode_of(r) == "daily"]
    rotating = [r for r in readings if mode_of(r) == "rotate"]
    # Read to the end today, picked or not: that is the day's turn, and it stays listed as done.
    finished = [r for r in rotating if done(r)]
    # Picked earlier and still unread. Once the reading done today fills the count they are dropped, so
    # reading one language on its own doesn't leave a second rotation task behind it.
    pending = [r for r in rotating if r.language in picked and not done(r)]
    room = max(0, rotate_count - len(finished))
    # With nothing read yet the picks stay, even where a lower count would no longer have chosen them.
    kept = pending[:room] if finished else pending
    turns = sorted(
        (
            r
            for r in rotating
            if r not in finished and r not in kept and (r.waiting > 0 or r.last_read is not None)
        ),
        key=_turn_order,
    )
    chosen = [*finished, *kept, *turns[: max(0, room - len(kept))]]
    return [
        Entry(r.language, r.name, mode_of(r), r.waiting, done(r))
        for r in [*daily, *sorted(chosen, key=_turn_order)]
    ]


def today(
    conn: sqlite3.Connection,
    readings: list[Reading],
    settings: store.Settings,
    day_start: datetime,
    maintained: frozenset[str],
) -> list[Entry]:
    """`plan` for the study day starting at naive-UTC `day_start`, keeping its rotating picks. The
    languages in `maintained` get no task."""
    saved_day, picked = store.load_read_plan(conn)
    if saved_day != day_start:
        picked = []
    modes: dict[str, Mode] = {
        code: mode for code, mode in settings.daily_tasks.items() if mode in MODES
    }
    for code in maintained:
        modes[code] = "off"
    entries = plan(
        readings,
        modes,
        settings.daily_rotate_count,
        day_start,
        picked,
    )
    rotating = [e.language for e in entries if e.mode == "rotate"]
    if saved_day != day_start or rotating != picked:
        store.save_read_plan(conn, day_start, rotating)
    return entries
