"""A study week, for the app's weekly review (src/core/week.ts; docs/read-and-listen/architecture.md,
"Weekly review"): time spent reading, listening and speaking in a language over [start, end), and
what went wrong most: the reasons given on Again and Forms practice misses (sent by the phone,
`add_misses`), grammar drills, the journal, and what Situations, Sentences and One-minute talk corrected. Speaking time and the phone's misses are kept for it
alone; the rest is read from what's already kept."""

import sqlite3
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime

from franki_reader import corrections, grammar, journal
from franki_reader.languages import Code
from franki_reader.store import MAX_SESSION_SECONDS


@dataclass(frozen=True)
class WeekTime:
    reading_seconds: int
    listening_seconds: int
    speaking_seconds: int


@dataclass(frozen=True)
class GrammarMisses:
    point: str
    name: str
    misses: int
    asked: int


@dataclass(frozen=True)
class JournalMisses:
    kind: str
    name: str
    # The grammar point the kind is, when it is one.
    point: str | None
    count: int


@dataclass(frozen=True)
class Miss:
    """One thing gone wrong on the phone (the `misses` table)."""

    key: str
    language: Code
    source: str
    reason: str
    at: str


@dataclass(frozen=True)
class MissCount:
    source: str
    reason: str
    count: int


def add_misses(conn: sqlite3.Connection, misses: list[Miss]) -> int:
    """Keeps misses sent by the phone, each key once; how many were new."""
    with conn:
        before = conn.total_changes
        conn.executemany(
            "INSERT OR IGNORE INTO misses (key, language, source, reason, at) VALUES (?, ?, ?, ?, ?)",
            [(m.key, m.language, m.source, m.reason, m.at) for m in misses],
        )
        return conn.total_changes - before


def phone_misses(
    conn: sqlite3.Connection, language: Code, start: datetime, end: datetime
) -> list[MissCount]:
    """The phone's misses in [start, end), counted by source and reason, most first. Their times are
    the phone's, so they're read as times rather than compared as text."""
    counts: Counter[tuple[str, str]] = Counter()
    for source, reason, at_text in conn.execute(
        "SELECT source, reason, at FROM misses WHERE language = ?", (language,)
    ):
        at = _utc(at_text)
        if at is not None and start <= at < end:
            counts[(source, reason)] += 1
    return [
        MissCount(source, reason, n)
        for (source, reason), n in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    ]


def log_speaking(
    conn: sqlite3.Connection, language: Code, kind: str, seconds: int, key: str, now: datetime
) -> None:
    """Keeps time spent speaking; one already kept under `key` is kept once."""
    with conn:
        conn.execute(
            "INSERT OR IGNORE INTO speaking (language, kind, seconds, at, key) VALUES (?, ?, ?, ?, ?)",
            (language, kind, seconds, now.isoformat(), key),
        )


def log_heard(
    conn: sqlite3.Connection, language: Code, kind: str, seconds: int, key: str, now: datetime
) -> None:
    """Keeps time a video or an episode played; one already kept under `key` is kept once."""
    with conn:
        conn.execute(
            "INSERT OR IGNORE INTO heard_media (language, kind, seconds, at, key) VALUES (?, ?, ?, ?, ?)",
            (language, kind, seconds, now.isoformat(), key),
        )


