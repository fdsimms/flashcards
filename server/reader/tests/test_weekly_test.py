"""The weekly test's questions Claude writes: checking them, when a week is written, and the route."""

import asyncio
import random
from datetime import datetime
from typing import Any

import pytest
from test_exposure import connect
from test_generator import FakeClient, finish, response
from test_grammar import ES

from franki_reader import store
from franki_reader.generator import Usage
from franki_reader.grammar import POINTS
from franki_reader.weekly_test import (
    MAX_TRIES,
    MIN_GAPS,
    RETRY_AFTER,
    WeekFailed,
    check_mistake,
    check_sentence,
    checked,
    claude_test,
    points_for_test,
    request_message,
    state_of,
    write_week,
)

NOW = datetime(2026, 12, 14, 9, 0)
WEEK = "2026-12-14"
PRETERITE = POINTS["es.preterite"]
BY_ID = {PRETERITE.id: PRETERITE}


def gap(**over: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "before": "Ayer ",
        "answer": "fuimos",
        "after": " al mercado con Ana.",
        "english": "Yesterday we went to the market with Ana.",
        "wrong": ["íbamos", "vamos", "iremos"],
        "point": "es.preterite",
    }
    return {**base, **over}


def plain(text: str) -> dict[str, Any]:
    return {
        "before": text,
        "answer": "",
        "after": "",
        "english": "Something.",
        "wrong": [],
        "point": "",
    }


def mistake(**over: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "before": "Ayer ",
        "wrong": "vamos",
        "right": "fuimos",
        "after": " al mercado con Ana.",
        "english": "Yesterday we went to the market with Ana.",
        "point": "es.preterite",
    }
    return {**base, **over}


def answer(**over: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "passage": {
            "title": "A day out",
            "sentences": [
                gap(),
                plain("Ayer fuimos al mercado."),
                gap(before="Hoy "),
                gap(before="Luego "),
            ],
        },
        "mistakes": [mistake(), mistake(before="Hoy ")],
    }
    return {**base, **over}


# ==== Checking ====


def test_keeps_a_gap_the_code_agrees_with_and_reads_a_sentence_with_none() -> None:
    kept = check_sentence(gap(), BY_ID, ES)
    assert kept is not None and kept.point == "es.preterite" and kept.answer == "fuimos"
    text = check_sentence(plain("Ayer fuimos al mercado."), BY_ID, ES)
    assert text is not None and text.point is None and text.before == "Ayer fuimos al mercado."


def test_a_gap_the_code_disagrees_with_is_filled_in_not_dropped() -> None:
    wrong = check_sentence(gap(answer="íbamos", wrong=["fuimos", "vamos", "iremos"]), BY_ID, ES)
    assert wrong is not None and wrong.point is None
    assert wrong.before == "Ayer íbamos al mercado con Ana." and wrong.answer == ""
    # A point the test didn't ask about is read as plain text too.
    other = check_sentence(gap(point="es.subjunctive"), BY_ID, ES)
    assert other is not None and other.point is None


def test_a_sentence_that_cant_be_read_is_none() -> None:
    assert check_sentence("nope", BY_ID, ES) is None
    assert check_sentence(gap(before="Ayer|"), BY_ID, ES) is None
    assert check_sentence(gap(english=" "), BY_ID, ES) is None


def test_a_passage_needs_enough_gaps_and_few_unknown_words() -> None:
    assert checked(answer(), (PRETERITE,), ES).passage is not None
    few = answer(passage={"title": "A day out", "sentences": [gap(), gap(before="Hoy ")]})
    assert MIN_GAPS > 2 and checked(few, (PRETERITE,), ES).passage is None
    unknown = answer(
        passage={
            "title": "A day out",
            "sentences": [
                gap(),
                gap(before="Hoy "),
                gap(before="Luego "),
                plain("Zarandajas embolsamos garlitos chirimbolos."),
            ],
        }
    )
    assert checked(unknown, (PRETERITE,), ES).passage is None
    broken = answer(passage={"title": "A day out", "sentences": [gap(), "nope", gap(), gap()]})
    assert checked(broken, (PRETERITE,), ES).passage is None


