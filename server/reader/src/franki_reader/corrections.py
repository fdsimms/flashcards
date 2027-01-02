"""Corrections kept from Situations, Sentences, One-minute talk and Replying cards (docs/read-and-listen/architecture.md, "Mistakes that
come back"): each line of the learner's that needed a fix, with what kind of mistake it was, kept as the
answer that found it is given. A few are brought back in each conversation until they've been said right
on `TIMES_RIGHT` days (situations.py), the Mistakes page lists them beside the journal's
(journal_store.tallies), and the weekly review counts them (week_store.correction_misses). One on a
grammar point whose card hasn't started makes that point the app's next lesson (`to_teach`).

They are named with the journal's kinds (journal.py), so one mistake is one mistake wherever it was
made. Nothing here grades a card or writes a note: a correction is something to say again in a
conversation, never a rating.

The table is `corrections` in store.py's schema. Rows aren't deleted: `done_at` marks one that's fixed,
or made again (the newer one is brought back instead, `replaced_by`), which only stops it coming back.
`dismissed_at` marks one the learner says was never a mistake (`dismiss`): a phone that heard a word
wrong, mostly. That one counts nowhere."""

import json
import sqlite3
from collections.abc import Callable, Collection, Iterable, Mapping, Sequence
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from typing import Any, Literal

from franki_reader import grammar, journal
from franki_reader.languages import Code
from franki_reader.mishearing import only_stumbled

# "replies" are Replying cards' (unit_cards.py).
Source = Literal["situations", "sentences", "talk", "replies"]
SOURCES: tuple[Source, ...] = ("situations", "sentences", "talk", "replies")
Outcome = Literal["right", "missed", "unused"]
OUTCOMES: tuple[Outcome, ...] = ("right", "missed", "unused")

# How long one rests each time it's been said right, before it has to be said right again from memory; after
# the last of those times it's fixed (the owner's choice, 1 January 2027, over once being enough: the
# first time, the correct line was on screen just before).
RESTS = (timedelta(days=3), timedelta(days=10))
TIMES_RIGHT = len(RESTS) + 1
# How long one never said right since is brought back for. What was wrong once is no guide forever, but
# only a couple come back at a time, so at 60 days some never had their turn.
BACK_DAYS = 180
# How far back a mistake counts toward its kind's being a repeated one, and toward the next lesson.
COUNT_DAYS = journal.MISTAKE_DAYS
# How many conversations in a row one goes first in when it never comes up, before others get their turn.
MAX_FIRST = 3
# The most one conversation is asked to give a chance to use.
MAX_EARLIER = 4
# The same line corrected again this soon is the same answer asked for twice (the reply was lost).
SAME_ANSWER = timedelta(minutes=10)

# What a line's mistake is, asked for beside its correction. All are empty with nothing to name.
KIND_PROPERTIES: dict[str, Any] = {
    "kind": {"type": "string"},
    "case": {"type": "string"},
    "governor": {"type": "string"},
}


def kind_ask(language: Code, what: str) -> str:
    """The sentence of a prompt that asks for the kind of `what`'s main mistake."""
    listed = "\n".join(f"- {k}: {v}" for k, v in journal.kinds(language).items())
    return (
        f" Also give, for {what}, `kind`: the kind of its most important mistake, one id from the "
        "list below (a grammar point's id when the mistake is about that point, otherwise the "
        "closest general kind); empty when it is right, when the only change was an English word "
        "in [brackets] put in the language, or when it couldn't be understood. `case`: for a noun, "
        "adjective or pronoun in the wrong case, the case it should be in, one of "
        f"{', '.join(journal.CASES)}; otherwise empty. `governor`: for a case mistake, the "
        "preposition or verb in the line that decides the case, as written; otherwise empty."
        f"\n\nKinds of mistake:\n{listed}"
    )


def mistake_of(raw: object, written: str, language: Code) -> dict[str, Any] | None:
    """What kind of mistake Claude said a line has, as the app gets it; None when it named none."""
    if not isinstance(raw, dict) or not isinstance(raw.get("kind"), str) or not raw["kind"].strip():
        return None
    return journal.named_kind(raw, written, language)


