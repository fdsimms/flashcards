"""The check after reading's questions about a text: what Claude's answer must be to be kept, that
they're kept on the text and served with it, and that the check's score is logged and nudges
difficulty."""

import asyncio
import json
import random
from datetime import datetime, timedelta
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient
from test_app import AUTH, client, next_text, started
from test_generator import FakeClient, finish, response

from franki_reader import store
from franki_reader.app import create_app
from franki_reader.comprehension import (
    QUESTIONS,
    Answer,
    Checked,
    Question,
    QuestionsFailed,
    check,
    check_message,
    claude_check,
    claude_questions,
    confirmed,
    keep,
    most,
    read_answers,
    request_message,
    shuffled,
)
from franki_reader.coverage import check as coverage_of
from franki_reader.engine import Engine
from franki_reader.generator import CHEAP_MODEL, Generated, Line, Usage
from franki_reader.lexicon import Entry, lexicon_from
from franki_reader.reader import render

NOW = datetime(2026, 11, 13, 9, 0)
DECK = [Entry(1, "mat", "food", "mature")]
LINES = (
    Line("A", "Hei!|Vi|har|varm|mat|og|vann.", "Hi! We have warm food and water."),
    Line("B", "~Kari~|vil|ha|kaffe.", "Kari wants coffee."),
    Line("A", "Kaffe|er|godt.", "Coffee is good."),
)
LEXICON = lexicon_from(DECK, "nb", 1000)


def raw(**changes: Any) -> dict[str, Any]:
    """A question about line 2 (counted from 1, as Claude is asked to), right answer first."""
    question: dict[str, Any] = {
        "line": 2,
        "question": "Hva vil Kari ha?",
        "english": "What does Kari want?",
        "choices": [
            {"text": "Kaffe", "english": "Coffee"},
            {"text": "Vann", "english": "Water"},
            {"text": "Mat", "english": "Food"},
            {"text": "Varm mat", "english": "Warm food"},
        ],
        "answer": 0,
    }
    return {**question, **changes}


def test_a_question_the_code_agrees_with_is_kept_with_its_line_counted_from_0() -> None:
    q = check(raw(), LINES, LEXICON, "nb")
    assert q == Question(
        1,
        "Hva vil Kari ha?",
        "What does Kari want?",
        (
            Answer("Kaffe", "Coffee"),
            Answer("Vann", "Water"),
            Answer("Mat", "Food"),
            Answer("Varm mat", "Warm food"),
        ),
        0,
    )


@pytest.mark.parametrize(
    "changes",
    [
        {"line": 0},  # Claude counts from 1
        {"line": 4},
        {"line": True},
        {"answer": 4},
        {"answer": -1},
        {"question": ""},
        {"question": "Hva|vil Kari ha?"},
        {"english": "What does Kari want — coffee?"},
        {"choices": raw()["choices"][:3]},
        # The same choice twice, in either language.
        {"choices": [*raw()["choices"][:3], {"text": "kaffe", "english": "Beer"}]},
        {"choices": [*raw()["choices"][:3], {"text": "Øl", "english": "coffee"}]},
        # Words neither known nor in the text.
        {"question": "Hva vil Kari ha i frokostblandingskålen og tekoppen?"},
        # A wrong answer the text doesn't have: it gives the right one away.
        {"choices": [*raw()["choices"][:3], {"text": "Te", "english": "Tea"}]},
        # A right answer with no word of its line (water is line 1's).
        {"answer": 1},
        # A wrong answer made only of the question's words says nothing about the text.
        {"choices": [*raw()["choices"][:3], {"text": "Vil ha", "english": "Wants"}]},
    ],
)
def test_a_question_the_code_disagrees_with_is_dropped(changes: dict[str, Any]) -> None:
    assert check(raw(**changes), LINES, LEXICON, "nb") is None


def test_a_name_and_a_word_from_the_text_count_as_known() -> None:
    # Kari is a name the text marks; neither is in the deck or the common words.
    lexicon = lexicon_from(DECK, "nb", 0)
    lines = (Line("A", "~Kari~|har|mat|og|vann.", "Kari has food and water."),)
    choices = [{"text": w, "english": w} for w in ("Mat", "Vann", "Mat og vann", "Kari har vann")]
    assert (
        check(raw(line=1, question="Kari har?", choices=choices), lines, lexicon, "nb") is not None
    )
    # One word from outside is allowed, two aren't.
    assert check(raw(line=1, question="Kari har nå?", choices=choices), lines, lexicon, "nb")
    assert (
        check(raw(line=1, question="Kari har nå her?", choices=choices), lines, lexicon, "nb")
        is None
    )