def test_keeps_a_mistake_the_code_agrees_with() -> None:
    kept = check_mistake(mistake(), BY_ID, ES)
    assert kept is not None and (kept.wrong, kept.right) == ("vamos", "fuimos")


def test_drops_a_mistake_the_code_disagrees_with() -> None:
    # The "right" word isn't the point.
    assert check_mistake(mistake(right="íbamos", wrong="vamos"), BY_ID, ES) is None
    # The "mistake" is the point too, so it isn't one.
    assert check_mistake(mistake(wrong="fue"), BY_ID, ES) is None
    assert check_mistake(mistake(wrong="Fuimos"), BY_ID, ES) is None
    assert check_mistake(mistake(after=" al zarandajas con embolsamos."), BY_ID, ES) is None
    assert check_mistake(mistake(point="es.nope"), BY_ID, ES) is None
    assert check_mistake(mistake(english="Yesterday — we went."), BY_ID, ES) is None
    assert check_mistake("nope", BY_ID, ES) is None


def test_an_answer_that_isnt_an_object_keeps_nothing() -> None:
    nothing = checked("nope", (PRETERITE,), ES)
    assert nothing.passage is None and nothing.mistakes == ()


def test_points_are_the_languages_own_known_ones() -> None:
    got = points_for_test("es", ["es.preterite", "th.ever", "es.nope", "es.preterite"])
    assert [p.id for p in got] == ["es.preterite"]


def test_the_request_names_the_points_and_how_to_write() -> None:
    spanish = request_message("es", (PRETERITE,))
    assert "Spanish" in spanish and "es.preterite" in spanish and "spaces included" in spanish
    assert "no spaces between words" in request_message("th", (POINTS["th.ever"],))
    assert "answers before seeing the English" in spanish


# ==== When a week is written ====


class Writer:
    def __init__(self, *answers: Any) -> None:
        self.answers = list(answers)
        self.calls: list[tuple[str, tuple[str, ...]]] = []

    async def __call__(self, entries: Any, language: Any, points: Any) -> tuple[Any, Usage]:
        self.calls.append((language, tuple(p.id for p in points)))
        got = self.answers.pop(0)
        if isinstance(got, Exception):
            raise got
        return got, Usage(1_000_000, 0, 0, 0, "claude-sonnet-5-5")


def run_week(conn: Any, writer: Writer, at: datetime = NOW, week: str = WEEK) -> None:
    asyncio.run(
        write_week(
            conn, lambda language: ([], ES), writer, "es", week, ["es.preterite"], lambda: at, set()
        )
    )


def test_a_week_is_written_once_and_kept() -> None:
    conn = connect()
    writer = Writer(answer())
    assert state_of(conn, "es", WEEK, NOW, True, set())[0] == "writing"
    run_week(conn, writer)
    run_week(conn, writer)
    assert writer.calls == [("es", ("es.preterite",))]
    state, questions = state_of(conn, "es", WEEK, NOW, True, set())
    assert state == "ready" and questions is not None
    assert questions["passage"]["title"] == "A day out"
    assert [s["point"] for s in questions["passage"]["sentences"]] == [
        "es.preterite",
        None,
        "es.preterite",
        "es.preterite",
    ]
    assert len(questions["mistakes"]) == 2
    # Another week, and another language, are their own.
    assert state_of(conn, "es", "2026-12-21", NOW, True, set())[0] == "writing"
    assert state_of(conn, "pl", WEEK, NOW, True, set())[0] == "writing"


