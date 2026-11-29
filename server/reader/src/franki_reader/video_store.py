"""The video a text was made from (video.py), kept beside the text. The table is in store.py's
schema (`video_texts`)."""

import json
import sqlite3
from dataclasses import dataclass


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


def keep(conn: sqlite3.Connection, text_id: int, video: VideoText) -> None:
    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO video_texts"
            " (text_id, video_id, channel, generated, times, title, description, turns)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                text_id,
                video.video_id,
                video.channel,
                int(video.generated),
                json.dumps([list(t) for t in video.times]),
                video.title,
                video.description,
                json.dumps(list(video.turns)),
            ),
        )


def of(conn: sqlite3.Connection, text_id: int) -> VideoText | None:
    row = conn.execute(
        "SELECT video_id, channel, generated, times, title, description, turns FROM video_texts"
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
