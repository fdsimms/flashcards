"""Videos marked watched and episodes marked played from outside the app (`media_marks`, in
store.py's schema), and the videos and episodes on the shelf as the MCP lists them. A mark is never
a reading: nothing here touches `readings`, so it adds nothing to the reading log or the level."""

import sqlite3
from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from franki_reader.languages import Code

MarkKind = Literal["video", "episode"]


def mark(
    conn: sqlite3.Connection, kind: MarkKind, source: str, items: list[str], now: datetime
) -> int:
    """Marks `items`; how many were not marked already."""
    with conn:
        before = conn.total_changes
        conn.executemany(
            "INSERT OR IGNORE INTO media_marks (kind, source, item, marked_at) VALUES (?, ?, ?, ?)",
            [(kind, source, item, now.isoformat()) for item in dict.fromkeys(items)],
        )
        return conn.total_changes - before


def unmark(conn: sqlite3.Connection, kind: MarkKind, source: str, items: list[str]) -> int:
    """Takes the marks off `items`; how many had one."""
    with conn:
        before = conn.total_changes
        conn.executemany(
            "DELETE FROM media_marks WHERE kind = ? AND source = ? AND item = ?",
            [(kind, source, item) for item in dict.fromkeys(items)],
        )
        return conn.total_changes - before


def marked(conn: sqlite3.Connection, kind: MarkKind, source: str, items: list[str]) -> set[str]:
    """Which of `items` are marked."""
    if not items:
        return set()
    marks = ",".join("?" * len(items))
    rows = conn.execute(
        f"SELECT item FROM media_marks WHERE kind = ? AND source = ? AND item IN ({marks})",
        (kind, source, *items),
    )
    return {item for (item,) in rows}


def marks(
    conn: sqlite3.Connection, kind: MarkKind, source: str | None
) -> list[tuple[str, str, str]]:
    """Every mark of a kind (of one show, when `source` is given): its source, item and when it was
    marked, the latest first."""
    where, args = ("", (kind,)) if source is None else (" AND source = ?", (kind, source))
    rows = conn.execute(
        f"SELECT source, item, marked_at FROM media_marks WHERE kind = ?{where}"
        " ORDER BY marked_at DESC, item",
        args,
    )
    return [(a, b, c) for a, b, c in rows]


@dataclass(frozen=True)
class OnShelf:
    """A video or an episode made into a text, with where it stands."""

    kind: MarkKind
    text_id: int
    language: Code
    title: str
    # The channel of a video or the show of an episode.
    from_name: str
    video_id: str | None  # a video's YouTube id
    feed: str | None  # an episode's show, by its feed
    guid: str | None
    status: str  # "pending" (still being made), "ready" (not read yet) or "read"
    added_at: str
    # When it was last watched or played to its end (a finished reading), and how many readings it has.
    finished_at: str | None
    readings: int
    # The day a video was published (YYYY-MM-DD) when the phone sent it, else None; an episode's date
    # is in its feed, not kept here.
    published: str | None = None


_COMMON = (
    "t.id, t.language, t.title, t.status, t.created_at,"
    " (SELECT MAX(r.logged_at) FROM readings r WHERE r.text_id = t.id AND r.finished = 1),"
    " (SELECT COUNT(*) FROM readings r WHERE r.text_id = t.id)"
)


def on_shelf(
    conn: sqlite3.Connection, kind: MarkKind, language: str | None, limit: int
) -> list[OnShelf]:
    """The videos or episodes made into texts that are on the shelf (being made, waiting or read;
    not the ones taken off it unread), newest first."""
    where = "t.status IN ('pending', 'ready', 'read')" + (" AND t.language = ?" if language else "")
    args: tuple[object, ...] = (language, limit) if language else (limit,)
    if kind == "video":
        rows = conn.execute(
            f"SELECT {_COMMON}, COALESCE(NULLIF(v.title, ''), t.title), v.channel, v.video_id, v.published"
            f" FROM video_texts v JOIN texts t ON t.id = v.text_id WHERE {where}"
            " ORDER BY t.id DESC LIMIT ?",
            args,
        )
        return [
            OnShelf(
                kind,
                r[0],
                r[1],
                r[7],
                r[8],
                r[9],
                None,
                None,
                r[3],
                r[4],
                r[5],
                r[6],
                r[10] or None,
            )
            for r in rows
        ]
    rows = conn.execute(
        f"SELECT {_COMMON}, t.title, p.show, p.feed, p.guid"
        f" FROM podcast_texts p JOIN texts t ON t.id = p.text_id WHERE {where}"
        " ORDER BY t.id DESC LIMIT ?",
        args,
    )
    return [
        OnShelf(kind, r[0], r[1], r[7], r[8], None, r[9], r[10], r[3], r[4], r[5], r[6])
        for r in rows
    ]
