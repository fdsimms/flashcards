"""The app's copies of its Situations conversations (conversation_copies.py)."""

import asyncio
import sqlite3
from datetime import datetime, timedelta
from typing import Any

from test_app import AUTH
from test_situations import client

from franki_reader import conversation_copies, store

NOW = datetime(2027, 1, 2, 18, 0)

COPY: dict[str, Any] = {
    "language": "th",
    "at": "2026-10-18T12:00:00+07:00",
    "title": "At the bar with Ploy",
    "hands_free": True,
    "told": {"roles": {"name": "Ploy"}, "picture": {"game": "meet"}},
    "lines": [
        {"speaker": "them", "text": "สวัสดีค่ะ", "english": "Hello.", "glosses": {}},
        {"speaker": "you", "text": "สวัสดีครับ"},
    ],
    "feedback": {"lines": [{"index": 1, "verdict": "correct"}], "words": []},
}


def put(http: Any, copy_id: str = "1792299600000", **over: Any) -> Any:
    return http.put(f"/api/conversations/{copy_id}", json={**COPY, **over}, headers=AUTH)


def listed(http: Any, **params: Any) -> list[dict[str, Any]]:
    got: list[dict[str, Any]] = http.get(
        "/api/audit/conversations", params=params, headers=AUTH
    ).json()
    return got


def test_a_conversation_is_kept_as_it_came_and_read_back() -> None:
    http = client()
    assert put(http).status_code == 204
    (row,) = listed(http)
    assert row == {
        "id": "1792299600000",
        "language": "th",
        "at": "2026-10-18T05:00:00+00:00",
        "title": "At the bar with Ploy",
        "lines": 2,
        "first_line": "สวัสดีค่ะ",
        "first_english": "Hello.",
    }
    whole = http.get("/api/audit/conversations/1792299600000", headers=AUTH).json()
    assert {k: whole[k] for k in ("hands_free", "told", "lines", "feedback")} == {
        k: COPY[k] for k in ("hands_free", "told", "lines", "feedback")
    }


def test_one_sent_again_takes_the_place_of_the_first() -> None:
    http = client()
    put(http)
    put(http, feedback={"lines": [{"index": 1, "verdict": "correct", "dismissed": True}]})
    assert len(listed(http)) == 1
    whole = http.get("/api/audit/conversations/1792299600000", headers=AUTH).json()
    assert whole["feedback"]["lines"][0]["dismissed"] is True


def test_they_can_be_deleted_one_at_a_time_or_all_at_once() -> None:
    http = client()
    for copy_id in ("1", "2", "3"):
        put(http, copy_id)
    for _ in range(2):  # one already gone is as good as deleted
        assert http.delete("/api/conversations/2", headers=AUTH).status_code == 204
    assert {c["id"] for c in listed(http)} == {"1", "3"}
    assert http.get("/api/audit/conversations/2", headers=AUTH).status_code == 404
    assert http.delete("/api/conversations", headers=AUTH).status_code == 204
    assert listed(http) == []


def test_the_list_is_newest_first_and_can_be_narrowed() -> None:
    conn = store.connect(":memory:")
    for n, (language, days) in enumerate([("th", 20), ("pl", 2), ("th", 1)]):
        kept(conn, str(n), language, NOW - timedelta(days=days))
    everything = conversation_copies.listed(conn, NOW)
    assert [c["id"] for c in everything] == ["2", "1", "0"]
    assert [c["id"] for c in conversation_copies.listed(conn, NOW, language="th")] == ["2", "0"]
    assert [c["id"] for c in conversation_copies.listed(conn, NOW, days=7)] == ["2", "1"]
    assert [c["id"] for c in conversation_copies.listed(conn, NOW, limit=1)] == ["2"]


def kept(conn: sqlite3.Connection, copy_id: str, language: Any, at: datetime) -> None:
    conversation_copies.keep(conn, copy_id, language, at, "A talk", {"lines": []}, NOW)


def test_one_goes_after_30_days() -> None:
    conn = store.connect(":memory:")
    kept(conn, "old", "th", NOW - timedelta(days=31))
    kept(conn, "new", "th", NOW - timedelta(days=29))
    assert [c["id"] for c in conversation_copies.listed(conn, NOW)] == ["new"]


def test_the_last_ones_go_with_nothing_new_coming() -> None:
    conn = store.connect(":memory:")
    kept(conn, "last", "th", NOW)

    async def a_month_on() -> None:
        sweeping = asyncio.create_task(
            conversation_copies.sweep_every(conn, lambda: NOW + timedelta(days=31), 3600)
        )
        await asyncio.sleep(0)
        sweeping.cancel()

    asyncio.run(a_month_on())
    assert conversation_copies.listed(conn, NOW) == []


def test_what_cant_be_kept_is_refused() -> None:
    http = client()
    assert http.put("/api/conversations/1", json=COPY).status_code == 401
    assert http.get("/api/audit/conversations").status_code == 401
    assert http.delete("/api/conversations").status_code == 401
    assert put(http, "me").status_code == 422
    assert put(http, at="2026-10-18T12:00:00").status_code == 422  # no zone: whose noon?
    assert put(http, lines=[]).status_code == 422
    long = [{"speaker": "them", "text": "ก" * 2_000_000}]
    assert put(http, lines=long).status_code == 413
    assert listed(http) == []