def about(line: int) -> dict[str, Any]:
    """`raw()` asked about another line, its right answer a word of that line."""
    right = {1: "Varm mat", 2: "Kaffe", 3: "Godt"}[line]
    others = [w for w in ("Vann", "Mat", "Kaffe", "Varm mat") if w != right][:3]
    choices = [{"text": w, "english": w} for w in (right, *others)]
    return raw(line=line, choices=choices)


def test_at_most_three_are_kept_each_on_its_own_line() -> None:
    about_line_1 = about(1)
    kept = keep(
        [raw(), raw(), {"junk": 1}, about_line_1, about(3), raw(line=2)], LINES, LEXICON, "nb"
    )
    assert [q.line for q in kept] == [1, 0, 2]
    assert len(kept) == QUESTIONS


def test_the_request_numbers_the_lines_from_1_in_plain_text() -> None:
    message = request_message("nb", LINES)
    assert "1 | Hei! Vi har varm mat og vann. | Hi! We have warm food and water." in message
    assert "2 | Kari vil ha kaffe." in message
    # A "why" only for a reason the line gives, and wrong answers taken from the story.
    assert "Two things said side by side are not a reason" in message
    assert "Never a person or thing the text doesn't have" in message


# ==== Kept on the text ====


class Writer:
    def __init__(
        self, answer: list[Any] | None = None, fail: QuestionsFailed | None = None
    ) -> None:
        self.answer = answer if answer is not None else [raw(), about(1)]
        self.fail = fail
        self.calls = 0

    async def __call__(self, language: str, lines: tuple[Line, ...], opening: int = 0) -> Any:
        self.calls += 1
        self.opening = opening
        if self.fail:
            raise self.fail
        return self.answer, Usage(1_000_000, 0, 0, 0)  # $2


def stored_text(conn: Any) -> store.StoredText:
    coverage = coverage_of([ln.text for ln in LINES], LEXICON)
    generated = Generated("t", LINES, {}, coverage, 1, True, ())
    topic = store.add_topic(conn, "Coffee", NOW)
    text_id = store.save_text(conn, topic.id, generated, [], 0.92, NOW, "ready", "dialogue", "nb")
    text = store.get_text(conn, text_id)
    assert text is not None
    return text


def engine_with(writer: Writer, checker: Any = None) -> Engine:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, DECK, NOW, "nb")
    return Engine(
        conn,
        None,
        None,
        lambda: NOW,
        random.Random(1),
        write_questions=writer,
        check_questions=checker,
    )


def test_questions_are_kept_on_the_text_served_with_it_and_paid_for() -> None:
    writer = Writer()
    engine = engine_with(writer)
    text = stored_text(engine.conn)
    asyncio.run(engine.fill_questions(text))
    again = store.get_text(engine.conn, text.id)
    assert again is not None and [q.line for q in again.questions] == [1, 0]

    asyncio.run(engine.fill_questions(again))
    assert writer.calls == 1  # a text is asked about once

    served = render(again, LEXICON, {})
    assert served["questions"][0] == {
        "line": 1,
        "question": "Hva vil Kari ha?",
        "english": "What does Kari want?",
        "choices": raw()["choices"],
        "answer": 0,
    }
    c: TestClient = started(create_app(engine, "open sesame"))
    costs = c.get("/api/costs", headers=AUTH).json()["questions"]
    assert costs["asked"] == 1 and costs["cost_usd"] == 2.0
    assert costs["languages"][0]["language"] == "nb"


def test_a_failed_call_leaves_the_text_without_questions_and_keeps_its_cost() -> None:
    engine = engine_with(Writer(fail=QuestionsFailed("cut off", Usage(1_000_000, 0, 0, 0))))
    text = stored_text(engine.conn)
    asyncio.run(engine.fill_questions(text))
    again = store.get_text(engine.conn, text.id)
    assert again is not None and again.questions == ()
    assert store.question_spending(engine.conn, NOW - timedelta(days=1)) == {"nb": (1, 2.0)}


