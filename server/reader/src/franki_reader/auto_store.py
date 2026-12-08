"""What automatic preparing keeps (auto_prepare.py): which followed shows, channels and playlists
prepare their new episodes and videos, which of those have been decided on, and what it spent this
month. The tables are in store.py's schema (`auto_sources`, `auto_considered`, `auto_spent`)."""

import sqlite3
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from franki_reader.languages import Code

# A followed show (by its feed), channel or playlist.
SourceKind = Literal["podcast", "channel", "playlist"]

# How an episode or a video was decided on: there before it was turned on, prepared, left for the
# month's limit, or left with a reason (no subtitles in the language, too long).
BEFORE = "before"
PREPARED = "prepared"
LIMIT = "limit"


@dataclass(frozen=True)
class Source:
    kind: SourceKind
    source: str
    language: Code
    since: datetime


def sources(conn: sqlite3.Connection, kind: SourceKind | None = None) -> list[Source]:
    """The shows, channels and playlists set to prepare new ones, in the order they were set."""
    rows = conn.execute(
        "SELECT kind, source, language, since FROM auto_sources"
        + (" WHERE kind = ?" if kind else "")
        + " ORDER BY since, kind, source",
        (kind,) if kind else (),
    )
    return [Source(k, s, lang, datetime.fromisoformat(at)) for k, s, lang, at in rows]


def source(conn: sqlite3.Connection, kind: SourceKind, source: str) -> Source | None:
    return next((s for s in sources(conn, kind) if s.source == source), None)


def turn_on(
    conn: sqlite3.Connection,
    kind: SourceKind,
    source: str,
    language: Code,
    there: Iterable[str],
    now: datetime,
) -> None:
    """Prepares new ones of it from now on, in `language`; the episodes or videos `there` now are
    marked as there before, so only what comes out after is prepared. Turning on one already on only
    changes its language."""
    with conn:
        if conn.execute(
            "SELECT 1 FROM auto_sources WHERE kind = ? AND source = ?", (kind, source)
        ).fetchone():
            conn.execute(
                "UPDATE auto_sources SET language = ? WHERE kind = ? AND source = ?",
                (language, kind, source),
            )
            return
        conn.execute(
            "INSERT INTO auto_sources (kind, source, language, since) VALUES (?, ?, ?, ?)",
            (kind, source, language, now.isoformat()),
        )
        conn.executemany(
            "INSERT OR IGNORE INTO auto_considered (kind, source, item, outcome, at)"
            " VALUES (?, ?, ?, ?, ?)",
            [(kind, source, item, BEFORE, now.isoformat()) for item in there],
        )


def set_language(conn: sqlite3.Connection, kind: SourceKind, source: str, language: Code) -> None:
    """Prepares new ones of it in `language` from now on; nothing for one that isn't turned on."""
    with conn:
        conn.execute(
            "UPDATE auto_sources SET language = ? WHERE kind = ? AND source = ?",
            (language, kind, source),
        )


def turn_off(conn: sqlite3.Connection, kind: SourceKind, source: str) -> None:
    """Stops preparing new ones of it, forgetting what was decided on, so turning it on again starts
    from what's there then. What was prepared stays, and so does what it spent."""
    with conn:
        conn.execute("DELETE FROM auto_sources WHERE kind = ? AND source = ?", (kind, source))
        conn.execute("DELETE FROM auto_considered WHERE kind = ? AND source = ?", (kind, source))


def considered(conn: sqlite3.Connection, kind: SourceKind, source: str) -> dict[str, str]:
    """The episodes or videos of it already decided on, with how."""
    rows = conn.execute(
        "SELECT item, outcome FROM auto_considered WHERE kind = ? AND source = ?", (kind, source)
    )
    return dict(rows.fetchall())


def consider(
    conn: sqlite3.Connection,
    kind: SourceKind,
    source: str,
    item: str,
    outcome: str,
    now: datetime,
) -> None:
    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO auto_considered (kind, source, item, outcome, at)"
            " VALUES (?, ?, ?, ?, ?)",
            (kind, source, item, outcome[:300], now.isoformat()),
        )


def spend(
    conn: sqlite3.Connection,
    now: datetime,
    *,
    text_id: int | None = None,
    estimate_usd: float = 0.0,
    transcribe_usd: float = 0.0,
) -> None:
    """Counts against the month's limit: a text prepared (its estimate until it's made) or an
    episode Azure transcribed."""
    with conn:
        conn.execute(
            "INSERT INTO auto_spent (at, text_id, estimate_usd, transcribe_usd) VALUES (?, ?, ?, ?)",
            (now.isoformat(), text_id, estimate_usd, transcribe_usd),
        )


def spent_since(conn: sqlite3.Connection, start: datetime) -> float:
    """What automatic preparing has spent since `start`: each text's own cost once it's made (the
    estimate while it's still being made, or if it's gone), and each transcript's."""
    (total,) = conn.execute(
        "SELECT COALESCE(SUM(a.transcribe_usd + CASE"
        " WHEN a.text_id IS NULL THEN 0"
        " WHEN t.id IS NULL OR t.status = 'pending' THEN MAX(a.estimate_usd, COALESCE(t.cost_usd, 0))"
        " ELSE t.cost_usd END), 0)"
        " FROM auto_spent a LEFT JOIN texts t ON t.id = a.text_id WHERE a.at >= ?",
        (start.isoformat(),),
    ).fetchone()
    return float(total)