@dataclass(frozen=True)
class Correction:
    id: int
    source: Source
    # What it's counted under (journal.group_of).
    group: str
    kind: str
    written: str
    corrected: str
    note: str
    at: datetime
    # On how many days it's been said right since.
    right: int = 0
    # Until when it rests, having been said right; None when it can come back at once.
    due_at: datetime | None = None
    # How many conversations in a row it has been owed the first place in: it never came up, or was made again.
    first: int = 0
    # Whether it's over: fixed, or made again since.
    done: bool = False
    # What the corrected line says, shown while they try to say it; empty until it's known (worth.py).
    english: str = ""
    # How many of its kind were made lately, itself included (`to_bring_back`).
    times: int = 1

    @property
    def case(self) -> str | None:
        """The case its ending should have had, for a mistake in one."""
        return self.group.removeprefix("case:") if self.group.startswith("case:") else None

    @property
    def name(self) -> str:
        return journal.kind_name(self.kind, self.case)


@dataclass(frozen=True)
class NewCorrection:
    written: str
    corrected: str
    # What `corrected` says; empty where the check didn't say, and then Claude is asked (worth.py).
    english: str
    note: str
    # `mistake_of`'s answer.
    mistake: dict[str, Any]

    @property
    def group(self) -> str:
        return journal.group_of(self.mistake["kind"], self.mistake["case"])


_COLUMNS = (
    "id, source, grp, kind, written, corrected, note, at, times_right, due_at, put_first, done_at,"
    " english"
)


def _row(row: tuple[Any, ...]) -> Correction:
    i, source, group, kind, written, corrected, note, at, right, due, first, done, english = row
    return Correction(
        i,
        source,
        group,
        kind,
        written,
        corrected,
        note,
        datetime.fromisoformat(at),
        right,
        datetime.fromisoformat(due) if due else None,
        first,
        done is not None,
        english,
    )


def is_one_thing(group: str) -> bool:
    """Whether every mistake in `group` is the same one (a grammar point, a case's ending), so making it
    again or fixing it says something about the others. Two of "Word order" can have nothing in common."""
    return group.startswith("case:") or group in grammar.POINTS


@dataclass(frozen=True)
class Kept:
    """A correction in the table, as the answer that found it is told."""

    id: int
    group: str
    # The same answer again, which the learner has already said was no mistake.
    dismissed: bool = False


def keep(
    conn: sqlite3.Connection,
    language: Code,
    source: Source,
    found: Iterable[NewCorrection],
    now: datetime,
) -> list[Kept | None]:
    """Keeps each correction that changed something, and returns each one in the same order: None
    for one that changed nothing, or only took out a word said twice. One already kept in the last few
    minutes isn't kept twice, since it's the same answer."""
    out: list[Kept | None] = []
    with conn:
        for c in found:
            written, corrected = journal.flat(c.written), journal.flat(c.corrected)
            if (
                not written
                or not corrected
                or written == corrected
                or only_stumbled(language, written, corrected)
            ):
                out.append(None)
                continue
            same = conn.execute(
                "SELECT id, grp, dismissed_at FROM corrections WHERE language = ? AND source = ?"
                " AND written = ? AND corrected = ? AND at >= ? ORDER BY id DESC",
                (language, source, written, corrected, (now - SAME_ANSWER).isoformat()),
            ).fetchone()
            if same:
                out.append(Kept(same[0], same[1], same[2] is not None))
                continue
            made = conn.execute(
                "INSERT INTO corrections"
                " (language, source, grp, kind, written, corrected, english, note, at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    language,
                    source,
                    c.group,
                    c.mistake["kind"],
                    written,
                    corrected,
                    journal.flat(c.english),
                    c.note,
                    now.isoformat(),
                ),
            )
            new = int(made.lastrowid or 0)
            out.append(Kept(new, c.group))
            if is_one_thing(c.group):
                # Made again after it had been said right: it starts over, as the newer one.
                _made_again(
                    conn,
                    new,
                    [
                        row[0]
                        for row in conn.execute(
                            "SELECT id FROM corrections WHERE language = ? AND grp = ? AND id != ?"
                            " AND done_at IS NULL AND dismissed_at IS NULL AND times_right > 0",
                            (language, c.group, new),
                        )
                    ],
                    now,
                )
    return out


