"""Corrections kept from Situations, Sentences and One-minute talk (corrections.py): what's kept, what the next scene
brings back, and where they're counted."""

import json
import random
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi.testclient import TestClient
from scripted import ENTRIES, IN_RANGE
from scripted import ScriptedModel as AppModel
from test_app import AUTH, started
from test_generator import FakeClient, finish, response

from franki_reader import corrections, store, week_store
from franki_reader.app import create_app
from franki_reader.engine import Engine
from franki_reader.generator import Usage
from franki_reader.production import AttemptRequest, claude_attempt
from franki_reader.situations import (
    Conversation,
    Line,
    Roles,
    claude_feedback,
    feedback_schema,
    feedback_system,
    play_intro,
)

NOW = datetime(2026, 12, 14, 9)
COST = Usage(1_000_000, 0, 0, 0, "claude-sonnet-5-5")
ROLES = {"you": "a customer", "them": "the vendor", "name": "Ola", "gender": "female"}


class Clock:
    def __init__(self) -> None:
        self.now = NOW

    def __call__(self) -> datetime:
        return self.now


def client(**made: Any) -> tuple[TestClient, Engine, Clock]:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, ENTRIES, NOW, "pl")
    clock = Clock()
    engine = Engine(conn, AppModel(IN_RANGE).ask_for, None, clock, random.Random(1), zone=UTC)
    return started(create_app(engine, "open sesame", **made)), engine, clock


def line(index: int, corrected: str, kind: str = "", case: str = "", **more: Any) -> dict[str, Any]:
    return {
        "index": index,
        "verdict": "almost" if kind else "right",
        "corrected": corrected,
        "note": "Why.",
        "kind": kind,
        "case": case,
        "governor": "",
        **more,
    }


def scene(*said: str, **more: Any) -> dict[str, Any]:
    lines: list[dict[str, Any]] = []
    for text in said:
        lines += [{"speaker": "them", "text": "Tak?"}, {"speaker": "you", "text": text}]
    return {"language": "pl", "scene": "A market", "roles": ROLES, "lines": lines, **more}


def answering(*answers: dict[str, Any]) -> tuple[Any, list[Conversation]]:
    seen: list[Conversation] = []
    queue = list(answers)

    async def feedback(conversation: Conversation) -> tuple[dict[str, Any], Usage]:
        seen.append(conversation)
        return {"words": [], **queue.pop(0)}, COST

    return feedback, seen


def kept(engine: Engine) -> list[tuple[Any, ...]]:
    return engine.conn.execute(
        "SELECT source, grp, written, corrected, done_at IS NOT NULL FROM corrections ORDER BY id"
    ).fetchall()


def back(app: TestClient) -> list[dict[str, Any]]:
    got: list[dict[str, Any]] = app.get(
        "/api/corrections", params={"language": "pl"}, headers=AUTH
    ).json()["corrections"]
    return got


def test_a_scenes_corrections_are_kept_and_the_right_lines_arent() -> None:
    feedback, _ = answering(
        {
            "lines": [
                line(1, "Idę z siostrą.", "case", "instrumental", governor="z"),
                line(3, "Dobrze."),
                # Not right, but nothing to name: a word asked for in [brackets], say.
                line(5, "Kupuję chleb.", verdict="almost"),
            ]
        }
    )
    app, engine, _ = client(give_feedback=feedback)
    body = scene("Idę z siostra.", "Dobrze.", "Kupuję [bread].")
    got = app.post("/api/situations/feedback", json=body, headers=AUTH).json()
    assert got["kept"] == 1 and "earlier" not in got
    assert got["lines"][0]["mistake"] == {
        "kind": "case",
        "name": "Instrumental ending",
        "case": "instrumental",
        "governor": "z",
    }
    assert got["lines"][1]["mistake"] is None and got["lines"][2]["mistake"] is None
    assert kept(engine) == [
        ("situations", "case:instrumental", "Idę z siostra.", "Idę z siostrą.", 0)
    ]
    assert [(c["name"], c["written"], c["corrected"], c["note"]) for c in back(app)] == [
        ("Instrumental ending", "Idę z siostra.", "Idę z siostrą.", "Why.")
    ]


