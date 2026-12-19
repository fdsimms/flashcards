"""The video a text was made from (video.py), kept beside the text, and the channels and playlists
followed. The tables are in store.py's schema (`video_texts`, `video_follows`)."""

import json
import sqlite3
from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from franki_reader.languages import Code


@dataclass(frozen=True)
class VideoText:
    video_id: str
    channel: str
    generated: bool
    # Each line's start and end in milliseconds, line for line with the text's.
    times: tuple[tuple[int, int], ...]
    # What translating it was told (own_text.Context): the video's whole title (the text's is cut
    # short), the start of its description, and which lines the subtitles mark as a new speaker's.
    title: str = ""
    description: str = ""
    turns: tuple[bool, ...] = ()
    # The day it was published, as YYYY-MM-DD; empty when it wasn't sent.
    published: str = ""


def keep(conn: sqlite3.Connection, text_id: int, video: VideoText) -> None:
    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO video_texts"
            " (text_id, video_id, channel, generated, times, title, description, turns, published)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                text_id,
                video.video_id,
                video.channel,
                int(video.generated),
                json.dumps([list(t) for t in video.times]),
                video.title,
                video.description,
                json.dumps(list(video.turns)),
                video.published,
            ),
        )


def of(conn: sqlite3.Connection, text_id: int) -> VideoText | None:
    row = conn.execute(
        "SELECT video_id, channel, generated, times, title, description, turns, published FROM video_texts"
        " WHERE text_id = ?",
        (text_id,),
    ).fetchone()
    if row is None:
        return None
    return VideoText(
        row[0],
        row[1],
        bool(row[2]),
        tuple((a, b) for a, b in json.loads(row[3])),
        row[4],
        row[5],
        tuple(bool(t) for t in json.loads(row[6])),
        row[7],
    )


def added(conn: sqlite3.Connection, ids: list[str], language: str) -> dict[str, tuple[int, bool]]:
    """Which of the videos `ids` are already on the shelf in `language`, by video id: the text's id
    and whether it is still being translated and glossed (pending)."""
    if not ids:
        return {}
    marks = ",".join("?" * len(ids))
    rows = conn.execute(
        "SELECT v.video_id, t.id, t.status FROM video_texts v JOIN texts t ON t.id = v.text_id"
        f" WHERE v.video_id IN ({marks}) AND t.language = ? ORDER BY t.id",
        (*ids, language),
    )
    return {video_id: (text_id, status == "pending") for video_id, text_id, status in rows}


def watched(conn: sqlite3.Connection, text_ids: list[int]) -> set[int]:
    """Which of the texts `text_ids` have been watched to the end (a finished reading)."""
    if not text_ids:
        return set()
    marks = ",".join("?" * len(text_ids))
    rows = conn.execute(
        f"SELECT DISTINCT text_id FROM readings WHERE finished = 1 AND text_id IN ({marks})",
        text_ids,
    )
    return {text_id for (text_id,) in rows}


# The most channels and playlists followed at once: each is listed from YouTube whenever Listen's
# Videos page opens.
MAX_FOLLOWS = 40


FollowKind = Literal["channel", "playlist"]


@dataclass(frozen=True)
class Followed:
    kind: FollowKind
    source: str  # the channel's id (UC...) or the playlist's
    language: Code  # the language its videos' subtitles are read in
    title: str
    author: str  # a playlist's channel; '' for a channel
    thumbnail: str
    # The video ids listed when it was last opened; the ones listed since are new.
    seen: tuple[str, ...]


class TooManyFollowed(Exception):
    """Following another would pass `MAX_FOLLOWS`."""


def follows(conn: sqlite3.Connection) -> list[Followed]:
    """The channels and playlists followed, in the order they were followed."""
    rows = conn.execute(
        "SELECT kind, source, language, title, author, thumbnail, seen FROM video_follows"
        " ORDER BY followed_at, kind, source"
    )
    return [
        Followed(kind, source, language, title, author, thumbnail, tuple(json.loads(seen)))
        for kind, source, language, title, author, thumbnail, seen in rows
    ]


def follow(conn: sqlite3.Connection, followed: Followed, now: datetime) -> None:
    """Follows a channel or a playlist, or brings one already followed up to date, keeping when it
    was first followed."""
    seen = json.dumps(list(followed.seen))
    with conn:
        if conn.execute(
            "SELECT 1 FROM video_follows WHERE kind = ? AND source = ?",
            (followed.kind, followed.source),
        ).fetchone():
            conn.execute(
                "UPDATE video_follows SET language = ?, title = ?, author = ?, thumbnail = ?,"
                " seen = ? WHERE kind = ? AND source = ?",
                (
                    followed.language,
                    followed.title,
                    followed.author,
                    followed.thumbnail,
                    seen,
                    followed.kind,
                    followed.source,
                ),
            )
            return
        (count,) = conn.execute("SELECT COUNT(*) FROM video_follows").fetchone()
        if count >= MAX_FOLLOWS:
            raise TooManyFollowed
        conn.execute(
            "INSERT INTO video_follows"
            " (kind, source, language, title, author, thumbnail, seen, followed_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                followed.kind,
                followed.source,
                followed.language,
                followed.title,
                followed.author,
                followed.thumbnail,
                seen,
                now.isoformat(),
            ),
        )


def unfollow(conn: sqlite3.Connection, kind: str, source: str) -> None:
    with conn:
        conn.execute("DELETE FROM video_follows WHERE kind = ? AND source = ?", (kind, source))


def mark_seen(conn: sqlite3.Connection, kind: str, source: str, seen: list[str]) -> None:
    """A followed channel or playlist was opened listing `seen`; nothing for one not followed."""
    with conn:
        conn.execute(
            "UPDATE video_follows SET seen = ? WHERE kind = ? AND source = ?",
            (json.dumps(seen), kind, source),
        )
