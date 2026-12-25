"""A course language's grammar follows its grammar cards (store.from_cards): the owner never has to
set a point, and a choice they did make holds only until the point's card is started."""

import asyncio
import random
from datetime import datetime
from typing import Any

from fastapi.testclient import TestClient
from scripted import ENTRIES
from test_generator import MANGO, ScriptedModel, draft, run

from franki_reader import grammar, store
from franki_reader.app import create_app
from franki_reader.engine import Engine
from franki_reader.explain import ExplainRequest
from franki_reader.generator import TextRequest, Usage
from franki_reader.lexicon import Entry, GrammarCardStage

NOW = datetime(2026, 12, 5, 9, 0)
AUTH = {"Authorization": "Bearer p"}


def conn() -> Any:
    return store.connect(":memory:")


def test_a_settled_card_is_know_it_one_being_learned_is_practiced_and_a_new_one_says_nothing() -> (
    None
):
    c = conn()
    store.save_card_grammar(
        c, "th", {"th.yes_no": "settled", "th.ever": "learning", "th.because": "new"}
    )
    choices = store.load_grammar(c)
    assert choices["th.yes_no"] == "normal"
    assert choices["th.ever"] == "practice"
    assert "th.because" not in choices
    # A card being learned overrides the catalog's Know it default.
    store.save_card_grammar(c, "th", {"th.particles": "learning"})
    assert store.load_grammar(c)["th.particles"] == "practice"
    assert store.load_grammar(c)["th.to_be"] == "normal"  # no card: the catalog's default


def test_cards_being_learned_are_practiced_earliest_in_the_course_first_up_to_the_limit() -> None:
    c = conn()
    learning: dict[str, GrammarCardStage] = {
        pid: "learning" for pid in ("th.because", "th.ever", "th.yes_no")
    }
    store.save_card_grammar(c, "th", learning)
    practiced = sorted(p for p, s in store.load_grammar(c).items() if s == "practice")
    assert len(practiced) == grammar.MAX_PRACTICE == 2
    assert practiced == ["th.ever", "th.yes_no"]  # levels 31 and 4, before th.because's 44
    # A point practiced by hand takes one of the places.
    store.set_grammar_many(c, {"th.if": "practice"}, NOW)
    choices = store.load_grammar(c)
    assert sorted(p for p, s in choices.items() if s == "practice") == ["th.if", "th.yes_no"]


def test_a_choice_holds_only_until_the_points_card_is_started() -> None:
    c = conn()
    store.save_card_grammar(c, "th", {"th.ever": "new"})
    store.set_grammar_many(c, {"th.ever": "normal", "th.if": "avoid"}, NOW)
    store.save_card_grammar(c, "th", {"th.ever": "new"})  # read again, nothing new
    assert store.load_grammar(c)["th.ever"] == "normal"

    store.save_card_grammar(c, "th", {"th.ever": "learning"})  # started: the card decides again
    assert store.load_grammar(c)["th.ever"] == "practice"
    # From then on only the card decides, though it hasn't moved since the choice was made.
    store.set_grammar_many(c, {"th.ever": "normal"}, NOW)
    store.save_card_grammar(c, "th", {"th.ever": "learning"})
    assert store.load_grammar(c)["th.ever"] == "practice"
    store.save_card_grammar(c, "th", {"th.ever": "settled"})
    assert store.load_grammar(c)["th.ever"] == "normal"
    # A point with no card keeps the owner's choice.
    assert store.load_grammar(c)["th.if"] == "avoid"


def test_a_choice_made_before_the_cards_were_read_gives_way_once_its_card_is_started() -> None:
    c = conn()
    store.set_grammar_many(c, {"th.ever": "avoid", "th.if": "normal"}, NOW)
    store.save_card_grammar(c, "th", {"th.ever": "settled", "th.if": "new"})
    choices = store.load_grammar(c)
    assert choices["th.ever"] == "normal"
    assert choices["th.if"] == "normal"  # a card not started yet doesn't overrule the owner


def test_reading_one_language_keeps_the_others_cards() -> None:
    c = conn()
    store.save_card_grammar(c, "th", {"th.ever": "settled"})
    store.save_card_grammar(c, "pl", {"pl.czy": "learning"})
    assert store.card_grammar(c) == {"th.ever": "settled", "pl.czy": "learning"}
    assert store.follows_cards(c, "th") and store.follows_cards(c, "pl")
    assert not store.follows_cards(c, "es")


def engine(c: Any) -> Engine:
    return Engine(c, None, None, lambda: NOW, random.Random(1))


