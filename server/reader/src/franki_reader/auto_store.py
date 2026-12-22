"""What automatic preparing keeps (auto_prepare.py): which followed shows, channels and playlists
prepare their new episodes and videos, which of those have been decided on, and what it spent this
month. The tables are in store.py's schema (`auto_sources`, `auto_considered`,
`auto_retries`, `auto_spent`)."""

import sqlite3
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Literal

from franki_reader.languages import Code

# A followed show (by its feed), channel or playlist.
SourceKind = Literal["podcast", "channel", "playlist"]

# How an episode or a video was decided on: there before it was turned on, prepared, left for the
# month's limit, or left with a reason (no subtitles in the language, too long).
BEFORE = "before"
PREPARED = "prepared"
LIMIT = "limit"

# How long after each failed try an episode a passing failure stopped is tried again. After the last
# one it's left with its reason, about two and a half days after the first.
RETRY_AFTER = tuple(timedelta(hours=h) for h in (1, 3, 8, 20, 30))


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
        conn.execute("DELETE FROM auto_retries WHERE kind = ? AND source = ?", (kind, source))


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
        conn.execute(
            "DELETE FROM auto_retries WHERE kind = ? AND source = ? AND item = ?",
            (kind, source, item),
        )


def later(
    conn: sqlite3.Connection, kind: SourceKind, source: str, item: str, reason: str, now: datetime
) -> None:
    """A passing failure stopped this one: it's tried again after a while (`RETRY_AFTER`), and left
    with `reason` once that has been done enough times."""
    row = conn.execute(
        "SELECT tries FROM auto_retries WHERE kind = ? AND source = ? AND item = ?",
        (kind, source, item),
    ).fetchone()
    tries = (row[0] if row else 0) + 1
    if tries > len(RETRY_AFTER):
        consider(conn, kind, source, item, reason, now)
        return
    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO auto_retries (kind, source, item, tries, at, reason)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (kind, source, item, tries, now.isoformat(), reason[:300]),
        )


def waiting(conn: sqlite3.Connection, kind: SourceKind, source: str, now: datetime) -> set[str]:
    """Those of it that a passing failure stopped and whose next try isn't due yet."""
    rows = conn.execute(
        "SELECT item, tries, at FROM auto_retries WHERE kind = ? AND source = ?", (kind, source)
    )
    return {
        item
        for item, tries, at in rows
        if now < datetime.fromisoformat(at) + RETRY_AFTER[min(tries, len(RETRY_AFTER)) - 1]
    }


# How a passing failure was worded when it was still taken for a decision, before 22 December 2026.
_WAS_TEMPORARY = (
    "Azure is busy transcribing.%",
    "Couldn't reach Azure to transcribe the episode.%",
    "Azure refused the key.%",
    "Azure couldn't transcribe the episode (429%",
    "Azure couldn't transcribe the episode (5__%",
    "Couldn't reach the podcast's site.%",
    "The podcast's site answered 408.%",
    "The podcast's site answered 429.%",
    "The podcast's site answered 5__.%",
)


def forget_temporary(conn: sqlite3.Connection) -> None:
    """Once, when `auto_retries` is added: the episodes left for good by a passing failure before
    then are new again, so the next pass has another go at them, within the limit."""
    with conn:
        for wording in _WAS_TEMPORARY:
            conn.execute(
                "DELETE FROM auto_considered WHERE kind = 'podcast' AND outcome LIKE ?", (wording,)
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


@dataclass(frozen=True)
class PreparedText:
    id: int
    title: str
    source: str  # the show's or the channel's name
    kind: Literal["episode", "video"]
    at: datetime  # when it was prepared


def recent_prepared(
    conn: sqlite3.Connection, since: datetime, limit: int = 30
) -> list[PreparedText]:
    """The texts automatic preparing made since `since` that are finished (not still being made),
    newest first, with the show or channel each came from. The phone says which it has looked at."""
    rows = conn.execute(
        "SELECT a.text_id, MAX(a.at), t.title, p.show, v.channel"
        " FROM auto_spent a JOIN texts t ON t.id = a.text_id"
        " LEFT JOIN podcast_texts p ON p.text_id = a.text_id"
        " LEFT JOIN video_texts v ON v.text_id = a.text_id"
        " WHERE a.text_id IS NOT NULL AND a.at >= ? AND t.status = 'ready'"
        " GROUP BY a.text_id ORDER BY MAX(a.at) DESC LIMIT ?",
        (since.isoformat(), limit),
    ).fetchall()
    return [
        PreparedText(
            i,
            title,
            show or channel or "",
            "episode" if show is not None else "video",
            datetime.fromisoformat(at),
        )
        for i, at, title, show, channel in rows
    ]
