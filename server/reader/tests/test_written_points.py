import asyncio
import random
from collections.abc import Iterator
from datetime import datetime
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from franki_reader import grammar, store, written_points
from franki_reader.app import create_app
from franki_reader.coverage import Lexicon
from franki_reader.engine import Engine
from franki_reader.generator import Usage
from franki_reader.grammar import FinderSpec, finder_from_spec
from franki_reader.lexicon import Entry
from franki_reader.written_points import check_point, needs_point, request_message

NOW = datetime(2026, 11, 25, 9, 0)
AUTH = {"Authorization": "Bearer open sesame"}
WORDS = [
    "แม่",
    "ให้",
    "ค่อย",
    "แล้ว",
    "ฉัน",
    "กิน",
    "ข้าว",
    "เขา",
    "ไป",
    "ตลาด",
    "ของ",
    "จะ",
    "นอน",
    "ครู",
    "อ่าน",
]
ENTRIES = [Entry(i, w, w, "mature") for i, w in enumerate(WORDS, 1)]


@pytest.fixture(autouse=True)
def forget_written_points() -> Iterator[None]:
    """POINTS is the process's: take out what a test registered."""
    yield
    for pid in [p.id for p in grammar.POINTS.values() if p.written]:
        grammar.unregister(pid)


def ex(line: str) -> dict[str, Any]:
    return {"line": line, "english": "An example.", "words": ["ค่อย"]}


# ค่อย after แล้ว: "and only then". The catalog has none, so a written point can add it.
THEN_EXAMPLES = [
    ex("ฉันกินข้าวแล้วค่อยนอน"),
    ex("แม่อ่านแล้วค่อยนอน"),
    ex("เขากินข้าวแล้วค่อยไปตลาด"),
    ex("ครูอ่านแล้วค่อยกินข้าว"),
]
THEN: dict[str, Any] = {
    "name": "ค่อย (and only then)",
    "note": "Doing one thing, then the next",
    "example": "กินแล้วค่อยไป, eat and then go",
    "explanation": '**ค่อย** before the second verb: **กินข้าวแล้วค่อยไป**, "eat, and then go".',
    "markers": ["ค่อย"],
    "not_these": ["ค่อยๆ"],
    "not_before": [],
    "not_after": [],
    "not_first": False,
    "examples": THEN_EXAMPLES,
    # ค่อยๆ, "slowly": a word that merely starts with ค่อย, ruled out by name.
    "lookalikes": [{"line": "เขาค่อยๆกินข้าว", "english": "He eats slowly."}],
}


def test_a_spec_finds_its_marker_and_skips_the_neighbors_that_rule_it_out() -> None:
    thai = finder_from_spec("th", FinderSpec(("ให้",), not_before=("ของ",)))
    assert thai(["แม่", "ให้", "ฉัน", "กิน"]) == [(1, 2)]
    assert thai(["เขา", "ให้", "ของ", "ฉัน"]) == []
    polish = finder_from_spec("pl", FinderSpec(("czy",), not_first=False, not_after=("albo",)))
    assert polish(["czy", "masz", "kota"]) == [(0, 1)]
    assert polish(["albo", "czy", "nie"]) == []
    phrase = finder_from_spec("nb", FinderSpec(("kommer til å",)))
    assert phrase(["jeg", "kommer", "til", "å", "reise"]) == [(1, 4)]


def test_a_point_is_kept_when_its_finder_finds_its_examples_and_not_its_lookalikes() -> None:
    data, why = check_point(THEN, Lexicon(WORDS), "th", "th.c1", 11)
    assert data is not None, why
    assert data["level"] == 11 and data["word_named"] and data["spec"]["markers"] == ["ค่อย"]


def test_a_point_is_dropped_when_it_finds_a_lookalike_too_few_examples_or_repeats_a_point() -> None:
    checker = Lexicon(WORDS)
    fires = {**THEN, "not_these": []}
    assert check_point(fires, checker, "th", "th.c1", 11) == (
        None,
        "its finder fires on a look-alike line",
    )
    few = {**THEN, "examples": THEN_EXAMPLES[:2]}
    assert check_point(few, checker, "th", "th.c1", 11)[1].startswith("too few examples")
    will = {
        **THEN,
        "markers": ["จะ"],
        "lookalikes": [],
        "examples": [
            {"line": line, "english": "x", "words": ["จะ"]}
            for line in ("แม่จะกินข้าว", "เขาจะไปตลาด", "ฉันจะนอน", "ครูจะอ่าน")
        ],
    }
    assert check_point(will, checker, "th", "th.c1", 11) == (None, "the same as th.future")


