"""The podcast episode a text was made from (podcast.py), kept beside the text. The table is in
store.py's schema (`podcast_texts`)."""

import html
import json
import sqlite3
from dataclasses import dataclass, replace
from datetime import datetime

from franki_reader.languages import Code
from franki_reader.video import Cue


@dataclass(frozen=True)
class PodcastText:
    feed: str
    guid: str
    show: str
    artwork: str
    audio: str
    # Each line's start and end in milliseconds, line for line with the text's.
    times: tuple[tuple[int, int], ...]
    # The start of the episode's notes, which translating it is told (own_text.Context).
    description: str = ""


def keep(conn: sqlite3.Connection, text_id: int, episode: PodcastText) -> None:
    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO podcast_texts"
            " (text_id, feed, guid, show, artwork, audio, times, description)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                text_id,
                episode.feed,
                episode.guid,
                episode.show,
                episode.artwork,
                episode.audio,
                json.dumps([list(t) for t in episode.times]),
                episode.description,
            ),
        )


def of(conn: sqlite3.Connection, text_id: int) -> PodcastText | None:
    row = conn.execute(
        "SELECT feed, guid, show, artwork, audio, times, description FROM podcast_texts"
        " WHERE text_id = ?",
        (text_id,),
    ).fetchone()
    if row is None:
        return None
    return PodcastText(
        row[0],
        row[1],
        row[2],
        row[3],
        row[4],
        tuple((a, b) for a, b in json.loads(row[5])),
        row[6],
    )


def keep_transcript(
    conn: sqlite3.Connection,
    feed: str,
    guid: str,
    cues: list[Cue],
    words: list[Cue],
    cost_usd: float,
    now: datetime,
) -> None:
    """An episode's transcript made by Azure (podcast.py), kept so it's never paid for twice: the
    cues its lines are made from, and each word it heard."""

    def kept(said: list[Cue]) -> str:
        return json.dumps([[c.start_ms, c.end_ms, c.text] for c in said], ensure_ascii=False)

    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO podcast_transcripts (feed, guid, cues, words, cost_usd, made_at)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (
                feed,
                guid,
                kept(cues),
                kept(words),
                cost_usd,
                now.isoformat(),
            ),
        )


def transcript(conn: sqlite3.Connection, feed: str, guid: str) -> list[Cue] | None:
    row = conn.execute(
        "SELECT cues FROM podcast_transcripts WHERE feed = ? AND guid = ?", (feed, guid)
    ).fetchone()
    return None if row is None else [Cue(a, b, t) for a, b, t in json.loads(row[0])]


def words(conn: sqlite3.Connection, feed: str, guid: str) -> list[Cue]:
    """When each word of an episode is said, from the transcript Azure made of it. One made before
    its words were kept (1 January 2027) gives its cues, of a few words each or a whole phrase. Empty
    for an episode with its show's own transcript, which isn't kept."""
    row = conn.execute(
        "SELECT COALESCE(words, cues) FROM podcast_transcripts WHERE feed = ? AND guid = ?",
        (feed, guid),
    ).fetchone()
    return [] if row is None else [Cue(a, b, t) for a, b, t in json.loads(row[0])]


def lacks_words(conn: sqlite3.Connection, feed: str, guid: str) -> bool:
    """Whether Azure made an episode's transcript before its words were kept, so when each is said
    is only estimated (timing.add_heard_times)."""
    row = conn.execute(
        "SELECT words IS NULL FROM podcast_transcripts WHERE feed = ? AND guid = ?", (feed, guid)
    ).fetchone()
    return row is not None and bool(row[0])


def transcribed(conn: sqlite3.Connection, feed: str) -> set[str]:
    """The episodes of a show with a transcript Azure made."""
    return {
        g for (g,) in conn.execute("SELECT guid FROM podcast_transcripts WHERE feed = ?", (feed,))
    }


def added(conn: sqlite3.Connection, feed: str, language: str) -> dict[str, tuple[int, bool]]:
    """The episodes of a show already on the shelf in `language`, by guid: the text's id and whether
    it is still being translated and glossed (pending)."""
    rows = conn.execute(
        "SELECT p.guid, t.id, t.status FROM podcast_texts p JOIN texts t ON t.id = p.text_id"
        " WHERE p.feed = ? AND t.language = ? ORDER BY t.id",
        (feed, language),
    )
    return {guid: (text_id, status == "pending") for guid, text_id, status in rows}


# The most shows followed at once: each is read from its feed whenever the add screen opens.
MAX_FOLLOWS = 40


@dataclass(frozen=True)
class Followed:
    feed: str
    title: str
    author: str
    artwork: str
    # The newest episode with a transcript as of when the show was last opened, '' if it had none.
    seen_guid: str
    # The language the show is listed under on Listen.
    language: Code


class TooManyFollowed(Exception):
    """Following another show would pass `MAX_FOLLOWS`."""


def follows(conn: sqlite3.Connection) -> list[Followed]:
    """The shows followed, in the order they were followed."""
    rows = conn.execute(
        "SELECT feed, title, author, artwork, seen_guid, language FROM podcast_follows"
        " ORDER BY followed_at, feed"
    )
    # Decoded here too (podcast.plain), for a show followed while its name was kept encoded.
    return [
        replace(show, title=html.unescape(show.title), author=html.unescape(show.author))
        for show in (Followed(*row) for row in rows)
    ]


def follow(conn: sqlite3.Connection, show: Followed, now: datetime) -> None:
    """Follows a show, or brings one already followed up to date (its name and artwork, and the
    episode it was seen at), keeping when it was first followed."""
    with conn:
        if conn.execute("SELECT 1 FROM podcast_follows WHERE feed = ?", (show.feed,)).fetchone():
            conn.execute(
                "UPDATE podcast_follows SET title = ?, author = ?, artwork = ?, seen_guid = ?,"
                " language = ? WHERE feed = ?",
                (show.title, show.author, show.artwork, show.seen_guid, show.language, show.feed),
            )
            return
        (count,) = conn.execute("SELECT COUNT(*) FROM podcast_follows").fetchone()
        if count >= MAX_FOLLOWS:
            raise TooManyFollowed
        conn.execute(
            "INSERT INTO podcast_follows"
            " (feed, title, author, artwork, seen_guid, language, followed_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                show.feed,
                show.title,
                show.author,
                show.artwork,
                show.seen_guid,
                show.language,
                now.isoformat(),
            ),
        )


def unfollow(conn: sqlite3.Connection, feed: str) -> None:
    with conn:
        conn.execute("DELETE FROM podcast_follows WHERE feed = ?", (feed,))


def move(conn: sqlite3.Connection, feed: str, language: Code) -> bool:
    """Lists a followed show under `language` instead (for one followed in the wrong language).
    Whether it was followed. The episodes already added stay in the language they were added in."""
    with conn:
        return (
            conn.execute(
                "UPDATE podcast_follows SET language = ? WHERE feed = ?", (language, feed)
            ).rowcount
            > 0
        )


def mark_seen(conn: sqlite3.Connection, feed: str, guid: str) -> None:
    """A followed show opened with `guid` its newest episode with a transcript; nothing for a show
    that isn't followed."""
    with conn:
        conn.execute("UPDATE podcast_follows SET seen_guid = ? WHERE feed = ?", (guid, feed))