# ==== Checked by answering them ====


class Checker:
    """Answers each question as `read` and `unread` say, by question index; the rest as marked
    with the text and not at all without it."""

    def __init__(
        self,
        read: dict[int, int | None] | None = None,
        unread: dict[int, int | None] | None = None,
        fail: QuestionsFailed | None = None,
    ) -> None:
        self.read, self.unread, self.fail = read or {}, unread or {}, fail
        self.asked: list[tuple[Question, ...]] = []

    async def __call__(
        self, language: str, lines: tuple[Line, ...], questions: tuple[Question, ...]
    ) -> Any:
        self.asked.append(questions)
        if self.fail:
            raise self.fail
        return [
            Checked(self.read.get(i, q.answer), self.unread.get(i)) for i, q in enumerate(questions)
        ], Usage(500_000, 0, 0, 0)  # $1


def test_only_questions_the_check_answers_as_marked_and_not_blind_are_kept() -> None:
    writer = Writer([raw(), about(1), about(3)])
    # The first is answered otherwise with the text, the second without it; the third stands.
    checker = Checker(read={0: 2}, unread={1: 0})
    engine = engine_with(writer, checker)
    text = stored_text(engine.conn)
    asyncio.run(engine.fill_questions(text))
    again = store.get_text(engine.conn, text.id)
    assert again is not None and [q.line for q in again.questions] == [2]
    assert [q.line for q in checker.asked[0]] == [1, 0, 2]  # every one the code passed
    # One figure for the text: the writing and the check.
    assert store.question_spending(engine.conn, NOW - timedelta(days=1)) == {"nb": (1, 3.0)}


def test_a_failed_check_keeps_the_questions_the_code_passed_and_its_cost() -> None:
    failed = QuestionsFailed("cut off", Usage(500_000, 0, 0, 0))
    engine = engine_with(Writer([raw(), about(1), about(3), about(1)]), Checker(fail=failed))
    text = stored_text(engine.conn)
    asyncio.run(engine.fill_questions(text))
    again = store.get_text(engine.conn, text.id)
    assert again is not None and [q.line for q in again.questions] == [1, 0, 2]
    assert store.question_spending(engine.conn, NOW - timedelta(days=1)) == {"nb": (1, 3.0)}


def test_a_text_keeps_at_most_three_questions() -> None:
    qs = tuple(
        q for q in (check(x, LINES, LEXICON, "nb") for x in [raw(), about(1), about(3)]) if q
    )
    four = (*qs, qs[0])
    assert confirmed(four, [Checked(q.answer, None) for q in four]) == four
    assert len(most(four)) == QUESTIONS
    # An answer missing from the check's reply drops its question.
    assert confirmed(qs, [Checked(qs[0].answer, None)]) == qs[:1]


def test_the_check_sees_the_choices_shuffled_and_its_answers_are_read_back() -> None:
    q = check(raw(), LINES, LEXICON, "nb")
    assert q is not None
    order = shuffled(q)
    assert sorted(order) == [0, 1, 2, 3] and order == shuffled(q)
    message = check_message((q,))
    assert f"  1. {q.choices[order[0]].text} ({q.choices[order[0]].english})" in message
    # The model's "choice 2" is the question's own order[1]; 0 is no answer.
    right = order.index(q.answer) + 1
    assert read_answers({"answers": [{"question": 1, "choice": right}]}, (q,)) == [q.answer]
    assert read_answers({"answers": [{"question": 1, "choice": 0}]}, (q,)) == [None]
    assert read_answers({"answers": [{"question": 2, "choice": 1}]}, (q,)) == [None]
    assert read_answers("nope", (q,)) == [None]


class TwoAnswers:
    """A client whose reply depends on whether the text was given."""

    def __init__(self, read: str, unread: str) -> None:
        self.replies = {True: read, False: unread}
        self.calls: list[dict[str, Any]] = []
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self.create))

    async def create(self, **kwargs: Any) -> Any:
        self.calls.append(kwargs)
        given = "You have not read" not in kwargs["messages"][0]["content"]
        return response("end_turn", self.replies[given])