def test_a_line_written_in_latin_letters_is_kept_as_it_was_heard() -> None:
    feedback, _ = answering({"lines": [line(1, "ฉันกินเผ็ดไม่ได้", "word_order", heard="ฉันไม่กินเผ็ดได้")]})
    app, engine, _ = client(give_feedback=feedback)
    body = {**scene("chan mai kin phet dai"), "language": "th"}
    app.post("/api/situations/feedback", json=body, headers=AUTH)
    assert kept(engine)[0][2:4] == ("ฉันไม่กินเผ็ดได้", "ฉันกินเผ็ดไม่ได้")


def test_feedback_asked_for_twice_keeps_its_corrections_once() -> None:
    one = {"lines": [line(1, "Mam psa.", "case", "accusative")]}
    feedback, _ = answering(one, one, one)
    app, engine, clock = client(give_feedback=feedback)
    for _ in range(2):
        got = app.post("/api/situations/feedback", json=scene("Mam pies."), headers=AUTH).json()
        assert got["kept"] == 1
        clock.now += timedelta(minutes=1)
    assert len(kept(engine)) == 1
    # The same mistake another day is another one.
    clock.now += timedelta(days=1)
    app.post("/api/situations/feedback", json=scene("Mam pies."), headers=AUTH)
    assert len(kept(engine)) == 2


def test_earlier_mistakes_reach_the_scene_and_come_back_until_theyre_said_right() -> None:
    first = {
        "lines": [
            line(1, "Mam psa.", "case", "accusative"),
            line(3, "Nie mam czasu.", "case", "genitive"),
        ]
    }
    # The first was said right; the second was missed again, in another line.
    second = {
        "lines": [line(1, "Mam kota."), line(3, "Nie mam chleba.", "case", "genitive")],
        "earlier": [{"number": 1, "outcome": "right"}, {"number": 2, "outcome": "missed"}],
    }
    # Neither usable: the one asked about never came up.
    third: dict[str, Any] = {"lines": [], "earlier": [{"number": 9, "outcome": "right"}, "x"]}
    feedback, seen = answering(first, second, third)
    app, engine, clock = client(give_feedback=feedback)
    app.post("/api/situations/feedback", json=scene("Mam pies.", "Nie mam czas."), headers=AUTH)
    ids = {c["corrected"]: c["id"] for c in back(app)}
    earlier = [ids["Mam psa."], ids["Nie mam czasu."], 999]

    clock.now += timedelta(days=1)
    body = scene("Mam kota.", "Nie mam chleb.", earlier=earlier)
    got = app.post("/api/situations/feedback", json=body, headers=AUTH).json()
    assert [c.corrected for c in seen[1].earlier] == ["Mam psa.", "Nie mam czasu."]
    assert got["earlier"] == [
        {"id": earlier[0], "outcome": "right"},
        {"id": earlier[1], "outcome": "missed"},
    ]
    # The one missed again comes back as it was made this time.
    assert [c["corrected"] for c in back(app)] == ["Nie mam chleba."]
    assert [r[4] for r in kept(engine)] == [1, 1, 0]

    body = scene("Tak.", earlier=[back(app)[0]["id"]])
    got = app.post("/api/situations/feedback", json=body, headers=AUTH).json()
    assert [e["outcome"] for e in got["earlier"]] == ["unused"]
    assert [c["corrected"] for c in back(app)] == ["Nie mam chleba."]


