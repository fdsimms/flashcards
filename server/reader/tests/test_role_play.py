"""The places Claude writes for a role-play, and the drawings made for them (role_play.py)."""

import asyncio
from pathlib import Path
from typing import Any, get_args

import pytest
from franki_speech.icons import drawing_of
from test_app import AUTH, NOW
from test_situations import client

from franki_reader import role_play, store
from franki_reader.card_pictures import Word
from franki_reader.generator import Usage
from franki_reader.role_play import (
    KEPT,
    MAX_GOAL,
    SCHEMA,
    clean_place,
    keep_drawings,
    kept_drawings,
    write_place,
)
from franki_reader.situations import SituationFailed

COST = Usage(100, 50, 0, 0)
LEAF = "#56a04c~2.4 M10,10 L90,10 L50,90 Z"
FERRY: dict[str, Any] = {
    "title": "At the ferry pier",
    "you": "a traveler",
    "who": "The ticket seller",
    "goals": ["Find out when the next boat is", "Buy two tickets", "Ask where to put your bags"],
    "facts": ["The nine o'clock boat is full.", "The next one is at ten thirty."],
    "mood": "talking",
    "sky": "day",
    "ground": "sea",
    "lights": False,
    "front": "counter",
    "wears": {
        "top": "shirt",
        "color": "blue",
        "over": "badge",
        "over_color": "white",
        "head": "cap",
        "head_color": "red",
    },
    "behind": [
        {
            "drawing": "ferry",
            "what": "a small white ferry, from the side",
            "where": "left",
            "size": "large",
        },
        {"drawing": "sign", "what": "", "where": "far right", "size": "medium"},
    ],
    "table": [{"drawing": "ticket", "what": ""}, {"drawing": "clock", "what": ""}],
}


def test_every_drawing_offered_is_one_there_is() -> None:
    missing = [n for n in role_play.STANDS if drawing_of(n) is None]
    assert missing == []


def test_a_place_comes_with_the_drawings_there_are_and_the_ones_to_make() -> None:
    got = clean_place(FERRY, {})
    assert got is not None
    assert got["goals"] == FERRY["goals"]
    assert set(got["drawings"]) == {"sign", "ticket", "clock"}
    assert got["to_draw"] == [{"name": "ferry", "what": "a small white ferry, from the side"}]
    assert got["stage"]["behind"][0] == {"drawing": "ferry", "where": "left", "size": "large"}
    assert got["stage"]["table"] == ["ticket", "clock"]
    assert got["made"] == []


def test_a_drawing_made_before_is_used_again() -> None:
    got = clean_place(FERRY, {"ferry": LEAF})
    assert got is not None
    assert got["drawings"]["ferry"] == LEAF and got["made"] == ["ferry"] and got["to_draw"] == []


def test_a_part_the_app_does_not_draw_falls_back_and_a_second_thing_in_one_spot_is_left_out() -> (
    None
):
    spot = {"what": "", "where": "left", "size": "huge"}
    got = clean_place(
        {
            **FERRY,
            "sky": "sunset",
            "wears": "a gown",
            "behind": [{"drawing": "tree", **spot}, {"drawing": "house", **spot}, "nothing"],
        },
        {},
    )
    assert got is not None
    assert got["stage"]["sky"] == "day" and got["stage"]["wears"]["top"] == "shirt"
    assert got["stage"]["behind"] == [{"drawing": "tree", "where": "left", "size": "medium"}]


def test_a_drawing_with_its_own_background_is_drawn_anew_and_a_car_has_nothing_on_a_table() -> None:
    thing = {"drawing": "beach", "what": "", "where": "left", "size": "large"}
    got = clean_place({**FERRY, "front": "car", "behind": [thing]}, {})
    assert got is not None
    assert got["to_draw"] == [{"name": "beach", "what": "beach"}]
    assert got["stage"]["table"] == []


def test_a_sky_goes_with_what_is_under_it() -> None:
    for ground, sky, got_sky in (("floor", "day", "wall"), ("sand", "green", "day")):
        got = clean_place({**FERRY, "ground": ground, "sky": sky}, {})
        assert got is not None and got["stage"]["sky"] == got_sky


def test_only_so_many_are_drawn_for_one_place() -> None:
    new = [{"drawing": f"new-{n}", "what": "a thing"} for n in range(3)]
    behind = [
        {**t, "drawing": f"b-{t['drawing']}", "where": w, "size": "small"}
        for t, w in zip(new, get_args(role_play.Where), strict=False)
    ]
    got = clean_place({**FERRY, "behind": behind, "table": new}, {})
    assert got is not None
    assert len(got["to_draw"]) == role_play.MAX_NEW and got["stage"]["table"] == []