def test_haiku_answers_once_with_the_text_and_once_without() -> None:
    q = check(raw(), LINES, LEXICON, "nb")
    assert q is not None
    right = shuffled(q).index(q.answer) + 1
    client = TwoAnswers(
        json.dumps({"answers": [{"question": 1, "choice": right}]}),
        json.dumps({"answers": [{"question": 1, "choice": 0}]}),
    )
    answers, used = finish(claude_check(client)("nb", LINES, (q,)))  # type: ignore[arg-type]
    assert answers == [Checked(q.answer, None)]
    assert len(client.calls) == 2 and {c["model"] for c in client.calls} == {CHEAP_MODEL}
    read, unread = sorted(
        client.calls, key=lambda c: "You have not read" in c["messages"][0]["content"]
    )
    assert "Kaffe er godt. | Coffee is good." in read["messages"][0]["content"]
    assert "Kaffe er godt" not in unread["messages"][0]["content"]
    assert used.input_tokens == 240


def test_a_check_haiku_cant_answer_fails() -> None:
    q = check(raw(), LINES, LEXICON, "nb")
    assert q is not None
    with pytest.raises(QuestionsFailed):
        finish(claude_check(TwoAnswers("not json", "{}"))("nb", LINES, (q,)))  # type: ignore[arg-type]


def test_a_text_written_before_questions_has_none() -> None:
    conn = store.connect(":memory:")
    text = stored_text(conn)
    assert text.questions == () and render(text, LEXICON, {})["questions"] == []


@pytest.mark.parametrize(
    ("stop_reason", "text"),
    [("refusal", None), ("max_tokens", '{"questions"'), ("end_turn", "not json")],
)
def test_claude_questions_keeps_the_usage_of_an_answer_it_cant_use(
    stop_reason: str, text: str | None
) -> None:
    write = claude_questions(FakeClient(response(stop_reason, text)))  # type: ignore[arg-type]
    with pytest.raises(QuestionsFailed) as failed:
        finish(write("nb", LINES))
    assert failed.value.usage.output_tokens == 900


def test_claude_questions_returns_what_claude_wrote() -> None:
    fake = FakeClient(response("end_turn", json.dumps({"questions": [raw()]})))
    questions, used = finish(claude_questions(fake)(language="nb", lines=LINES))  # type: ignore[arg-type]
    assert questions == [raw()] and used.output_tokens == 900


# ==== The check's score ====


def read(c: TestClient, rating: str | None, **check: int) -> int:
    topic = c.post("/api/topics", json={"name": "Taxi"}, headers=AUTH).json()
    text = next_text(c, topic["id"]).json()
    body = {"rating": rating, "finished": True, **check}
    return c.post(f"/api/texts/{text['id']}/reading", json=body, headers=AUTH).status_code


def test_poor_checks_on_two_texts_make_the_next_text_easier_and_show_in_progress() -> None:
    c = client()
    assert read(c, "about_right", check_right=1, check_asked=4) == 204
    # One poor check alone is too few answers to steer.
    assert c.get("/api/progress", headers=AUTH).json()["next"] == {
        "floor": 0.95,
        "stretch": 3,
        "story_stretch": 4,
    }
    assert read(c, "about_right", check_right=1, check_asked=4) == 204
    progress = c.get("/api/progress", headers=AUTH).json()
    assert progress["next"] == {"floor": 0.97, "stretch": 3, "story_stretch": 4}
    assert progress["check"] == {"texts": 2, "right": 2, "asked": 8}


def test_a_good_check_or_none_changes_nothing() -> None:
    c = client()
    assert read(c, "about_right", check_right=4, check_asked=5) == 204
    assert read(c, "about_right") == 204
    progress = c.get("/api/progress", headers=AUTH).json()
    assert progress["next"] == {"floor": 0.95, "stretch": 3, "story_stretch": 4}
    assert progress["check"] == {"texts": 1, "right": 4, "asked": 5}


def test_more_right_than_asked_is_refused() -> None:
    assert read(client(), None, check_right=3, check_asked=2) == 422


def test_the_why_instructions_do_not_model_an_english_sentence() -> None:
    # An English "because X, so Y" example was copied into Polish as "Bo ..., więc ...".
    request = request_message("pl", ())
    assert "so she only" not in request and "man in the black hat" not in request
    assert "Never copy the shape of an English sentence" in request
