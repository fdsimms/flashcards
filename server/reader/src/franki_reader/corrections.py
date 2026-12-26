"""Corrections kept from Situations, Sentences, One-minute talk and Replying cards (docs/read-and-listen/architecture.md, "Mistakes that
come back"): each line of the learner's that needed a fix, with what kind of mistake it was, kept as the
answer that found it is given. A couple are brought back in the next scene until they're said right
(situations.py), the Mistakes page lists them beside the journal's (journal_store.tallies), and the
weekly review counts them (week_store.correction_misses). One on a grammar point whose card hasn't
started makes that point the app's next lesson (`to_teach`).

They are named with the journal's kinds (journal.py), so one mistake is one mistake wherever it was
made. Nothing here grades a card or writes a note: a correction is something to say again in a
conversation, never a rating.

The table is `corrections` in store.py's schema. Rows aren't deleted: `done_at` marks one said right
since, or made again (the newer one is brought back instead), which only stops it coming back."""

import sqlite3
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Literal

from franki_reader import grammar, journal
from franki_reader.languages import Code

# "replies" are Replying cards' (unit_cards.py).
Source = Literal["situations", "sentences", "talk", "replies"]
SOURCES: tuple[Source, ...] = ("situations", "sentences", "talk", "replies")
Outcome = Literal["right", "missed", "unused"]
OUTCOMES: tuple[Outcome, ...] = ("right", "missed", "unused")

# How long one is brought back for: what was wrong once is no guide forever.
BACK_DAYS = journal.MISTAKE_DAYS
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

    @property
    def name(self) -> str:
        return journal.kind_name(
            self.kind, self.group[5:] if self.group.startswith("case:") else None
        )


@dataclass(frozen=True)
class NewCorrection:
    written: str
    corrected: str
    note: str
    # `mistake_of`'s answer.
    mistake: dict[str, Any]

    @property
    def group(self) -> str:
        return journal.group_of(self.mistake["kind"], self.mistake["case"])


_COLUMNS = "id, source, grp, kind, written, corrected, note, at"


def _row(row: tuple[Any, ...]) -> Correction:
    i, source, group, kind, written, corrected, note, at = row
    return Correction(i, source, group, kind, written, corrected, note, datetime.fromisoformat(at))


def keep(
    conn: sqlite3.Connection,
    language: Code,
    source: Source,
    found: Iterable[NewCorrection],
    now: datetime,
) -> list[NewCorrection]:
    """Keeps each correction that changed something, and returns the ones that count: one already kept
    in the last few minutes isn't kept twice, but is still returned, since it's the same answer."""
    out = []
    with conn:
        for c in found:
            written, corrected = journal.flat(c.written), journal.flat(c.corrected)
            if not written or not corrected or written == corrected:
                continue
            out.append(c)
            if conn.execute(
                "SELECT 1 FROM corrections WHERE language = ? AND source = ? AND written = ?"
                " AND corrected = ? AND at >= ?",
                (language, source, written, corrected, (now - SAME_ANSWER).isoformat()),
            ).fetchone():
                continue
            conn.execute(
                "INSERT INTO corrections (language, source, grp, kind, written, corrected, note, at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    language,
                    source,
                    c.group,
                    c.mistake["kind"],
                    written,
                    corrected,
                    c.note,
                    now.isoformat(),
                ),
            )
    return out


def by_ids(conn: sqlite3.Connection, language: Code, ids: Sequence[int]) -> tuple[Correction, ...]:
    """The language's corrections with these ids, in this order, each once; an id that isn't one is left out."""
    asked = list(dict.fromkeys(ids))[:MAX_EARLIER]
    marks = ", ".join("?" * len(asked))
    found = {
        row[0]: _row(row)
        for row in conn.execute(
            f"SELECT {_COLUMNS} FROM corrections WHERE language = ? AND id IN ({marks})",
            (language, *asked),
        )
    }
    return tuple(found[i] for i in asked if i in found)


def to_bring_back(
    conn: sqlite3.Connection, language: Code, now: datetime, limit: int = 10
) -> list[Correction]:
    """The corrections still to say right, for the start of the next scene: the newest of each kind
    first, so two that show together are two different mistakes, then the rest, newest first."""
    rows = [
        _row(row)
        for row in conn.execute(
            f"SELECT {_COLUMNS} FROM corrections WHERE language = ? AND done_at IS NULL AND at >= ?"
            " ORDER BY at DESC, id DESC",
            (language, (now - timedelta(days=BACK_DAYS)).isoformat()),
        )
    ]
    firsts: dict[str, Correction] = {}
    for c in rows:
        firsts.setdefault(c.group, c)
    first = list(firsts.values())
    return [*first, *(c for c in rows if c not in first)][:limit]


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
    point and each case ending in the last `BACK_DAYS`, the newest first. The journal's count too, as on
    the Mistakes page. One said right since is left out, and so is a general kind ("Word order"), which
    no lesson teaches."""
    since = (now - timedelta(days=BACK_DAYS)).isoformat()
    rows = conn.execute(
        """SELECT language, grp, kind, written, corrected, at, id AS n
             FROM corrections WHERE done_at IS NULL AND at >= ?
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


def settle(
    conn: sqlite3.Connection,
    earlier: Sequence[Correction],
    outcomes: dict[int, Outcome],
    kept: Sequence[NewCorrection],
    now: datetime,
) -> None:
    """After a conversation: one said right doesn't come back, and one missed again gives its place to
    the newer correction of the same kind. One that never came up, or was missed with nothing newer
    kept, comes back as it was."""
    again = {c.group for c in kept}
    done = [
        c.id
        for c in earlier
        if outcomes.get(c.id) == "right" or (outcomes.get(c.id) == "missed" and c.group in again)
    ]
    with conn:
        conn.executemany(
            "UPDATE corrections SET done_at = ? WHERE id = ?", [(now.isoformat(), i) for i in done]
        )
