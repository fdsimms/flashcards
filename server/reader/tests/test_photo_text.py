"""Read a photo with Claude: the photo's lines come back as written, only the cost is kept, and
reads are capped a day."""

import random
from typing import Any

from fastapi.testclient import TestClient
from scripted import ENTRIES, IN_RANGE, ScriptedModel
from test_app import AUTH, NOW, started

from franki_reader import store
from franki_reader.app import create_app
from franki_reader.engine import Engine
from franki_reader.generator import Usage
from franki_reader.languages import Code
from franki_reader.photo_text import (
    MAX_LINE_CHARS,
    MAX_LINES,
    MAX_READS_PER_DAY,
    ReadFailed,
    clean_lines,
)

COST = Usage(10_000, 0, 0, 0, "claude-sonnet-5-5")  # $0.02


class Reader:
    def __init__(self, answer: list[str] | None | ReadFailed) -> None:
        self.answer = answer
        self.seen: list[tuple[Code, str, str]] = []

    async def __call__(
        self, language: Code, data: str, media_type: str
    ) -> tuple[list[str] | None, Usage]:
        self.seen.append((language, data, media_type))
        if isinstance(self.answer, ReadFailed):
            raise self.answer
        return self.answer, COST


def client(reader: Reader | None) -> tuple[TestClient, Any]:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, ENTRIES, NOW)
    engine = Engine(conn, ScriptedModel(IN_RANGE).ask_for, None, lambda: NOW, random.Random(1))
    return started(create_app(engine, "open sesame", read_photo=reader)), conn


def read(c: TestClient, **over: Any) -> Any:
    body = {"language": "pl", "image": "aGVsbG8=", "media_type": "image/jpeg", **over}
    return c.post("/api/photos/read", json=body, headers=AUTH)


def cost_rows(conn: Any) -> list[tuple[str, str]]:
    return [tuple(r) for r in conn.execute("SELECT feature, language FROM call_costs")]


def test_lines_are_one_each_and_none_empty() -> None:
    assert clean_lines(["  Zupa   dnia ", "", 3, "Kompot 9 zł"]) == ["Zupa dnia", "Kompot 9 zł"]
    assert clean_lines("Zupa") == []
    assert len(clean_lines(["x"] * (MAX_LINES + 5))) == MAX_LINES
    assert clean_lines(["y" * 1000]) == ["y" * MAX_LINE_CHARS]


def test_the_photos_lines_come_back_and_only_the_cost_is_kept() -> None:
    reader = Reader(["Zupa dnia", "Pierogi ruskie 32 zł"])
    c, conn = client(reader)
    got = read(c)
    assert got.status_code == 200
    assert got.json() == {"lines": ["Zupa dnia", "Pierogi ruskie 32 zł"], "cost_usd": 0.02}
    assert reader.seen == [("pl", "aGVsbG8=", "image/jpeg")]
    assert cost_rows(conn) == [("photo", "pl")]
    assert c.post("/api/photos/read", json={}).status_code == 401


def test_a_photo_with_no_text_or_a_failed_call_says_why() -> None:
    c, _ = client(Reader(None))
    none = read(c)
    assert none.status_code == 422 and "Polish" in none.json()["detail"]
    c, conn = client(Reader(ReadFailed("Claude didn't answer. Try again in a moment.", COST)))
    failed = read(c)
    assert failed.status_code == 503 and "didn't answer" in failed.json()["detail"]
    assert cost_rows(conn) == [("photo", "pl")]
    c, _ = client(None)
    off = read(c)
    assert off.status_code == 503 and "ANTHROPIC_API_KEY" in off.json()["detail"]
    c, _ = client(Reader(["x"]))
    assert read(c, media_type="application/pdf").status_code == 422


def test_reads_are_capped_a_day() -> None:
    c, _ = client(Reader(["Zupa"]))
    for _ in range(MAX_READS_PER_DAY):
        assert read(c).status_code == 200
    over = read(c)
    assert over.status_code == 429 and str(MAX_READS_PER_DAY) in over.json()["detail"]