def test_a_point_isnt_the_same_as_case_or_aspect_found_elsewhere_in_its_lines() -> None:
    # Every one of these lines has an accusative (книгу, газету) and a perfective verb, but on
    # other words than хотя, so the point is new.
    from franki_reader.lexicon import lexicon_from

    lines = [
        "Я взял книгу, хотя прочитал её.",
        "Он купил газету, хотя опоздал на поезд.",
        "Мы открыли окно, хотя пошёл снег.",
    ]
    although = {
        **THEN,
        "name": "хотя (although)",
        "note": "Saying something that didn't stop the rest",
        "example": "хотя прочитал, although I read it",
        "explanation": "**Хотя** says what might have stopped it, and didn't.",
        "markers": ["хотя"],
        "not_before": [],
        "examples": [{"line": line, "english": "x", "words": ["хотя"]} for line in lines],
        "lookalikes": [],
    }
    checker = lexicon_from(
        [
            Entry(i, w, w, "mature")
            for i, w in enumerate(" ".join(lines).replace(",", "").replace(".", "").split(), 1)
        ],
        "ru",
    )
    data, why = check_point(although, checker, "ru", "ru.c1", 14)
    assert data is not None, why


def test_only_a_language_short_of_points_to_learn_needs_one_and_never_japanese() -> None:
    thai = [p.id for p in grammar.points_for("th")]
    known = {pid: "normal" for pid in thai[1:]}
    assert needs_point("th", known)  # one left
    assert not needs_point("th", {pid: "normal" for pid in thai[3:]})
    assert not needs_point("ja", {p.id: "normal" for p in grammar.points_for("ja")})
    assert "เคย (have ever)" in request_message("th") and "like เคย" in request_message("th")


def _writer(answer: dict[str, Any]) -> written_points.WritePoint:
    async def write(
        entries: list[Entry], language: str, message: str
    ) -> tuple[dict[str, Any], Usage]:
        return answer, Usage()

    return write


def _engine(write: written_points.WritePoint | None = None, path: str = ":memory:") -> Engine:
    conn = store.connect(path)
    store.save_snapshot(conn, ENTRIES, NOW)
    return Engine(conn, None, None, lambda: NOW, random.Random(1), write_point=write)


def test_a_kept_point_is_registered_beside_the_catalog_and_after_a_restart(tmp_path: Path) -> None:
    path = str(tmp_path / "reader.db")
    e = _engine(path=path)
    point = asyncio.run(written_points.write_point(e.conn, e.snapshot, _writer(THEN), "th", NOW))
    assert point is not None and point.id == "th.c1" and point.written
    assert grammar.POINTS["th.c1"].name == "ค่อย (and only then)"
    assert "th.c1" in [p.id for p in grammar.points_for("th")]

    grammar.unregister("th.c1")
    store.connect(path)
    assert grammar.POINTS["th.c1"].find(["แม่", "อ่าน", "แล้ว", "ค่อย", "นอน"]) == [(3, 4)]


def test_a_language_running_short_gets_one_point_a_day_while_text_is_asked_for() -> None:
    e = _engine(_writer(THEN))
    thai = [p.id for p in grammar.points_for("th")]
    store.set_grammar_many(e.conn, {pid: "normal" for pid in thai[1:]}, NOW)

    async def ask_twice() -> None:
        e.rotate_grammar("th")
        while e._tasks:
            await asyncio.gather(*list(e._tasks))
        e.rotate_grammar("th")  # the day's write is spent
        while e._tasks:
            await asyncio.gather(*list(e._tasks))

    asyncio.run(ask_twice())
    assert [p.id for p in store.written_points(e.conn, "th")] == ["th.c1"]


def test_a_slot_left_empty_is_filled_once_a_point_is_written() -> None:
    e = _engine()
    swap = store.Rotation(0, "th", "th.ever", "", "", NOW, 8, 4, 9, 10, "dismissed")
    rid = store.add_rotation(e.conn, swap)
    thai = [p.id for p in grammar.points_for("th")]
    store.set_grammar_many(e.conn, {pid: "normal" for pid in thai}, NOW)
    e.rotate_grammar("th")
    assert store.get_rotation(e.conn, rid).started == ""  # type: ignore[union-attr]

    asyncio.run(written_points.write_point(e.conn, e.snapshot, _writer(THEN), "th", NOW))
    e.rotate_grammar("th")
    filled = store.get_rotation(e.conn, rid)
    assert filled is not None and (filled.started, filled.state) == ("th.c1", "new")
    assert store.load_grammar(e.conn)["th.c1"] == "practice"


def test_the_app_reads_the_written_points() -> None:
    e = _engine()
    asyncio.run(written_points.write_point(e.conn, e.snapshot, _writer(THEN), "th", NOW))
    with TestClient(create_app(e, "open sesame")) as c:
        [point] = c.get("/api/grammar/written", headers=AUTH).json()["points"]
    assert point["id"] == "th.c1" and point["explanation"] == THEN["explanation"]
    # After the catalog's 47 Thai points.
    assert point["word_named"] is True and point["level"] == 48