def test_rotation_and_the_dials_suggestion_leave_a_language_that_follows_its_cards_alone() -> None:
    c = conn()
    store.save_settings(c, store.Settings(language="th"))
    e = engine(c)
    store.set_grammar_many(c, {"th.ever": "practice"}, NOW)
    store.save_card_grammar(c, "th", {"th.yes_no": "settled"})
    assert e.rotate_grammar("th") == []
    with TestClient(create_app(e, "p")) as client:
        body = client.get("/api/grammar", headers=AUTH).json()
    assert body["stretch"]["next"] is None
    assert {p["id"]: p["state"] for p in body["points"]}["th.yes_no"] == "normal"


def test_a_deck_read_saves_its_grammar_cards() -> None:
    c = conn()
    asked: list[str] = []

    async def read(language: Any) -> list[Entry]:
        return list(ENTRIES)

    def cards(code: str) -> dict[str, GrammarCardStage] | None:
        asked.append(code)
        return {"th.ever": "settled"} if code == "th" else None

    e = Engine(c, None, read, lambda: NOW, random.Random(1), grammar_cards=cards)
    asyncio.run(e.refresh_lexicon("th", force=True))
    assert asked == ["th"]
    assert store.card_grammar(c) == {"th.ever": "settled"}
    asyncio.run(e.refresh_lexicon("th"))  # today's snapshot is fresh: no read, nothing saved again
    assert asked == ["th"]


def test_a_point_with_a_card_says_so_and_cant_be_set() -> None:
    c = conn()
    store.save_settings(c, store.Settings(language="th"))
    store.save_card_grammar(c, "th", {"th.yes_no": "settled"})
    with TestClient(create_app(engine(c), "p")) as client:
        points = {p["id"]: p for p in client.get("/api/grammar", headers=AUTH).json()["points"]}
        assert points["th.yes_no"]["has_card"] and not points["th.ever"]["has_card"]
        choices = client.get("/api/grammar/choices", headers=AUTH).json()
        assert choices["cards"] == {"th.yes_no": "settled"}
        assert points["th.yes_no"]["card"] == "settled" and points["th.ever"]["card"] is None
        assert client.get("/api/grammar/th.yes_no", headers=AUTH).json()["has_card"] is True

        for state in ("practice", "normal", "avoid"):  # as an app from before this offers
            answer = client.put("/api/grammar/th.yes_no", json={"state": state}, headers=AUTH)
            assert answer.status_code == 409
            assert "follows its grammar card" in answer.json()["detail"]
        assert client.put("/api/grammar/th.ever", json={"state": "avoid"}, headers=AUTH).is_success
        assert store.load_grammar(c)["th.ever"] == "avoid"

        store.set_grammar_many(c, {"th.yes_no": "avoid"}, NOW)  # one made before its card was read
        client.put("/api/grammar/th.yes_no", json={"state": "unset"}, headers=AUTH)
        assert store.load_grammar(c)["th.yes_no"] == "normal"  # the card speaks again


def test_the_reader_is_told_how_far_each_points_card_has_come() -> None:
    async def explain(request: ExplainRequest) -> tuple[list[dict[str, str]], Usage]:
        return [{"phrase": "ฉัน", "note": "I."}], Usage(0, 0, 0, 0, "claude-sonnet-5-5")

    c = conn()
    store.save_snapshot(c, ENTRIES, NOW)
    asks = draft(
        "ฉัน|อยาก|กิน|*ข้าวเหนียวมะม่วง*|ไหม",
        *["ฉัน|อยาก|กิน|*ข้าวเหนียวมะม่วง*|ครับ"] * 5,
        glosses={"ไหม": "yes or no question"},
    )
    generated = run(ScriptedModel(asks, asks, asks), TextRequest("food", (MANGO,)))
    topic = store.add_topic(c, "food", NOW)
    text_id = store.save_text(c, topic.id, generated, [], 0.95, NOW)
    # Three being learned: the last in the course is past the two practiced at once, so not set.
    learning: dict[str, GrammarCardStage] = {
        pid: "learning" for pid in ("th.yes_no", "th.negation", "th.want")
    }
    store.save_card_grammar(c, "th", learning)
    with TestClient(create_app(engine(c), "p", explain=explain)) as client:
        text = client.get(f"/api/texts/{text_id}", headers=AUTH).json()
        line = client.post(f"/api/texts/{text_id}/lines/0/explain", json={}, headers=AUTH).json()
    assert {g["id"]: g["card"] for g in line["grammar"]} == {
        "th.yes_no": "learning",
        "th.want": "learning",
    }
    assert all(g["card"] == learning.get(g["id"]) for g in text["grammar"])