def test_a_failed_week_waits_then_gives_up() -> None:
    conn = connect()
    writer = Writer(*[WeekFailed("No questions (refusal)", Usage(0, 1000, 0, 0, "m"))] * MAX_TRIES)
    run_week(conn, writer)
    assert state_of(conn, "es", WEEK, NOW, True, set())[0] == "failed"
    run_week(conn, writer)  # too soon: not tried
    assert len(writer.calls) == 1
    at = NOW
    for _ in range(MAX_TRIES - 1):
        at += RETRY_AFTER
        assert state_of(conn, "es", WEEK, at, True, set())[0] == "writing"
        run_week(conn, writer, at)
    assert len(writer.calls) == MAX_TRIES
    assert state_of(conn, "es", WEEK, at + RETRY_AFTER * 5, True, set())[0] == "failed"


def test_an_answer_with_nothing_that_passes_counts_as_a_try() -> None:
    conn = connect()
    run_week(conn, Writer({"passage": None, "mistakes": []}))
    kept = store.weekly_test(conn, "es", WEEK)
    assert kept is not None and kept.questions is None and kept.tries == 1


def test_states_without_claude_or_while_writing() -> None:
    conn = connect()
    assert state_of(conn, "es", WEEK, NOW, False, set())[0] == "off"
    assert state_of(conn, "es", WEEK, NOW, True, {("es", WEEK)})[0] == "writing"
    # A week already being written isn't written twice.
    writer = Writer(answer())
    asyncio.run(
        write_week(
            conn,
            lambda language: ([], ES),
            writer,
            "es",
            WEEK,
            ["es.preterite"],
            lambda: NOW,
            {("es", WEEK)},
        )
    )
    assert writer.calls == []


@pytest.mark.parametrize(
    ("stop_reason", "text"),
    [("refusal", None), ("end_turn", "not json"), ("max_tokens", '{"passage": ')],
)
def test_claude_test_keeps_the_usage_of_an_answer_it_cant_use(
    stop_reason: str, text: str | None
) -> None:
    write = claude_test(FakeClient(response(stop_reason, text)))  # type: ignore[arg-type]
    with pytest.raises(WeekFailed) as failed:
        finish(write([], "es", (PRETERITE,)))
    assert failed.value.usage.output_tokens == 900


# ==== Through the API ====


def api_client(writer: Writer | None) -> tuple[Any, Any]:
    from fastapi.testclient import TestClient

    from franki_reader.app import create_app
    from franki_reader.engine import Engine

    conn = connect()
    engine = Engine(conn, None, None, lambda: NOW, random.Random(1))
    return TestClient(create_app(engine, "p", write_weekly_test=writer)), conn


AUTH = {"Authorization": "Bearer p"}
BODY = {"language": "es", "week": WEEK, "points": ["es.preterite"]}


def test_the_route_writes_in_the_background_then_answers_from_the_week() -> None:
    writer = Writer(answer())
    c, _ = api_client(writer)
    first = c.post("/api/weekly-test", json=BODY, headers=AUTH)
    assert first.status_code == 200 and first.json()["state"] == "writing"
    second = c.post("/api/weekly-test", json=BODY, headers=AUTH).json()
    assert second["state"] == "ready" and second["passage"]["title"] == "A day out"
    assert second["mistakes"][0] == {
        "before": "Ayer ",
        "wrong": "vamos",
        "right": "fuimos",
        "after": " al mercado con Ana.",
        "english": "Yesterday we went to the market with Ana.",
        "point": "es.preterite",
    }
    assert len(writer.calls) == 1
    other = c.get("/api/costs", headers=AUTH).json()["other_calls"]
    assert other["cost_usd"] > 0


def test_the_route_without_claude_or_points() -> None:
    c, _ = api_client(None)
    assert c.post("/api/weekly-test", json=BODY, headers=AUTH).json()["state"] == "off"
    c, _ = api_client(Writer())
    nothing = {**BODY, "points": ["th.ever"]}
    assert c.post("/api/weekly-test", json=nothing, headers=AUTH).json()["state"] == "failed"
    assert (
        c.post("/api/weekly-test", json={**BODY, "week": "soon"}, headers=AUTH).status_code == 422
    )
    assert c.post("/api/weekly-test", json=BODY).status_code == 401