def test_what_comes_back_is_the_newest_of_each_kind_first_for_sixty_days() -> None:
    _, engine, _ = client()

    def add(corrected: str, kind: str, days_ago: int) -> None:
        mistake = {"kind": kind, "name": "", "case": None, "governor": None}
        made = corrections.NewCorrection("x", corrected, "", mistake)
        corrections.keep(engine.conn, "pl", "sentences", [made], NOW - timedelta(days=days_ago))

    add("old", "spelling", 61)
    add("tense 1", "tense", 5)
    add("gender 1", "gender", 4)
    add("gender 2", "gender", 3)
    add("gender 3", "gender", 2)
    found = corrections.to_bring_back(engine.conn, "pl", NOW)
    assert [c.corrected for c in found] == ["gender 3", "tense 1", "gender 2", "gender 1"]
    assert corrections.to_bring_back(engine.conn, "th", NOW) == []


def test_the_prompts_name_earlier_mistakes_only_when_there_are_some() -> None:
    earlier = corrections.Correction(
        4, "situations", "case:accusative", "case", "Mam pies.", "Mam psa.", "Why.", NOW
    )
    plain = Conversation("pl", "A market", Roles(**ROLES), (Line("you", "Tak."),))
    with_one = Conversation(
        "pl", "A market", Roles(**ROLES), (Line("you", "Tak."),), earlier=(earlier,)
    )
    assert "Mam pies. -> Mam psa. (Why.)" in play_intro(with_one)
    assert play_intro(with_one).endswith("Y young):\n")
    assert "earlier conversations" not in play_intro(plain)
    assert "1. Mam pies. -> Mam psa." in feedback_system(with_one)
    assert "`earlier`" not in feedback_system(plain)
    assert "earlier" in feedback_schema(with_one)["required"]
    assert "earlier" not in feedback_schema(plain)["properties"]
    # The kinds to choose from are the language's own.
    assert "- case: Case ending" in feedback_system(plain)
    fake = FakeClient(response("end_turn", json.dumps({"lines": [], "words": []})))
    finish(claude_feedback(fake)(with_one))  # type: ignore[arg-type]
    schema = fake.calls[0]["output_config"]["format"]["schema"]
    assert "earlier" in schema["properties"]


def test_a_sentences_first_check_keeps_its_correction() -> None:
    judged = {
        "verdict": "almost",
        "corrected": "Potrzebuję narzędzia.",
        "english": "I need a tool.",
        "notes": ["It takes the genitive."],
        "hints": [],
    }
    named = {"kind": "case", "case": "genitive", "governor": "Potrzebuję"}
    seen: list[AttemptRequest] = []

    async def check(request: AttemptRequest) -> tuple[dict[str, Any], Usage]:
        seen.append(request)
        return {**judged, **({"kind": named} if request.kind_ask else {})}, COST

    app, engine, _ = client(check_attempt=check)
    body = {
        "language": "pl",
        "kind": "translate",
        "attempt": "Potrzebuję narzędzie.",
        "english": "I need a tool.",
        "reference": "Potrzebuję narzędzia.",
    }
    # A second try, or an app that doesn't say, keeps nothing and asks for no kind.
    assert app.post("/api/production/check", json=body, headers=AUTH).json() == judged
    assert kept(engine) == [] and seen[0].kind_ask == ""
    got = app.post("/api/production/check", json={**body, "keep": True}, headers=AUTH).json()
    assert got["mistake"] == {
        "kind": "case",
        "name": "Genitive ending",
        "case": "genitive",
        "governor": "Potrzebuję",
    }
    assert "kind" not in got
    assert kept(engine) == [
        ("sentences", "case:genitive", "Potrzebuję narzędzie.", "Potrzebuję narzędzia.", 0)
    ]


def test_claude_is_asked_for_the_kind_only_when_the_correction_is_kept() -> None:
    judged = {
        "verdict": "almost",
        "corrected": "Mam psa.",
        "english": "I have a dog.",
        "notes": [],
        "hints": [],
        "kind": "case",
        "case": "accusative",
        "governor": "",
    }
    asked = AttemptRequest("pl", "translate", "Mam pies.", english="I have a dog.")
    fake = FakeClient(response("end_turn", json.dumps(judged)))
    got, _ = finish(claude_attempt(fake)(asked))  # type: ignore[arg-type]
    assert "kind" not in got
    assert "kind" not in fake.calls[0]["output_config"]["format"]["schema"]["properties"]
    ask = corrections.kind_ask("pl", "the learner's writing")
    keeping = AttemptRequest("pl", "translate", "Mam pies.", english="A dog.", kind_ask=ask)
    fake = FakeClient(response("end_turn", json.dumps(judged)))
    got, _ = finish(claude_attempt(fake)(keeping))  # type: ignore[arg-type]
    assert got["kind"] == {"kind": "case", "case": "accusative", "governor": ""}
    assert fake.calls[0]["system"].endswith(ask)