def _made_again(conn: sqlite3.Connection, new: int, before: Iterable[int], now: datetime) -> None:
    """The ones before it stop coming back, and the newer one does in their place."""
    conn.executemany(
        "UPDATE corrections SET done_at = ?, replaced_by = ? WHERE id = ? AND done_at IS NULL",
        [(now.isoformat(), new, i) for i in before],
    )


def by_ids(conn: sqlite3.Connection, language: Code, ids: Sequence[int]) -> tuple[Correction, ...]:
    """The language's corrections with these ids, in this order, each once; an id that isn't one, or is of
    one that was no mistake, is left out."""
    asked = list(dict.fromkeys(ids))[:MAX_EARLIER]
    marks = ", ".join("?" * len(asked))
    found = {
        row[0]: _row(row)
        for row in conn.execute(
            f"SELECT {_COLUMNS} FROM corrections WHERE language = ? AND dismissed_at IS NULL"
            f" AND id IN ({marks})",
            (language, *asked),
        )
    }
    return tuple(found[i] for i in asked if i in found)


# The most one call is asked about: a conversation's, and after the first time a few more.
MAX_SORTED = 60


@dataclass(frozen=True)
class Sorted:
    """What Claude said of one (worth.py): whether it's worth practicing, and what the corrected line says."""

    worth: bool
    english: str


def unsorted(conn: sqlite3.Connection, language: Code) -> list[Correction]:
    """The newest ones that could come back and that nobody has asked about yet, or that nobody knows the
    English of (worth.py). What was only a word said twice is settled here."""
    rows = [
        _row(row)
        for row in conn.execute(
            f"SELECT {_COLUMNS} FROM corrections WHERE language = ?"
            " AND (worth IS NULL OR (worth = 1 AND english = ''))"
            " AND done_at IS NULL AND dismissed_at IS NULL ORDER BY id DESC",
            (language,),
        )
    ]
    stumbled = [c.id for c in rows if only_stumbled(language, c.written, c.corrected)]
    save_sorted(conn, dict.fromkeys(stumbled, Sorted(False, "")))
    return [c for c in rows if c.id not in stumbled][:MAX_SORTED]


def save_sorted(conn: sqlite3.Connection, found: Mapping[int, Sorted]) -> None:
    """Keeps what was said of each, but for what's already known of it: one made twice is worth practicing
    whatever its line alone would say (`_settle`)."""
    with conn:
        conn.executemany(
            "UPDATE corrections SET worth = COALESCE(worth, ?),"
            " english = CASE WHEN english = '' THEN ? ELSE english END WHERE id = ?",
            [(int(s.worth), journal.flat(s.english), i) for i, s in found.items()],
        )


