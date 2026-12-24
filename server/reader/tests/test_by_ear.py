"""The easy text to listen to (by_ear.py, Engine.ear_text, routes/by_ear.py)."""

import random
import time
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from scripted import BAD, ENTRIES, GOOD, IN_RANGE, ScriptedModel
from test_app import AUTH, started
from test_engine import Clock, FakeVoice

from franki_reader import by_ear, store
from franki_reader.app import create_app
from franki_reader.editor import Change, Edits
from franki_reader.engine import Engine
from franki_reader.generator import Generated, TextRequest, Usage
from franki_reader.tts import AudioCache

NOW = datetime(2026, 11, 28, 12)


@pytest.fixture(autouse=True)
def small_deck(monkeypatch: pytest.MonkeyPatch) -> None:
    # The scripted deck has seven known words.
    monkeypatch.setattr(by_ear, "EAR_MIN_WORDS", 5)


def spoken(tmp_path: Path, model: ScriptedModel, clock: Clock | None = None) -> Engine:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, ENTRIES, NOW)
    return Engine(
        conn,
        model.ask_for,
        None,
        clock or Clock(),
        random.Random(1),
        synthesize=FakeVoice(),
        audio=AudioCache(tmp_path),
        voices={"male": "voice-a", "male2": "voice-b", "female": "voice-c"},
    )


def ask(c: TestClient, language: str = "th") -> Any:
    r = c.post("/api/ear-text", json={"language": language}, headers=AUTH)
    assert r.status_code == 200
    return r.json()["text"]


def waited(c: TestClient) -> Any:
    """Asks until the one being written is waiting."""
    deadline = time.time() + 10
    while (text := ask(c)) is None and time.time() < deadline:
        time.sleep(0.02)
    return text


def settled(engine: Engine) -> None:
    deadline = time.time() + 10
    while engine._writing and time.time() < deadline:
        time.sleep(0.02)
    assert not engine._writing


def rows(engine: Engine) -> list[tuple[str, str]]:
    return [
        (status, name)
        for status, name in engine.conn.execute(
            "SELECT x.status, t.name FROM texts x JOIN topics t ON t.id = x.topic_id"
            " WHERE x.reason = 'ear' ORDER BY x.id"
        )
    ]


def test_an_easy_text_is_written_when_asked_and_kept_off_the_shelf(tmp_path: Path) -> None:
    engine = spoken(tmp_path, ScriptedModel(GOOD))
    c = started(create_app(engine, "open sesame"))
    assert c.post("/api/ear-text", json={"language": "th"}).status_code == 401
    assert ask(c) is None
    text = waited(c)
    assert text["title"] and text["lines"] == 2
    # The same one until it's heard, and only one is written.
    assert ask(c) == text
    assert len(rows(engine)) == 1
    full = c.get(f"/api/texts/{text['id']}", headers=AUTH).json()
    assert full["reason"] == "ear"
    assert "title_english" in full
    # Every word is one the learner knows, which is over the ceiling of a text to read.
    assert full["coverage"] == 1.0
    assert engine.has_audio(text["id"], 0)
    assert c.get("/api/shelf", headers=AUTH).json()["texts"] == []
    assert c.get("/api/topics", headers=AUTH).json() == []


def test_another_is_written_once_it_has_been_heard_and_difficulty_stays(tmp_path: Path) -> None:
    engine = spoken(tmp_path, ScriptedModel(GOOD))
    c = started(create_app(engine, "open sesame"))
    first = waited(c)
    before = store.load_difficulty(engine.conn)
    body = {
        "rating": "too_easy",
        "finished": True,
        "listen_only": True,
        "seconds": 90,
        "ear_right": 2,
        "ear_asked": 3,
    }
    url = f"/api/texts/{first['id']}/reading"
    assert c.post(url, json={**body, "ear_right": 4}, headers=AUTH).status_code == 422
    assert c.post(url, json=body, headers=AUTH).status_code == 204
    assert store.load_difficulty(engine.conn) == before
    second = waited(c)
    assert second["id"] != first["id"]
    topics = [name for _, name in rows(engine)]
    # About something else, on a topic no idea offered for reading can have the name of.
    assert len(set(topics)) == 2 and all(t.endswith(by_ear.EAR_TOPIC) for t in topics)
    start = datetime(2026, 11, 23, 9)
    logged = engine.conn.execute("SELECT logged_at FROM readings").fetchone()[0]
    week = datetime.fromisoformat(logged) - timedelta(days=1)
    assert by_ear.weeks(engine.conn, "th", week, 2) == [
        by_ear.EarWeek(week - timedelta(weeks=1), 0, 0),
        by_ear.EarWeek(week, 2, 3),
    ]
    assert by_ear.weeks(engine.conn, "pl", start, 1) == [by_ear.EarWeek(start, 0, 0)]