@pytest.mark.parametrize(
    "wrong",
    [
        {"goals": ["Buy a ticket"]},
        {"goals": ["Buy a ticket", "Say goodbye", "x" * (MAX_GOAL + 1)]},
        {"title": ""},
        {"who": None},
    ],
)
def test_a_place_that_does_not_fit_is_asked_for_once_more(wrong: dict[str, Any]) -> None:
    asked: list[str] = []
    answers = [{**FERRY, **wrong}, FERRY]

    async def ask(
        language: str, place: str, words: int, kept: list[str], feedback: str
    ) -> tuple[dict[str, Any], Usage]:
        asked.append(feedback)
        return answers[len(asked) - 1], COST

    got, used = asyncio.run(write_place(ask, "th", "a ferry", 300, {}))
    assert got["title"] == FERRY["title"] and used == COST + COST
    assert asked[0] == "" and str(MAX_GOAL) in asked[1]


def test_one_that_never_fits_fails_with_what_it_cost() -> None:
    async def ask(*_: Any) -> tuple[dict[str, Any], Usage]:
        return {}, COST

    with pytest.raises(SituationFailed) as e:
        asyncio.run(write_place(ask, "th", "a ferry", 300, {}))
    assert e.value.usage == COST + COST


def test_the_prompt_names_what_was_drawn_before_and_every_part_is_in_the_schema() -> None:
    text = role_play.system("th", 342, ["ferry", "palm"])
    assert "drawn for earlier places: ferry, palm" in text and "about 300 words of Thai" in text
    assert "earlier places" not in role_play.system("th", 342, [])
    assert SCHEMA["properties"]["front"]["enum"] == list(get_args(role_play.Front))


def test_only_the_newest_drawings_are_kept() -> None:
    conn = store.connect(":memory:")
    keep_drawings(conn, {f"n{i}": LEAF for i in range(KEPT + 5)}, NOW)
    assert len(kept_drawings(conn)) == KEPT


# ==== The API ====


def test_a_place_its_drawings_and_one_that_looks_wrong(tmp_path: Path) -> None:
    places: list[tuple[str, int, list[str]]] = []
    drawn: list[list[Word]] = []

    async def place(
        language: str, where: str, words: int, kept: list[str], feedback: str
    ) -> tuple[dict[str, Any], Usage]:
        places.append((where, words, kept))
        return FERRY, COST

    async def draw(language: str, words: list[Word]) -> tuple[list[str], Usage | None]:
        drawn.append(words)
        return [LEAF if w.spelling == "ferry" else "" for w in words], COST

    app = client(write_place=place, draw_things=draw)
    asked = {"language": "th", "place": " a ferry  pier "}
    first = app.post("/api/situations/place", json=asked, headers=AUTH).json()
    assert places[0][0] == "a ferry pier" and places[0][1] > 0 and places[0][2] == []
    assert [t["name"] for t in first["to_draw"]] == ["ferry"]
    ready = first["ready"]
    assert ready["line"] == "".join(w["text"] for w in ready["words"]) and ready["audio"] is None

    things = {"language": "th", "things": [*first["to_draw"], {"name": "raft", "what": "a raft"}]}
    url = "/api/situations/place/drawings"
    assert app.post(url, json=things, headers=AUTH).json() == {"drawings": {"ferry": LEAF}}
    assert "a small white ferry" in drawn[0][0].meaning
    # What's there already isn't drawn again.
    app.post(url, json=things, headers=AUTH)
    assert [w.spelling for w in drawn[1]] == ["raft"]

    again = app.post("/api/situations/place", json=asked, headers=AUTH).json()
    assert places[1][2] == ["ferry"] and again["made"] == ["ferry"]
    assert app.delete(f"{url}/ferry", headers=AUTH).status_code == 204
    assert app.delete(f"{url}/ferry", headers=AUTH).status_code == 204
    app.post("/api/situations/place", json=asked, headers=AUTH)
    assert places[2][2] == []


def test_without_claude_there_is_no_place_and_nothing_is_drawn() -> None:
    app = client()
    asked = {"language": "th", "place": "a ferry"}
    assert app.post("/api/situations/place", json=asked, headers=AUTH).status_code == 503
    things = {"language": "th", "things": [{"name": "raft", "what": "a raft"}]}
    got = app.post("/api/situations/place/drawings", json=things, headers=AUTH)
    assert got.json() == {"drawings": {}}