def to_bring_back(
    conn: sqlite3.Connection,
    language: Code,
    now: datetime,
    limit: int = 10,
    sorted_only: bool = False,
) -> list[Correction]:
    """What the next conversation can bring back, in the order to take them: the ones not said right
    yet, then the ones said right that have rested.

    Of the first, those that were owed a place come first (one that never came up last time, or was
    made again), then the kinds made more than once, the most first. Then the newest, so what was just
    got wrong isn't left waiting, and the rest from the oldest. Two that come together are of two kinds
    where there are two.

    One not worth practicing never comes back (worth.py), and with `sorted_only` neither does one that
    hasn't been asked about yet, or whose English isn't known, which is what's shown of it during the
    conversation."""
    worth = "worth = 1 AND english != ''" if sorted_only else "worth IS NOT 0"
    rows = [
        _row(row)
        for row in conn.execute(
            f"SELECT {_COLUMNS} FROM corrections WHERE language = ? AND done_at IS NULL"
            f" AND dismissed_at IS NULL AND {worth} AND (times_right > 0 OR at >= ?)"
            " ORDER BY at DESC, id DESC",
            (language, (now - timedelta(days=BACK_DAYS)).isoformat()),
        )
    ]
    counts: dict[str, int] = dict(
        conn.execute(
            "SELECT grp, COUNT(*) FROM corrections WHERE language = ? AND dismissed_at IS NULL"
            f" AND {worth} AND at >= ? GROUP BY grp",
            (language, (now - timedelta(days=COUNT_DAYS)).isoformat()),
        ).fetchall()
    )
    rows = [
        replace(c, times=max(1, counts.get(c.group, 0)) if c.kind != "other" else 1) for c in rows
    ]
    # Said right once, so it has to be said from memory: no other line that gives it away meanwhile.
    resting = {c.group for c in rows if c.right and is_one_thing(c.group)}
    new = [c for c in rows if not c.right and c.group not in resting]
    owed = [c for c in new if 0 < c.first < MAX_FIRST]
    others = [c for c in new if not c.first]
    repeated = sorted((c for c in others if c.times > 1), key=lambda c: -c.times)
    once = [c for c in others if c.times == 1]
    tried = [c for c in new if c.first >= MAX_FIRST]
    seen = {c.group for c in owed}
    firsts: list[Correction] = []
    more: list[Correction] = []
    for c in [*repeated, *once[:1], *reversed(once[1:]), *tried]:
        (more if c.group in seen else firsts).append(c)
        seen.add(c.group)
    rested = sorted(
        (c for c in rows if c.right and (c.due_at is None or c.due_at <= now)),
        key=lambda c: (c.due_at or c.at, c.id),
    )
    return [*[*owed, *firsts, *more][:limit], *rested[:limit]]


@dataclass(frozen=True)
class ToTeach:
    """The newest mistake on one grammar point or case ending in a language."""

    language: Code
    # A grammar point's id, or "case" with `case` naming the ending.
    kind: str
    case: str
    written: str
    corrected: str
    at: datetime


def to_teach(conn: sqlite3.Connection, now: datetime) -> list[ToTeach]:
    """What the app's next grammar lesson could be, in every language: the newest mistake on each grammar
    point and each case ending in the last `COUNT_DAYS`, the newest first. The journal's count too, as on
    the Mistakes page. One said right since is left out, and so is a general kind ("Word order"), which
    no lesson teaches."""
    since = (now - timedelta(days=COUNT_DAYS)).isoformat()
    rows = conn.execute(
        """SELECT language, grp, kind, written, corrected, at, id AS n
             FROM corrections
             WHERE done_at IS NULL AND dismissed_at IS NULL AND worth IS NOT 0
               AND times_right = 0 AND at >= ?
           UNION ALL
           SELECT language, grp, kind, written, corrected, at, rowid AS n
             FROM journal_mistakes WHERE at >= ?
           ORDER BY at DESC, n DESC""",
        (since, since),
    )
    found: dict[tuple[str, str], ToTeach] = {}
    for language, group, kind, written, corrected, at, _ in rows:
        case = group.removeprefix("case:") if group.startswith("case:") else ""
        if (case or kind in grammar.POINTS) and (language, group) not in found:
            made = datetime.fromisoformat(at)
            found[language, group] = ToTeach(language, kind, case, written, corrected, made)
    return list(found.values())


@dataclass(frozen=True)
class Went:
    """How one brought back went in a conversation, and when it comes back."""

    id: int
    outcome: Outcome
    # On how many days it's been said right now, of `TIMES_RIGHT`.
    right: int
    # In how many days it comes back: 0 for the next conversation, None when it's fixed, or when it
    # comes back after others have had their turn.
    days: int | None
    # The correction of the line that shows it missed again.
    by: int | None = None
    # Said right after looking at how it's said, which isn't counted as a day.
    looked_up: bool = False