def test_one_that_isnt_easy_is_dropped_and_the_next_waits_a_day(tmp_path: Path) -> None:
    clock = Clock()
    engine = spoken(tmp_path, ScriptedModel(BAD), clock)
    c = started(create_app(engine, "open sesame"))
    assert ask(c) is None
    settled(engine)
    assert [s for s, _ in rows(engine)] == ["dropped"]
    assert ask(c) is None
    assert not engine._writing
    clock.now += by_ear.EAR_RETRY + timedelta(minutes=1)
    assert ask(c) is None
    settled(engine)
    assert len(rows(engine)) == 2


def test_none_is_written_without_voices_or_words(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, ENTRIES, NOW)
    silent = Engine(conn, ScriptedModel(IN_RANGE).ask_for, None, lambda: NOW, random.Random(1))
    assert silent.ear_text("th") is None and not silent._writing
    engine = spoken(tmp_path, ScriptedModel(GOOD))
    # Toki Pona has no voice.
    assert engine.ear_text("tok") is None and not engine._writing
    monkeypatch.setattr(by_ear, "EAR_MIN_WORDS", 50)
    assert engine.ear_text("th") is None and not engine._writing


def test_an_easy_text_asks_for_no_new_words(tmp_path: Path) -> None:
    engine = spoken(tmp_path, ScriptedModel(GOOD))
    request = by_ear.eased(
        engine._request("Food stall", ENTRIES, store.load_difficulty(engine.conn))
    )
    assert request.floor == by_ear.EAR_FLOOR and request.ceiling is None
    assert request.practice == () and request.met == ()


def test_time_a_video_or_an_episode_played_counts_as_listening() -> None:
    conn = store.connect(":memory:")
    engine = Engine(conn, ScriptedModel(IN_RANGE).ask_for, None, lambda: NOW, random.Random(1))
    c = started(create_app(engine, "open sesame"))
    video = {"language": "pl", "kind": "video", "seconds": 600, "key": "v"}
    assert c.post("/api/heard-media", json=video).status_code == 401
    for _ in range(2):  # sent twice, kept once
        assert c.post("/api/heard-media", json=video, headers=AUTH).status_code == 204
    episode = {"language": "pl", "kind": "podcast", "seconds": 120, "key": "p"}
    assert c.post("/api/heard-media", json=episode, headers=AUTH).status_code == 204
    assert (
        c.post("/api/heard-media", json={**video, "kind": "song"}, headers=AUTH).status_code == 422
    )
    [row] = c.get("/api/input-time", headers=AUTH).json()["languages"]
    assert (row["language"], row["reading_seconds"], row["listening_seconds"]) == ("pl", 0, 720)
    # Never read, only heard.
    assert row["last_read_at"] is None
    start = "2026-11-23T04:00:00-05:00"
    week = c.get("/api/week", params={"language": "pl", "start": start}, headers=AUTH).json()
    assert week["listening_seconds"] == 720 and week["reading_seconds"] == 0
    day = NOW.replace(hour=0)
    assert store.reading_seconds_by_language(conn, day, day + timedelta(days=1)) == {"pl": 720}
    assert store.reading_seconds(conn, day, day + timedelta(days=1)) == 720


def test_the_editor_may_not_take_an_easy_text_under_the_least_it_is_heard_at(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Set apart from the target less the editor's slack (editor.SLACK), which it happens to equal.
    monkeypatch.setattr(by_ear, "EAR_LEAST", 0.99)
    engine = spoken(tmp_path, ScriptedModel(GOOD))
    asked: list[Generated] = []

    async def edit(result: Generated, request: TextRequest) -> tuple[Edits, Usage]:
        asked.append(result)
        # One word in about 36 the learner doesn't know, which is inside the slack.
        words = "ผม|อยาก|กิน|ครับ|" * 8 + "*ข้าวเหนียวมะม่วง*|ทอน"
        harder = Change("line", 1, "wrong word", words, "Harder.")
        same = Change("line", 2, "stiff English", GOOD["lines"][1]["text"], "Edited.")
        return Edits((harder, same)), Usage()

    engine.edit_text = edit
    c = started(create_app(engine, "open sesame"))
    text = waited(c)
    full = c.get(f"/api/texts/{text['id']}", headers=AUTH).json()

    assert len(asked) == 1 and full["coverage"] == 1.0
    assert full["lines"][0]["english"] != "Harder." and full["lines"][1]["english"] == "Edited."
