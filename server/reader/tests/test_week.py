"""The weekly review's routes (routes/week.py, week_store.py)."""

import random
from datetime import datetime

from fastapi.testclient import TestClient
from scripted import IN_RANGE, ScriptedModel
from test_app import AUTH, started

from franki_reader import store, week_store
from franki_reader.app import create_app
from franki_reader.engine import Engine

NOW = datetime(2026, 11, 28, 12)
# The phone's week start: Monday 23 November, 4 AM in UTC-5 (09:00 UTC).
START = "2026-11-23T04:00:00-05:00"


def client() -> tuple[TestClient, Engine]:
    conn = store.connect(":memory:")
    engine = Engine(conn, ScriptedModel(IN_RANGE).ask_for, None, lambda: NOW, random.Random(1))
    return started(create_app(engine, "open sesame")), engine


def test_speaking_time_is_kept_once_per_key_and_counted_in_its_week() -> None:
    c, _ = client()
    body = {"language": "pl", "kind": "situation", "seconds": 300, "key": "a"}
    assert c.post("/api/speaking", json=body).status_code == 401
    assert c.post("/api/speaking", json=body, headers=AUTH).status_code == 204
    assert c.post("/api/speaking", json=body, headers=AUTH).status_code == 204
    lesson = {"language": "pl", "kind": "lesson", "seconds": 60, "key": "b"}
    assert c.post("/api/speaking", json=lesson, headers=AUTH).status_code == 204
    assert c.post("/api/speaking", json={**body, "seconds": 0}, headers=AUTH).status_code == 422
    week = c.get("/api/week", params={"language": "pl", "start": START}, headers=AUTH).json()
    assert week["speaking_seconds"] == 360
    assert week["reading_seconds"] == 0 and week["grammar"] == [] and week["journal"] == []
    # The next week has none of it, and nor does another language.
    later = c.get(
        "/api/week", params={"language": "pl", "start": "2026-11-30T04:00:00-05:00"}, headers=AUTH
    ).json()
    assert later["speaking_seconds"] == 0
    other = c.get("/api/week", params={"language": "es", "start": START}, headers=AUTH).json()
    assert other["speaking_seconds"] == 0
    assert (
        c.get("/api/week", params={"language": "pl", "start": "soon"}, headers=AUTH).status_code
        == 422
    )


def test_grammar_misses_are_counted_by_point_within_the_week() -> None:
    _, engine = client()
    conn = engine.conn
    point = "es.preterite"
    answers = [
        week_store_answer(point, "d1", False, "2026-11-24T10:00:00-05:00"),
        week_store_answer(point, "d2", False, "2026-11-25T10:00:00-05:00"),
        week_store_answer(point, "d3", True, "2026-11-25T11:00:00-05:00"),
        # Before the week starts (03:00 local Monday is still the Sunday study day).
        week_store_answer(point, "d4", False, "2026-11-23T03:00:00-05:00"),
    ]
    store.add_grammar_answers(conn, answers)
    begin = datetime(2026, 11, 23, 9)
    end = datetime(2026, 11, 30, 9)
    found = week_store.grammar_misses(conn, "es", begin, end)
    assert [(g.point, g.misses, g.asked) for g in found] == [(point, 2, 3)]
    assert found[0].name
    assert week_store.grammar_misses(conn, "pl", begin, end) == []


def week_store_answer(point: str, drill: str, correct: bool, at: str) -> store.GrammarAnswer:
    return store.GrammarAnswer(point, drill, "questions", correct, at)


def test_journal_corrections_are_counted_by_kind_within_the_week() -> None:
    _, engine = client()
    conn = engine.conn
    with conn:
        conn.execute(
            """INSERT INTO journal_entries (id, language, text, check_json, created_at, checked_at)
               VALUES (1, 'pl', 'x', '{}', ?, ?)""",
            (NOW.isoformat(), NOW.isoformat()),
        )
        for grp, kind, at in (
            ("case:instrumental", "case", datetime(2026, 11, 24, 12)),
            ("case:instrumental", "case", datetime(2026, 11, 25, 12)),
            ("gender", "gender", datetime(2026, 11, 26, 12)),
            ("gender", "gender", datetime(2026, 11, 20, 12)),
        ):
            conn.execute(
                """INSERT INTO journal_mistakes (entry_id, language, grp, kind, was, now, written, corrected, at)
                   VALUES (1, 'pl', ?, ?, 'a', 'b', 'a', 'b', ?)""",
                (grp, kind, at.isoformat()),
            )
    found = week_store.journal_misses(
        conn, "pl", datetime(2026, 11, 23, 9), datetime(2026, 11, 30, 9)
    )
    assert [(j.kind, j.name, j.point, j.count) for j in found] == [
        ("case:instrumental", "Instrumental ending", None, 2),
        ("gender", "Gender", None, 1),
    ]


def test_the_phones_misses_are_kept_once_and_counted_in_their_week() -> None:
    c, _ = client()
    misses = [
        {
            "key": "c:a@1",
            "language": "pl",
            "source": "card",
            "reason": "ending",
            "at": "2026-11-24T10:00:00.000Z",
        },
        {
            "key": "c:b@1",
            "language": "pl",
            "source": "card",
            "reason": "ending",
            "at": "2026-11-25T10:00:00.000Z",
        },
        {
            "key": "f:n:k@1",
            "language": "pl",
            "source": "forms",
            "reason": "gender",
            "at": "2026-11-25T11:00:00.000Z",
        },
        # The week before.
        {
            "key": "c:c@1",
            "language": "pl",
            "source": "card",
            "reason": "gender",
            "at": "2026-11-20T10:00:00.000Z",
        },
    ]
    assert c.post("/api/misses", json={"misses": misses}).status_code == 401
    assert c.post("/api/misses", json={"misses": misses}, headers=AUTH).json() == {"saved": 4}
    assert c.post("/api/misses", json={"misses": misses}, headers=AUTH).json() == {"saved": 0}
    bad = {**misses[0], "source": "elsewhere"}
    assert c.post("/api/misses", json={"misses": [bad]}, headers=AUTH).status_code == 422
    week = c.get("/api/week", params={"language": "pl", "start": START}, headers=AUTH).json()
    assert week["misses"] == [
        {"source": "card", "reason": "ending", "count": 2},
        {"source": "forms", "reason": "gender", "count": 1},
    ]