@dataclass(frozen=True)
class Judged:
    """What Claude said of one brought back: how it went, and the line of the learner's that shows it."""

    outcome: Outcome
    line: int | None = None


# When the study day holding a time began (study_day.py).
DayStart = Callable[[datetime], datetime]


def settle(
    conn: sqlite3.Connection,
    earlier: Sequence[Correction],
    judged: Mapping[int, Judged],
    kept: Mapping[int, Kept],
    now: datetime,
    day_start: DayStart,
    *,
    looked_up: Collection[int],
    checked_off: Collection[int],
    partway: bool,
) -> list[Went]:
    """After a conversation: what each one brought back is now. `kept` is what was corrected in it, by the
    line's place. `looked_up` are the ones the learner opened during it to see how they're said, and
    `checked_off` the ones the screen said they had said right, a turn at a time.

    One said right rests, and is fixed once that's happened on `TIMES_RIGHT` days. One missed again gives
    its place to the line that shows it, which starts over. Without such a line it isn't counted as missed,
    since there'd be nothing for the learner to look at, or to say was no mistake. Asking for the same
    feedback twice changes nothing: one that rests isn't counted right again. One said right after looking
    it up isn't counted either, and comes back next time. One checked off did come up, whatever the
    feedback says. `partway`: the conversation goes on after this, so one that hasn't come up still can,
    and isn't counted as having been passed over."""
    with conn:
        out: list[Went] = []
        for c in earlier:
            said = judged.get(c.id, Judged("unused"))
            if said.outcome == "unused" and c.id in checked_off:
                said = Judged("right")
            if said.outcome == "unused" and partway:
                out.append(Went(c.id, "unused", c.right, 0))
                continue
            out.append(_settle(conn, c, said, kept, now, day_start, c.id in looked_up))
        return out


def _settle(
    conn: sqlite3.Connection,
    c: Correction,
    said: Judged,
    kept: Mapping[int, Kept],
    now: datetime,
    day_start: DayStart,
    looked_up: bool,
) -> Went:
    line = kept.get(said.line) if said.line is not None else None
    same = next((k for k in kept.values() if k.group == c.group and not k.dismissed), None)
    if said.outcome == "missed" and line is not None and line.dismissed:
        return _said_right(conn, c, now, day_start)
    if said.outcome == "missed":
        again = line or same
    elif said.outcome == "right" and is_one_thing(c.group):
        again = same  # right in one line and wrong in another
    else:
        again = None
    if again is not None:
        # Kept once when it's the very same line minutes later, and then it stands for itself.
        _made_again(conn, again.id, [c.id] if again.id != c.id else [], now)
        # One made twice is worth practicing, whatever its line alone would say (worth.py).
        conn.execute("UPDATE corrections SET put_first = 1, worth = 1 WHERE id = ?", (again.id,))
        return Went(c.id, "missed", 0, 0, again.id)
    if said.outcome == "right" and looked_up:
        if not c.right:
            conn.execute("UPDATE corrections SET put_first = 1 WHERE id = ?", (c.id,))
        return Went(c.id, "right", c.right, 0, looked_up=True)
    if said.outcome == "right":
        return _said_right(conn, c, now, day_start)
    if c.right:
        return Went(c.id, "unused", c.right, 0)
    first = c.first + 1
    conn.execute("UPDATE corrections SET put_first = ? WHERE id = ?", (first, c.id))
    return Went(c.id, "unused", 0, 0 if first < MAX_FIRST else None)


def _said_right(conn: sqlite3.Connection, c: Correction, at: datetime, day_start: DayStart) -> Went:
    right, due = c.right, c.due_at
    if not c.done and right < TIMES_RIGHT and (due is None or due <= at):
        right += 1
        fixed = right == TIMES_RIGHT
        due = None if fixed else day_start(at) + RESTS[right - 1]
        conn.execute(
            "UPDATE corrections SET times_right = ?, due_at = ?, put_first = 0, done_at = ? WHERE id = ?",
            (right, due.isoformat() if due else None, at.isoformat() if fixed else None, c.id),
        )
        if fixed and is_one_thing(c.group):
            # The same mistake in other lines is fixed with it.
            conn.execute(
                "UPDATE corrections SET done_at = ? WHERE grp = ? AND done_at IS NULL"
                " AND language = (SELECT language FROM corrections WHERE id = ?)",
                (at.isoformat(), c.group, c.id),
            )
    return _as_right(replace(c, right=right, due_at=due), at, day_start)


