"""The easy text to listen to that Today's plan can bring (docs/read-and-listen/architecture.md,
"Today's plan": the easy text by ear): a dialogue written so nearly every word is one the learner
knows, which the reader opens with its words hidden and asks its own questions about before they show.

It is easier than any level of the Text difficulty setting on purpose. That setting is for reading,
where a new word can be reread and its gloss is a tap away; a word not known in a recording is gone,
and listening is where a learner is weakest. So it takes no new words: no practice point is asked for,
nothing looked up lately is brought back, and there is no ceiling, since one with every word known is
still worth hearing.

One waits at a time in a language, written when the plan asks for one and again once it has been heard
(`Engine.ear_text`), so it costs one text each time one is listened to. It is kept off the shelf by its
focus (`EAR_FOCUS`), which is what a focus text's queries already leave out."""

import random
import sqlite3
from dataclasses import dataclass, replace
from datetime import datetime, timedelta

from franki_reader import grammar
from franki_reader.coverage import Checker
from franki_reader.difficulty import EASIER_FLOOR
from franki_reader.generator import Generated, TextRequest
from franki_reader.languages import Code
from franki_reader.lexicon import Entry
from franki_reader.suggestions import suggest

# What an easy text is filed under in `texts.focus`, in place of words to practice. Nothing a focus is
# made of can spell it: `clean` takes the asterisks off a word.
EAR_FOCUS = "*by ear*"
# After its topic's name, so the topic (hidden, as a unit check's is) is never one of the ideas offered
# for a text to read, which leave out every name taken.
EAR_TOPIC = " (by ear)"
# What it aims for, and the least it is served at: under this it isn't an easy text.
EAR_FLOOR = EASIER_FLOOR
EAR_LEAST = 0.95
# Fewer known words than this can't make a dialogue: nothing is written, so nothing is paid for.
EAR_MIN_WORDS = 100
# How long after a draft that missed the next one is tried, so a deck too small for one isn't paid for
# at every opening of Today.
EAR_RETRY = timedelta(days=1)
# How many of the best-fitting ideas not used yet one is picked from.
EAR_IDEAS = 5


def topic_name(lexicon: Checker, used: set[str], language: Code, rng: random.Random) -> str:
    """The idea the next one is about: one of those that fit the deck best and haven't been used in
    this language, going round again once they all have."""
    taken = {name.removesuffix(EAR_TOPIC) for name in used}
    ideas = suggest(lexicon, taken, language) or suggest(lexicon, set(), language)
    return rng.choice(ideas[:EAR_IDEAS]).name


def eased(request: TextRequest) -> TextRequest:
    """A text's request made one to listen to (above)."""
    return replace(
        request,
        floor=EAR_FLOOR,
        ceiling=None,
        practice=(),
        met=(),
        unset_uses=grammar.MIN_UNSET_USES,
    )


def easy_enough(result: Generated) -> Generated:
    """The draft as it is, or as not passed when it isn't easy: the closest of three misses is worth
    reading, and not worth hearing with its words hidden."""
    return result if result.coverage.ratio >= EAR_LEAST else replace(result, passed=False)


def enough_words(entries: list[Entry], common: int) -> bool:
    return sum(1 for e in entries if e.tier != "unreviewed") + common >= EAR_MIN_WORDS


# ==== What's kept ====


def used_topics(conn: sqlite3.Connection, language: Code) -> set[str]:
    return {
        name
        for (name,) in conn.execute(
            "SELECT DISTINCT t.name FROM texts x JOIN topics t ON t.id = x.topic_id"
            " WHERE x.reason = 'ear' AND x.language = ?",
            (language,),
        )
    }


def waiting_id(conn: sqlite3.Connection, language: Code) -> int | None:
    """The easy text waiting to be heard, if there is one."""
    row = conn.execute(
        "SELECT id FROM texts WHERE reason = 'ear' AND status = 'ready' AND language = ?"
        " ORDER BY id LIMIT 1",
        (language,),
    ).fetchone()
    return int(row[0]) if row else None


def missed_lately(conn: sqlite3.Connection, language: Code, now: datetime) -> bool:
    """Whether the last one written was dropped less than `EAR_RETRY` ago."""
    row = conn.execute(
        "SELECT status, created_at FROM texts WHERE reason = 'ear' AND language = ?"
        " ORDER BY id DESC LIMIT 1",
        (language,),
    ).fetchone()
    return bool(row) and row[0] == "dropped" and datetime.fromisoformat(row[1]) > now - EAR_RETRY


@dataclass(frozen=True)
class EarWeek:
    """A week's questions answered by ear, before the words were seen."""

    start: datetime
    right: int
    asked: int


def weeks(conn: sqlite3.Connection, language: Code, start: datetime, count: int) -> list[EarWeek]:
    """`count` weeks up to and including the one starting at `start` (naive UTC, the phone's start of
    its study week), oldest first, each with what was answered right by ear in it."""
    out: list[EarWeek] = []
    for back in range(count - 1, -1, -1):
        begin = start - timedelta(weeks=back)
        right, asked = conn.execute(
            """SELECT COALESCE(SUM(r.ear_right), 0), COALESCE(SUM(r.ear_asked), 0)
               FROM readings r JOIN texts x ON x.id = r.text_id
               WHERE r.ear_asked > 0 AND x.language = ? AND r.logged_at >= ? AND r.logged_at < ?""",
            (language, begin.isoformat(), (begin + timedelta(weeks=1)).isoformat()),
        ).fetchone()
        out.append(EarWeek(begin, int(right), int(asked)))
    return out