def week_time(conn: sqlite3.Connection, language: Code, start: datetime, end: datetime) -> WeekTime:
    """Seconds spent in [start, end), as /api/input-time counts reading and listening (a text heard
    without reading it, an audio lesson heard to the end, a text heard again, a video or an episode
    played), and speaking."""
    window = (start.isoformat(), end.isoformat(), language)
    reading = listening = 0
    for listen_only, seconds in conn.execute(
        """SELECT r.listen_only, COALESCE(SUM(MIN(r.seconds, ?)), 0) FROM readings r JOIN texts x ON x.id = r.text_id
           WHERE r.logged_at >= ? AND r.logged_at < ? AND x.language = ? GROUP BY r.listen_only""",
        (MAX_SESSION_SECONDS, *window),
    ):
        if listen_only:
            listening += int(seconds)
        else:
            reading += int(seconds)
    (lessons,) = conn.execute(
        """SELECT COALESCE(SUM(duration_ms), 0) FROM lessons
           WHERE heard_at IS NOT NULL AND heard_at >= ? AND heard_at < ? AND language = ?""",
        window,
    ).fetchone()
    (again,) = conn.execute(
        """SELECT COALESCE(SUM(MIN(l.seconds, ?)), 0) FROM listens l JOIN texts x ON x.id = l.text_id
           WHERE l.seconds IS NOT NULL AND l.listened_at >= ? AND l.listened_at < ? AND x.language = ?""",
        (MAX_SESSION_SECONDS, *window),
    ).fetchone()
    (media,) = conn.execute(
        "SELECT COALESCE(SUM(seconds), 0) FROM heard_media WHERE at >= ? AND at < ? AND language = ?",
        window,
    ).fetchone()
    (speaking,) = conn.execute(
        "SELECT COALESCE(SUM(seconds), 0) FROM speaking WHERE at >= ? AND at < ? AND language = ?",
        window,
    ).fetchone()
    heard = listening + int(lessons) // 1000 + int(again) + int(media)
    return WeekTime(reading, heard, int(speaking))


def _utc(text: str) -> datetime | None:
    """A time the phone sent (ISO, with its offset) or one kept here (naive UTC), as naive UTC."""
    try:
        at = datetime.fromisoformat(text)
    except ValueError:
        return None
    return at.astimezone(UTC).replace(tzinfo=None) if at.tzinfo else at


def grammar_misses(
    conn: sqlite3.Connection, language: Code, start: datetime, end: datetime
) -> list[GrammarMisses]:
    """Each grammar point practiced in [start, end) with a question missed, most missed first. The
    answers' times are the phone's, so they're read as times rather than compared as text."""
    asked: Counter[str] = Counter()
    missed: Counter[str] = Counter()
    for point_id, correct, answered_at in conn.execute(
        "SELECT point_id, correct, answered_at FROM grammar_answers WHERE point_id LIKE ?",
        (f"{language}.%",),
    ):
        at = _utc(answered_at)
        if at is None or not start <= at < end:
            continue
        asked[point_id] += 1
        if not correct:
            missed[point_id] += 1
    out = []
    for point_id, misses in missed.items():
        point = grammar.POINTS.get(point_id)
        if point is not None:
            out.append(GrammarMisses(point_id, point.name, misses, asked[point_id]))
    return sorted(out, key=lambda g: (-g.misses, g.name))


def journal_misses(
    conn: sqlite3.Connection, language: Code, start: datetime, end: datetime
) -> list[JournalMisses]:
    """The journal's corrections in [start, end), counted by kind (a case ending by its case), most first."""
    rows = conn.execute(
        """SELECT grp, kind, COUNT(*) FROM journal_mistakes WHERE language = ? AND at >= ? AND at < ?
           GROUP BY grp, kind""",
        (language, start.isoformat(), end.isoformat()),
    )
    return _by_kind(rows)


def correction_misses(
    conn: sqlite3.Connection, language: Code, start: datetime, end: datetime
) -> dict[str, list[JournalMisses]]:
    """What Situations, Sentences and One-minute talk corrected in [start, end) (corrections.py), by
    where it was made, each counted as the journal's are."""
    window = (language, start.isoformat(), end.isoformat())
    return {
        source: _by_kind(
            conn.execute(
                """SELECT grp, kind, COUNT(*) FROM corrections
                   WHERE source = ? AND language = ? AND at >= ? AND at < ? GROUP BY grp, kind""",
                (source, *window),
            )
        )
        for source in corrections.SOURCES
    }


def _by_kind(rows: Iterable[tuple[str, str, int]]) -> list[JournalMisses]:
    out = []
    for grp, kind, count in rows:
        case = grp[5:] if grp.startswith("case:") else None
        point = kind if kind not in journal.GENERAL and kind in grammar.POINTS else None
        out.append(JournalMisses(grp, journal.kind_name(kind, case), point, int(count)))
    return sorted(out, key=lambda j: (-j.count, j.name))
