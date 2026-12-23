"""A phrase selected in a finished Situations conversation, explained and asked about."""

import random
from dataclasses import replace
from typing import Any

from fastapi.testclient import TestClient
from scripted import ENTRIES, IN_RANGE, ScriptedModel
from test_app import AUTH, NOW, started

from franki_reader import store
from franki_reader.app import create_app
from franki_reader.ask_phrase import AskPhraseFailed, PhraseQuestion, system_for
from franki_reader.engine import Engine
from franki_reader.explain import CONVERSATION, ENGLISH, ExplainFailed, PhraseRequest
from franki_reader.generator import Usage

COST = Usage(1_000_000, 0, 0, 0, "claude-sonnet-5-5")  # $2
ANSWER = {
    "meaning": "shrimp",
    "literal": "",
    "register": "",
    "register_note": "",
    "points": [],
}
BODY: dict[str, Any] = {
    "language": "th",
    "scene": "Ordering street food",
    "name": "Noi",
    "lines": [
        {"speaker": "them", "text": "รับอะไรดีครับ", "english": "What would you like?"},
        {
            "speaker": "you",
            "text": "เอากุ้ง",
            "corrected": "ขอกุ้งครับ",
            "english": "I'd like shrimp, please.",
        },
    ],
    "index": 1,
    "phrase": "กุ้ง",
}


def client(explain: Any = None, ask: Any = None) -> tuple[TestClient, Any]:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, ENTRIES, NOW)
    engine = Engine(conn, ScriptedModel(IN_RANGE).ask_for, None, lambda: NOW, random.Random(1))
    app = create_app(engine, "open sesame", explain_phrase=explain, ask_about_phrase=ask)
    return started(app), conn


def explaining() -> tuple[Any, list[PhraseRequest]]:
    seen: list[PhraseRequest] = []

    async def explain(request: PhraseRequest) -> tuple[dict[str, Any], Usage]:
        seen.append(request)
        return ANSWER, COST

    return explain, seen


def costs(conn: Any) -> list[tuple[str, str]]:
    return [tuple(r) for r in conn.execute("SELECT feature, language FROM call_costs")]


def test_a_phrase_is_explained_with_the_whole_conversation_and_its_correction() -> None:
    explain, seen = explaining()
    app, conn = client(explain)
    got = app.post("/api/situations/phrase", json={**BODY, "in_correction": True}, headers=AUTH)
    assert got.json() == ANSWER
    asked = seen[0]
    assert asked.conversation and asked.index == 1 and asked.title == "Ordering street food"
    assert (asked.line, asked.english) == ("ขอกุ้งครับ", "I'd like shrimp, please.")
    assert asked.context == (
        "Noi: รับอะไรดีครับ (What would you like?)",
        "Learner: เอากุ้ง [corrected: ขอกุ้งครับ (I'd like shrimp, please.)]",
    )
    assert costs(conn) == [("phrase", "th")]


def test_what_the_learner_said_isnt_given_the_corrections_english() -> None:
    explain, seen = explaining()
    app, _ = client(explain)
    app.post("/api/situations/phrase", json=BODY, headers=AUTH)
    assert (seen[0].line, seen[0].english) == ("เอากุ้ง", "")
    theirs = {**BODY, "index": 0, "phrase": "อะไร ดี"}
    assert app.post("/api/situations/phrase", json=theirs, headers=AUTH).status_code == 200
    assert (seen[1].line, seen[1].english) == ("รับอะไรดีครับ", "What would you like?")


def test_a_phrase_that_isnt_there_is_refused() -> None:
    explain, seen = explaining()
    app, _ = client(explain)
    # In the correction, not in what was said.
    said = app.post("/api/situations/phrase", json={**BODY, "phrase": "ขอกุ้ง"}, headers=AUTH)
    assert said.status_code == 400 and "Select it again" in said.json()["detail"]
    gone = app.post("/api/situations/phrase", json={**BODY, "index": 5}, headers=AUTH)
    assert gone.status_code == 404 and seen == []
    assert app.post("/api/situations/phrase", json=BODY).status_code == 401
    assert client()[0].post("/api/situations/phrase", json=BODY, headers=AUTH).status_code == 503


def test_a_failed_explanation_keeps_its_cost() -> None:
    async def explain(_: PhraseRequest) -> tuple[dict[str, Any], Usage]:
        raise ExplainFailed("Claude stopped.", COST)

    app, conn = client(explain)
    got = app.post("/api/situations/phrase", json=BODY, headers=AUTH)
    assert got.status_code == 503 and got.json()["detail"] == "Claude stopped."
    assert costs(conn) == [("phrase", "th")]


def test_a_question_gets_an_answer_from_the_turns_so_far() -> None:
    seen: list[PhraseQuestion] = []

    async def ask(question: PhraseQuestion) -> tuple[str, Usage]:
        seen.append(question)
        if len(seen) > 1:
            raise AskPhraseFailed("Claude stopped.", COST)
        return "It means shrimp.", COST

    app, conn = client(ask=ask)
    turns = [{"role": "user", "content": " Is this what I meant? "}]
    body = {**BODY, "turns": turns}
    got = app.post("/api/situations/ask", json=body, headers=AUTH)
    assert got.json() == {"answer": "It means shrimp."}
    assert seen[0].conversation and seen[0].turns[-1].content == "Is this what I meant?"
    assert app.post("/api/situations/ask", json=body, headers=AUTH).status_code == 503
    assert costs(conn) == [("ask_phrase", "th")] * 2
    ended = {**BODY, "turns": [*turns, {"role": "assistant", "content": "Yes."}]}
    assert app.post("/api/situations/ask", json=ended, headers=AUTH).status_code == 422
    assert client()[0].post("/api/situations/ask", json=body, headers=AUTH).status_code == 503


def test_the_prompts_say_half_the_lines_are_the_learners() -> None:
    question = PhraseQuestion("th", "กุ้ง", "ขอกุ้งครับ", "", ("Learner: ขอกุ้งครับ",), "Food", 0, [])
    assert CONVERSATION not in system_for(question)
    assert CONVERSATION in system_for(replace(question, conversation=True))
    there = system_for(replace(question, conversation=True, in_language=True))
    assert CONVERSATION in there and ENGLISH not in there
