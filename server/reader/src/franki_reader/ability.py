"""What the learner can do with the language, for Your level (docs/read-and-listen/architecture.md,
"Your level"): how fast they read, from the reading log, and how much they understand by ear, from the
questions answered before a text's words were seen (by_ear.py).

Reading speed is the text's words over the time it was in front of them, looking words up and playing
its lines included, since that is what reading it took. It is worked out from what is already logged,
so nothing new is asked of anyone, and it is only reported: nothing steers a text by it."""

import sqlite3
from dataclasses import dataclass
from datetime import datetime

from franki_reader.languages import Code

# The latest texts a speed is given for.
SPEEDS = 16
# Words a minute that aren't a text being read: under the first it was left open, over the second it
# was skipped through (a fluent reader does about 250 in their own language).
SLOWEST = 3.0
FASTEST = 300.0
# A shorter text's time is mostly opening and closing it.
MIN_WORDS = 20


@dataclass(frozen=True)
class ReadingSpeed:
    """One text read, and how fast."""

    at: datetime
    words_a_minute: float


def reading_speeds(
    conn: sqlite3.Connection, language: Code, count: int = SPEEDS
) -> list[ReadingSpeed]:
    """The last `count` texts read to the end with their words showing, oldest first. Time
    spent hearing one with its words hidden isn't time reading it. Left out: a
    text only listened to, a video's or an episode's transcript (read while it plays, or part of it),
    a text from when course units had a check, and one left open or skipped through."""
    out: list[ReadingSpeed] = []
    for logged_at, words, seconds in conn.execute(
        """SELECT r.logged_at, x.token_count, r.seconds - r.listened_seconds
           FROM readings r JOIN texts x ON x.id = r.text_id
           WHERE x.language = ? AND r.finished = 1 AND r.listen_only = 0
             AND r.seconds > r.listened_seconds
             AND x.token_count >= ? AND x.reason != 'check'
             AND x.id NOT IN (SELECT text_id FROM video_texts)
             AND x.id NOT IN (SELECT text_id FROM podcast_texts)
           ORDER BY r.logged_at DESC, r.id DESC""",
        (language, MIN_WORDS),
    ):
        speed = int(words) * 60 / int(seconds)
        if SLOWEST <= speed <= FASTEST:
            out.append(ReadingSpeed(datetime.fromisoformat(logged_at), speed))
            if len(out) == count:
                break
    return out[::-1]