def test_the_next_lesson_comes_from_the_newest_mistake_on_a_point_or_a_case() -> None:
    app, engine, _ = client()

    def keep(language: Any, kind: str, case: str, corrected: str, days_ago: int) -> None:
        mistake = {"kind": kind, "case": case or None, "governor": None}
        made = corrections.NewCorrection("x", corrected, "", mistake)
        at = NOW - timedelta(days=days_ago)
        corrections.keep(engine.conn, language, "situations", [made], at)

    keep("pl", "pl.past", "", "older", 9)
    keep("pl", "pl.past", "", "newer", 3)
    keep("pl", "case", "accusative", "kawę", 2)
    keep("pl", "word_order", "", "no lesson teaches this", 1)
    keep("pl", "pl.future", "", "too long ago", 61)
    keep("th", "th.negation", "", "ไม่ไป", 1)
    keep("th", "th.have", "", "said right since", 1)
    engine.conn.execute(
        "UPDATE corrections SET done_at = ? WHERE kind = 'th.have'", ("2026-12-14",)
    )
    entry = engine.conn.execute(
        "INSERT INTO journal_entries (language, text, check_json, created_at, checked_at)"
        " VALUES ('pl', 'x', '{}', '2026-12-14', '2026-12-14')"
    ).lastrowid
    engine.conn.execute(
        "INSERT INTO journal_mistakes (entry_id, language, grp, kind, was, now, written, corrected, at)"
        " VALUES (?, 'pl', 'pl.negation', 'pl.negation', '', '', 'x', 'from the journal', ?)",
        (entry, (NOW - timedelta(days=4)).isoformat()),
    )

    got = app.get("/api/corrections/points", headers=AUTH).json()["points"]

    assert [(p["language"], p["kind"], p["case"], p["corrected"]) for p in got] == [
        ("th", "th.negation", "", "ไม่ไป"),
        ("pl", "case", "accusative", "kawę"),
        ("pl", "pl.past", "", "newer"),
        ("pl", "pl.negation", "", "from the journal"),
    ]
    assert app.get("/api/corrections/points").status_code == 401


def test_corrections_are_on_the_mistakes_page_and_in_the_week_with_where_they_were_made() -> None:
    feedback, _ = answering({"lines": [line(1, "Mam psa.", "case", "accusative")]})
    app, engine, _ = client(give_feedback=feedback)
    app.post("/api/situations/feedback", json=scene("Mam pies."), headers=AUTH)
    (kind,) = app.get("/api/journal", params={"language": "pl"}, headers=AUTH).json()["kinds"]
    assert (kind["group"], kind["count"], kind["source"]) == ("case:accusative", 1, "situations")
    assert (kind["written"], kind["corrected"], kind["note"]) == ("Mam pies.", "Mam psa.", "Why.")
    assert kind["at"].startswith("2026-12-14T09:00")
    start = NOW - timedelta(days=1)
    found = week_store.correction_misses(engine.conn, "pl", start, start + timedelta(days=7))
    assert [(m.kind, m.count) for m in found["situations"]] == [("case:accusative", 1)]
    assert found["sentences"] == []
    week = app.get(
        "/api/week", params={"language": "pl", "start": "2026-12-14T04:00:00Z"}, headers=AUTH
    ).json()
    assert week["situations"] == [
        {"kind": "case:accusative", "name": "Accusative ending", "point": None, "count": 1}
    ]
    assert week["sentences"] == [] and week["journal"] == []