def _as_right(c: Correction, at: datetime, day_start: DayStart) -> Went:
    return Went(c.id, "right", c.right, (c.due_at - day_start(at)).days if c.due_at else None)


# ==== Not a mistake ====

_STATE = "times_right, due_at, put_first, done_at"


def dismiss(
    conn: sqlite3.Connection, correction_id: int, now: datetime, day_start: DayStart
) -> list[Went] | None:
    """Takes back a correction the learner says was no mistake: it isn't counted or brought back. One
    it had started over was said right after all, and comes back as such: what those are now. None
    when there's no such correction."""
    row = conn.execute(
        "SELECT grp, at, dismissed_at, replaced_by, language FROM corrections WHERE id = ?",
        (correction_id,),
    ).fetchone()
    if row is None:
        return None
    group, at, dismissed, replaced_by, language = row
    made = datetime.fromisoformat(at)
    # Made again since in a newer line, that one stands for the ones before it too.
    before = [] if replaced_by else _replaced(conn, correction_id)
    if dismissed is not None:
        # Already said, and its answer was lost: what it gave back is as it was left then.
        return [_as_right(c, made, day_start) for c in before]

    def states() -> dict[int, list[Any]]:
        """The corrections this can change: the ones it gives back, and the ones those are fixed with."""
        rows = conn.execute(
            f"SELECT id, {_STATE} FROM corrections WHERE language = ? AND grp = ? AND id != ?"
            " UNION "
            f"SELECT id, {_STATE} FROM corrections WHERE replaced_by = ?",
            (language, group, correction_id, correction_id),
        )
        return {i: state for i, *state in rows}

    with conn:
        was = states()
        conn.executemany(
            "UPDATE corrections SET done_at = NULL WHERE id = ?", [(c.id,) for c in before]
        )
        back = [_said_right(conn, replace(c, done=False), made, day_start) for c in before]
        changed = [[i, was[i], state] for i, state in states().items() if state != was[i]]
        conn.execute(
            "UPDATE corrections SET dismissed_at = ?, undo = ? WHERE id = ?",
            (now.isoformat(), json.dumps(changed), correction_id),
        )
    return back


def undismiss(conn: sqlite3.Connection, correction_id: int) -> list[Went] | None:
    """Undoes `dismiss`: the correction counts again, and what it had started over starts over again,
    unless more has happened to that one since."""
    row = conn.execute(
        "SELECT undo, dismissed_at FROM corrections WHERE id = ?", (correction_id,)
    ).fetchone()
    if row is None:
        return None
    with conn:
        for i, was, left in json.loads(row[0] or "[]"):
            conn.execute(
                "UPDATE corrections SET times_right = ?, due_at = ?, put_first = ?, done_at = ?"
                " WHERE id = ? AND times_right IS ? AND due_at IS ? AND put_first IS ? AND done_at IS ?",
                (*was, i, *left),
            )
        conn.execute(
            "UPDATE corrections SET dismissed_at = NULL, undo = NULL WHERE id = ?",
            (correction_id,),
        )
    before = _replaced(conn, correction_id)
    return [
        Went(c.id, "missed", 0, 0, correction_id)
        for c in before
        if c.done and c.right < TIMES_RIGHT
    ]


def _replaced(conn: sqlite3.Connection, correction_id: int) -> list[Correction]:
    """The ones this correction took the place of."""
    return [
        _row(row)
        for row in conn.execute(
            f"SELECT {_COLUMNS} FROM corrections WHERE replaced_by = ? ORDER BY id",
            (correction_id,),
        )
    ]
