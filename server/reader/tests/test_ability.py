"""Reading speed and understanding by ear, for Your level (ability.py, routes/ability.py)."""

import random
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi.testclient import TestClient
from scripted import IN_RANGE, ScriptedModel
from test_app import AUTH, started
from test_generator import GOOD, MANGO, run
from test_generator import ScriptedModel as Writer

from franki_reader import ability, store
from franki_reader.app import create_app
from franki_reader.engine import Engine
from franki_reader.generator import TextRequest
from franki_reader.store import Reading

NOW = datetime(2026, 12, 21, 12)
# The phone's week start: Monday 21 December, 4 AM in UTC-5.
START = "2026-12-21T04:00:00-05:00"


def client() -> tuple[TestClient, Engine]:
    conn = store.connect(":memory:")
    # UTC, so a study day is the date at 4 AM UTC whatever zone the suite runs in.
    engine = Engine(
        conn, ScriptedModel(IN_RANGE).ask_for, None, lambda: NOW, random.Random(1), zone=UTC
    )
    return started(create_app(engine, "open sesame")), engine


def read(
    engine: Engine, at: datetime, seconds: int, words: int = 100, reason: Any = "asked", **log: Any
) -> int:
    conn = engine.conn
    topic = store.add_topic(
        conn,
        f"market {at} {seconds} {reason} {len(engine.conn.execute('SELECT id FROM topics').fetchall())}",
        at,
    )
    generated = run(Writer(GOOD), TextRequest("food", (MANGO,)))
    text_id = store.save_text(conn, topic.id, generated, [], 0.95, at, reason=reason)
    conn.execute("UPDATE texts SET token_count = ? WHERE id = ?", (words, text_id))
    whole: dict[str, Any] = {
        "rating": None,
        "finished": True,
        "words_glossed": (),
        "words_flagged": (),
        "audio_speed": None,
        "listen_only": False,
    }
    store.log_reading(conn, text_id, Reading(seconds=seconds, **{**whole, **log}), at)
    return text_id


def ask(c: TestClient, language: str = "th") -> Any:
    r = c.get("/api/ability", params={"language": language, "start": START}, headers=AUTH)
    assert r.status_code == 200
    return r.json()


def test_reading_speed_is_a_texts_words_over_the_time_it_took() -> None:
    c, engine = client()
    read(engine, NOW - timedelta(days=2), 300)
    read(engine, NOW - timedelta(days=1), 200)
    # 2 AM is still the study day before.
    read(engine, datetime(2026, 12, 21, 2), 150)
    days = [(s["day"], s["words_a_minute"]) for s in ask(c)["speeds"]]
    assert days == [("2026-12-19", 20.0), ("2026-12-20", 30.0), ("2026-12-20", 40.0)]
    assert ask(c, "de")["speeds"] == []


def test_time_hearing_a_text_before_reading_it_isnt_reading_time() -> None:
    c, engine = client()
    read(engine, NOW - timedelta(days=1), 500, listened_seconds=300)
    # Done was tapped before its words ever showed.
    read(engine, NOW - timedelta(hours=9), 300, listened_seconds=300)
    assert [s["words_a_minute"] for s in ask(c)["speeds"]] == [30.0]


def test_what_isnt_reading_a_text_has_no_speed() -> None:
    c, engine = client()
    at = NOW - timedelta(days=1)
    read(engine, at, 30_340)  # left open
    read(engine, at, 3)  # skipped through
    read(engine, at, 300, words=5)
    read(engine, at, 300, finished=False)
    read(engine, at, 300, listen_only=True)
    read(engine, at, 300, reason="check")
    episode = read(engine, at, 300)
    engine.conn.execute(
        "INSERT INTO podcast_texts (text_id, feed, guid, show, artwork, audio, times)"
        " VALUES (?, 'f', 'g', 's', '', '', '[]')",
        (episode,),
    )
    video = read(engine, at, 300)
    engine.conn.execute(
        "INSERT INTO video_texts (text_id, video_id, channel, generated, times)"
        " VALUES (?, 'v', 'c', 0, '[]')",
        (video,),
    )
    assert ask(c)["speeds"] == []


def test_only_the_latest_texts_are_sent() -> None:
    _, engine = client()
    for i in range(ability.SPEEDS + 3):
        read(engine, NOW - timedelta(days=30 - i), 100 + i)
    speeds = ability.reading_speeds(engine.conn, "th")
    assert len(speeds) == ability.SPEEDS
    assert speeds[-1].words_a_minute == 6000 / (100 + ability.SPEEDS + 2)
    assert [s.at for s in speeds] == sorted(s.at for s in speeds)


def test_understanding_by_ear_is_counted_by_the_phones_week() -> None:
    c, engine = client()
    ear: dict[str, Any] = {"reason": "ear", "listen_only": True}
    read(engine, datetime(2026, 12, 8, 12), 300, **ear, ear_right=1, ear_asked=3)
    read(engine, datetime(2026, 12, 15, 12), 300, **ear, ear_right=2, ear_asked=3)
    read(engine, datetime(2026, 12, 17, 12), 300, **ear, ear_right=2, ear_asked=2)
    # 3 AM on Monday, the phone's time, is still the week before.
    read(engine, datetime(2026, 12, 21, 8), 300, **ear, ear_right=0, ear_asked=1)
    read(engine, datetime(2026, 12, 21, 10), 300, **ear, ear_right=3, ear_asked=3)
    assert ask(c)["by_ear"] == [
        {"weeks_ago": 2, "right": 1, "asked": 3},
        {"weeks_ago": 1, "right": 4, "asked": 6},
        {"weeks_ago": 0, "right": 3, "asked": 3},
    ]


def test_it_needs_the_passphrase_and_a_time() -> None:
    c, _ = client()
    assert c.get("/api/ability", params={"language": "th", "start": START}).status_code == 401
    bad = c.get("/api/ability", params={"language": "th", "start": "soon"}, headers=AUTH)
    assert bad.status_code == 422
