import json
import random
from datetime import datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from scripted import ENTRIES, IN_RANGE, ScriptedModel
from test_app import AUTH, NOW, started
from test_generator import FakeClient, finish, response

from franki_reader import store
from franki_reader.app import create_app
from franki_reader.engine import Engine
from franki_reader.generator import MODEL, Usage
from franki_reader.wanikani_senses import (
    Senses,
    SensesFailed,
    Sentence,
    Word,
    check,
    claude_senses,
    request_message,
)

COST = Usage(1_000_000, 0, 0, 0, MODEL)
MOON = Word(
    2542,
    "月",
    ["moon", "month"],
    [
        Sentence("月がきれいだ。", "The moon is pretty."),
        Sentence("来月行きます。", "I'll go next month."),
    ],
)
RETURN = Word(9, "帰る", ["to return", "to go back"], [Sentence("家に帰る。", "I go home.")])
BODY = {
    "words": [
        {
            "id": 2542,
            "characters": "月",
            "glosses": ["moon", "month"],
            "sentences": [
                {"ja": "月がきれいだ。", "en": "The moon is pretty."},
                {"ja": "来月行きます。", "en": "I'll go next month."},
            ],
        }
    ]
}


def sense(meaning: str, sentence: int = 0, label: str = "") -> dict[str, Any]:
    return {"meaning": meaning, "sentence": sentence, "label": label}


TWO = [sense("moon", 1, "moon"), sense("month", 2, "month")]


def client(sort: Any = None) -> tuple[TestClient, Any]:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, ENTRIES, NOW)
    engine = Engine(
        conn,
        ScriptedModel(IN_RANGE).ask_for,
        None,
        lambda: datetime(2026, 11, 24, 9),
        random.Random(1),
    )
    return started(create_app(engine, "open sesame", None, sort_senses=sort)), conn


def costs(conn: Any) -> list[tuple[str, str]]:
    return [tuple(r) for r in conn.execute("SELECT feature, language FROM call_costs")]


def test_the_message_numbers_words_glosses_and_sentences_from_one() -> None:
    text = request_message([RETURN, MOON])
    assert "1. 帰る" in text and "2. 月" in text
    assert "gloss 2: month" in text
    assert "sentence 2: 来月行きます。 (I'll go next month.)" in text


def test_a_passing_answer_comes_back_with_indexes_from_zero() -> None:
    answer = {
        "words": [{"id": 1, "senses": [sense("moon", 1, " Moon "), sense("month", 2, "month")]}]
    }
    assert check(answer, [MOON]) == [Senses(2542, ["moon", "month"], [0, 1], ["moon", "month"])]


def test_one_sense_needs_no_sentence_or_label() -> None:
    answer = {"words": [{"id": 1, "senses": [sense(" to  return; to go back ")]}]}
    assert check(answer, [RETURN]) == [Senses(9, ["to return; to go back"], [], [])]


@pytest.mark.parametrize(
    "senses",
    [
        [],
        [sense("")],
        [sense("1. moon")],
        [sense("moon/month")],
        [sense("x" * 61)],
        [sense("moon", 1, "moon"), sense("moon", 2, "month")],  # the same line twice
        [sense("moon", 1, "moon"), sense("month", 1, "month")],  # both senses on one sentence
        [sense("moon", 1, "moon"), sense("month", 3, "month")],  # no sentence 3
        [sense("moon", 1, "moon"), sense("month", 2, "")],
        [sense("moon", 1, "moon"), sense("month", 2, "a label far too long to show on a card")],
        [sense("moon", 1, "moon"), "junk"],
        [sense("a"), sense("b"), sense("c"), sense("d")],
    ],
)
def test_an_answer_that_does_not_fit_the_word_leaves_it_out(senses: list[Any]) -> None:
    assert check({"words": [{"id": 1, "senses": senses}]}, [MOON]) == []


def test_unknown_or_repeated_words_are_dropped_and_the_order_asked_is_kept() -> None:
    answer = {
        "words": [
            {"id": 2, "senses": TWO},
            {"id": 2, "senses": [sense("later")]},
            {"id": 7, "senses": TWO},
            "junk",
        ]
    }
    assert [s.id for s in check(answer, [RETURN, MOON])] == [2542]
    assert check(answer, [RETURN, MOON])[0].meanings == ["moon", "month"]
    assert check({"words": "no"}, [MOON]) == []


def test_asks_the_writing_model_with_the_schema() -> None:
    reply = {"words": [{"id": 1, "senses": TWO}]}
    fake = FakeClient(response("end_turn", json.dumps(reply)))
    senses, used = finish(claude_senses(fake)([MOON]))  # type: ignore[arg-type]
    assert [s.id for s in senses] == [2542]
    assert used.cost_usd() > 0
    assert fake.calls[0]["model"] == MODEL
    assert fake.calls[0]["output_config"]["format"]["type"] == "json_schema"


def test_no_words_makes_no_call() -> None:
    fake = FakeClient(response("end_turn", "{}"))
    assert finish(claude_senses(fake)([])) == ([], Usage())  # type: ignore[arg-type]
    assert fake.calls == []


@pytest.mark.parametrize(
    "stop,text",
    [
        ("refusal", "{}"),
        ("max_tokens", "{}"),
        ("end_turn", None),
        ("end_turn", "no"),
        ("end_turn", "[]"),
    ],
)
def test_an_answer_that_cannot_be_used_fails_with_what_it_cost(stop: str, text: str | None) -> None:
    with pytest.raises(SensesFailed) as e:
        finish(claude_senses(FakeClient(response(stop, text)))([MOON]))  # type: ignore[arg-type]
    assert e.value.usage.cost_usd() > 0


def test_the_route_returns_the_senses_and_keeps_the_cost() -> None:
    seen: list[list[Word]] = []

    async def sort(words: list[Word]) -> tuple[list[Senses], Usage]:
        seen.append(words)
        return [Senses(2542, ["moon", "month"], [0, 1], ["moon", "month"])], COST

    c, conn = client(sort)
    answer = c.post("/api/wanikani-meanings", json=BODY, headers=AUTH)
    assert answer.status_code == 200
    assert answer.json() == {
        "words": [
            {
                "id": 2542,
                "meanings": ["moon", "month"],
                "sentences": [0, 1],
                "labels": ["moon", "month"],
            }
        ]
    }
    assert seen[0] == [MOON]
    assert costs(conn) == [("wanikani_senses", "ja")]


def test_a_word_with_no_gloss_is_refused() -> None:
    c, _ = client(None)
    body = {"words": [{**BODY["words"][0], "glosses": []}]}
    assert c.post("/api/wanikani-meanings", json=body, headers=AUTH).status_code == 422


def test_a_failed_call_that_was_billed_is_kept_and_503() -> None:
    async def sort(words: list[Word]) -> tuple[list[Senses], Usage]:
        raise SensesFailed("Claude didn't write the meanings.", COST)

    c, conn = client(sort)
    answer = c.post("/api/wanikani-meanings", json=BODY, headers=AUTH)
    assert answer.status_code == 503
    assert answer.json()["detail"] == "Claude didn't write the meanings."
    assert costs(conn) == [("wanikani_senses", "ja")]


def test_without_claude_it_says_how_to_turn_it_on() -> None:
    c, _ = client(None)
    answer = c.post("/api/wanikani-meanings", json=BODY, headers=AUTH)
    assert answer.status_code == 503
    assert "ANTHROPIC_API_KEY" in answer.json()["detail"]
