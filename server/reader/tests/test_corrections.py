"""Corrections kept from Situations, Sentences, One-minute talk and Replying cards (corrections.py): what's kept, what
the next conversation brings back and until when, what's no mistake, and where they're counted."""

import json
import random
from dataclasses import replace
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
from franki_reader.study_day import study_day_start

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


def missed(corrected: str, kind: str = "spelling", case: str = "") -> corrections.NewCorrection:
    mistake = {"kind": kind, "name": "", "case": case or None, "governor": None}
    return corrections.NewCorrection(f"not {corrected}", corrected, "", "", mistake)


def add(engine: Engine, corrected: str, kind: str, days_ago: float, case: str = "") -> int:
    at = NOW - timedelta(days=days_ago)
    (got,) = corrections.keep(engine.conn, "pl", "sentences", [missed(corrected, kind, case)], at)
    assert got is not None
    return got.id


def day_start(at: datetime) -> datetime:
    return study_day_start(at, 4, UTC)


def went(
    engine: Engine,
    number: int,
    outcome: corrections.Outcome,
    at: datetime,
    *,
    looked_up: bool = False,
    checked_off: bool = False,
    partway: bool = False,
) -> corrections.Went:
    """A conversation in which the correction came back and nothing else was corrected."""
    earlier = corrections.by_ids(engine.conn, "pl", [number])
    judged = {number: corrections.Judged(outcome)}
    (got,) = corrections.settle(
        engine.conn,
        earlier,
        judged,
        {},
        at,
        day_start,
        looked_up=[number] if looked_up else [],
        checked_off=[number] if checked_off else [],
        partway=partway,
    )
    return got


def coming(engine: Engine, at: datetime) -> list[str]:
    return [c.corrected for c in corrections.to_bring_back(engine.conn, "pl", at)]


def test_earlier_mistakes_reach_the_scene_and_how_each_went_comes_back() -> None:
    first = {
        "lines": [
            line(1, "Mam psa.", "case", "accusative"),
            line(3, "Nie mam czasu.", "case", "genitive"),
        ]
    }
    # The first was said right; the second was missed again, in another line.
    second = {
        "lines": [line(1, "Mam kota."), line(3, "Nie mam chleba.", "case", "genitive")],
        "earlier": [
            {"number": 1, "outcome": "right", "line": 1},
            {"number": 2, "outcome": "missed", "line": 3},
        ],
    }
    # Neither usable: the one asked about never came up.
    third: dict[str, Any] = {"lines": [], "earlier": [{"number": 9, "outcome": "right"}, "x"]}
    feedback, seen = answering(first, second, third)
    app, _, clock = client(give_feedback=feedback)
    app.post("/api/situations/feedback", json=scene("Mam pies.", "Nie mam czas."), headers=AUTH)
    ids = {c["corrected"]: c["id"] for c in back(app)}
    assert {c["case"] for c in back(app)} == {"accusative", "genitive"}
    earlier = [ids["Mam psa."], ids["Nie mam czasu."], 999]

    clock.now += timedelta(days=1)
    body = scene("Mam kota.", "Nie mam chleb.", earlier=earlier)
    got = app.post("/api/situations/feedback", json=body, headers=AUTH).json()
    assert [c.corrected for c in seen[1].earlier] == ["Mam psa.", "Nie mam czasu."]
    chleba = got["lines"][1]["correction"]
    assert got["earlier"] == [
        {"id": earlier[0], "outcome": "right", "right": 1, "of": 3, "days": 3, "by": None}
        | {"looked_up": False},
        {"id": earlier[1], "outcome": "missed", "right": 0, "of": 3, "days": 0, "by": chleba}
        | {"looked_up": False},
    ]
    # The one missed again comes back as it was made this time.
    assert [c["corrected"] for c in back(app)] == ["Nie mam chleba."]

    body = scene("Tak.", earlier=[back(app)[0]["id"]])
    got = app.post("/api/situations/feedback", json=body, headers=AUTH).json()
    assert [(e["outcome"], e["days"]) for e in got["earlier"]] == [("unused", 0)]
    assert [c["corrected"] for c in back(app)] == ["Nie mam chleba."]
    # The one said right comes back three days after, now from memory.
    clock.now += timedelta(days=3)
    assert [(c["corrected"], c["right"]) for c in back(app)] == [
        ("Nie mam chleba.", 0),
        ("Mam psa.", 1),
    ]


def test_a_mistake_is_fixed_once_its_said_right_on_three_days_further_and_further_apart() -> None:
    _, engine, _ = client()
    psa = add(engine, "psa", "case", 1, "accusative")
    other = add(engine, "kota", "case", 2, "accusative")
    assert coming(engine, NOW) == ["psa", "kota"]

    assert went(engine, psa, "right", NOW) == corrections.Went(psa, "right", 1, 3)
    # Until then it isn't asked for, nor is another line with the same mistake, which would give it away.
    later = datetime(2026, 12, 17, 3, 59)
    assert coming(engine, later) == []
    # Saying it right again meanwhile, or asking for the same feedback twice, counts once.
    assert went(engine, psa, "right", later) == corrections.Went(psa, "right", 1, 1)

    # From the start of the third study day after, whatever the time it was said.
    at = datetime(2026, 12, 17, 4)
    assert coming(engine, at) == ["psa"]
    # Never needed: nothing changes, and it comes back next time.
    assert went(engine, psa, "unused", at) == corrections.Went(psa, "unused", 1, 0)
    assert coming(engine, at) == ["psa"]
    assert went(engine, psa, "right", at) == corrections.Went(psa, "right", 2, 10)
    assert coming(engine, at + timedelta(days=9)) == []

    at += timedelta(days=10)
    assert went(engine, psa, "right", at) == corrections.Went(psa, "right", 3, None)
    # The same mistake in the other line is fixed with it.
    assert coming(engine, at) == []
    assert went(engine, other, "right", at) == corrections.Went(other, "right", 0, None)
    assert went(engine, psa, "right", at) == corrections.Went(psa, "right", 3, None)


def test_making_it_again_anywhere_starts_it_over() -> None:
    _, engine, _ = client()
    psa = add(engine, "psa", "case", 3, "accusative")
    spelled = add(engine, "ołówek", "spelling", 3)
    went(engine, psa, "right", NOW)
    went(engine, spelled, "right", NOW)
    at = NOW + timedelta(days=1)
    # In Sentences, where nothing was brought back.
    made = [missed("kota", "case", "accusative"), missed("żółw")]
    corrections.keep(engine.conn, "pl", "sentences", made, at)
    assert set(coming(engine, at)) == {"kota", "żółw"}
    # Two of a general kind have nothing in common, so the other one still rests.
    assert set(coming(engine, at + timedelta(days=3))) == {"kota", "żółw", "ołówek"}


def test_one_missed_with_no_line_to_show_for_it_isnt_counted_as_missed() -> None:
    _, engine, _ = client()
    psa = add(engine, "psa", "case", 1, "accusative")
    assert went(engine, psa, "missed", NOW) == corrections.Went(psa, "unused", 0, 0)
    went(engine, psa, "right", NOW)
    at = NOW + timedelta(days=3)
    assert went(engine, psa, "missed", at) == corrections.Went(psa, "unused", 1, 0)


def test_one_looked_up_counts_as_said_but_not_as_a_day_and_comes_back_next_time() -> None:
    _, engine, _ = client()
    psa = add(engine, "psa", "case", 9, "accusative")
    add(engine, "newer", "gender", 1)
    got = went(engine, psa, "right", NOW, looked_up=True)
    assert got == corrections.Went(psa, "right", 0, 0, looked_up=True)
    assert coming(engine, NOW)[0] == "psa"
    went(engine, psa, "right", NOW)
    at = NOW + timedelta(days=3)
    got = went(engine, psa, "right", at, looked_up=True)
    assert got == corrections.Went(psa, "right", 1, 0, looked_up=True)
    assert "psa" in coming(engine, at)
    # Looked up and then never said, or got wrong, is what it would be anyway.
    assert went(engine, psa, "unused", at, looked_up=True) == corrections.Went(psa, "unused", 1, 0)


def test_one_checked_off_while_talking_came_up_whatever_the_feedback_says() -> None:
    _, engine, _ = client()
    psa = add(engine, "psa", "case", 1, "accusative")
    assert went(engine, psa, "unused", NOW, checked_off=True) == corrections.Went(
        psa, "right", 1, 3
    )


def test_one_that_never_comes_up_goes_first_a_few_times_then_waits_for_the_others() -> None:
    _, engine, _ = client()
    old = add(engine, "old", "tense", 9)
    for i in range(3):
        add(engine, f"new {i}", "gender", i)
    assert coming(engine, NOW)[0] == "new 0"
    assert went(engine, old, "unused", NOW).days == 0
    assert coming(engine, NOW)[0] == "old"
    assert went(engine, old, "unused", NOW).days == 0
    assert went(engine, old, "unused", NOW).days is None
    assert coming(engine, NOW)[:2] == ["new 0", "old"]


def test_one_that_hasnt_come_up_partway_isnt_counted_until_the_conversation_is_over() -> None:
    _, engine, _ = client()
    old = add(engine, "old", "tense", 9)
    add(engine, "new", "gender", 0)
    for _ in range(corrections.MAX_FIRST):
        assert went(engine, old, "unused", NOW, partway=True) == corrections.Went(
            old, "unused", 0, 0
        )
    assert coming(engine, NOW)[0] == "new"
    # Said right or looked up, it counts whenever that was.
    assert went(engine, old, "unused", NOW, checked_off=True, partway=True).right == 1


def test_what_comes_back_is_repeated_mistakes_first_then_the_newest_then_the_oldest() -> None:
    _, engine, _ = client()
    add(engine, "too old", "spelling", 181)
    add(engine, "oldest", "article", 150)
    add(engine, "older", "aspect", 90)
    add(engine, "gender 1", "gender", 40)
    add(engine, "gender 2", "gender", 30)
    add(engine, "newest", "tense", 1)
    found = corrections.to_bring_back(engine.conn, "pl", NOW)
    assert [(c.corrected, c.times) for c in found] == [
        ("gender 2", 2),
        ("newest", 1),
        ("oldest", 1),
        ("older", 1),
        ("gender 1", 2),
    ]
    assert corrections.to_bring_back(engine.conn, "th", NOW) == []
    # One being worked on isn't dropped for its age.
    went(engine, found[2].id, "right", NOW)
    assert "oldest" in coming(engine, NOW + timedelta(days=60))


def dismissing(app: TestClient, number: int, dismissed: bool = True) -> list[dict[str, Any]]:
    url = f"/api/corrections/{number}/dismissed"
    answer = app.post(url, json={"dismissed": dismissed}, headers=AUTH)
    assert answer.status_code == 200, answer.text
    got: list[dict[str, Any]] = answer.json()["earlier"]
    return got


def test_one_that_was_no_mistake_is_counted_nowhere_and_never_comes_back() -> None:
    feedback, _ = answering(*[{"lines": [line(1, "Mam psa.", "case", "accusative")]}] * 2)
    app, engine, clock = client(give_feedback=feedback)

    def said() -> dict[str, Any]:
        got: dict[str, Any] = app.post(
            "/api/situations/feedback", json=scene("Mam pies."), headers=AUTH
        ).json()
        return got

    def counted() -> list[int]:
        kinds = app.get("/api/journal", params={"language": "pl"}, headers=AUTH).json()["kinds"]
        week = week_store.correction_misses(
            engine.conn, "pl", NOW - timedelta(days=1), NOW + timedelta(days=1)
        )
        points = app.get("/api/corrections/points", headers=AUTH).json()["points"]
        return [len(kinds), len(week["situations"]), len(points), len(back(app))]

    got = said()
    number = got["lines"][0]["correction"]
    assert got["lines"][0]["dismissed"] is False and counted() == [1, 1, 1, 1]
    kinds = app.get("/api/journal", params={"language": "pl"}, headers=AUTH).json()["kinds"]
    assert kinds[0]["correction"] == number

    assert dismissing(app, number) == [] and dismissing(app, number) == []
    assert counted() == [0, 0, 0, 0]
    # The same answer heard the same way a minute later is still no mistake.
    clock.now += timedelta(minutes=1)
    got = said()
    assert got["lines"][0] | {"correction": number, "dismissed": True} == got["lines"][0]
    assert got["kept"] == 0 and counted() == [0, 0, 0, 0]

    assert dismissing(app, number, False) == [] and dismissing(app, number, False) == []
    assert counted() == [1, 1, 1, 1]
    url = "/api/corrections/999/dismissed"
    assert app.post(url, json={"dismissed": True}, headers=AUTH).status_code == 404
    assert app.post(url, json={"dismissed": True}).status_code == 401


def test_feedback_partway_says_it_isnt_over() -> None:
    first = {"lines": [line(1, "Mam psa.", "case", "accusative")]}
    nothing = {"lines": [], "earlier": [{"number": 1, "outcome": "unused"}]}
    times = corrections.MAX_FIRST
    feedback, _ = answering(first, *[nothing] * (2 * times))
    app, _, clock = client(give_feedback=feedback)
    app.post("/api/situations/feedback", json=scene("Mam pies."), headers=AUTH)
    body = scene("Dzień dobry.", earlier=[back(app)[0]["id"]])

    def days(partway: bool) -> int | None:
        clock.now += timedelta(minutes=5)
        sent = {**body, "partway": partway}
        got = app.post("/api/situations/feedback", json=sent, headers=AUTH).json()
        left: int | None = got["earlier"][0]["days"]
        return left

    assert [days(partway=True) for _ in range(times)] == [0] * times
    assert [days(partway=False) for _ in range(times)] == [0] * (times - 1) + [None]


def test_one_missed_again_by_mistake_was_said_right_after_all() -> None:
    first = {"lines": [line(1, "Mam psa.", "case", "accusative")]}
    second = {
        "lines": [line(1, "Mam kota.", "case", "accusative")],
        "earlier": [{"number": 1, "outcome": "missed", "line": 1}],
    }
    feedback, _ = answering(first, second, second)
    app, _, clock = client(give_feedback=feedback)
    app.post("/api/situations/feedback", json=scene("Mam pies."), headers=AUTH)
    psa = back(app)[0]["id"]
    clock.now += timedelta(days=1)
    body = scene("Mam kot.", earlier=[psa])
    got = app.post("/api/situations/feedback", json=body, headers=AUTH).json()
    kota = got["lines"][0]["correction"]
    assert [(e["outcome"], e["right"], e["by"]) for e in got["earlier"]] == [("missed", 0, kota)]
    assert [c["corrected"] for c in back(app)] == ["Mam kota."]

    right = [{"id": psa, "outcome": "right", "right": 1, "of": 3, "days": 3, "by": None}]
    right[0]["looked_up"] = False
    clock.now += timedelta(minutes=2)
    assert dismissing(app, kota) == right and back(app) == []
    assert dismissing(app, kota) == right
    # The feedback asked for again says the same.
    got = app.post("/api/situations/feedback", json=body, headers=AUTH).json()
    assert got["earlier"] == right and got["kept"] == 0
    assert back(app) == []

    missed_again = [{"id": psa, "outcome": "missed", "right": 0, "of": 3, "days": 0, "by": kota}]
    missed_again[0]["looked_up"] = False
    assert dismissing(app, kota, False) == missed_again
    assert [c["corrected"] for c in back(app)] == ["Mam kota."]
    clock.now += timedelta(days=4)
    assert [c["corrected"] for c in back(app)] == ["Mam kota."]


def test_taking_it_back_much_later_leaves_what_has_happened_since() -> None:
    _, engine, _ = client()
    psa = add(engine, "psa", "case", 5, "accusative")
    went(engine, psa, "right", NOW - timedelta(days=4))
    kota = add(engine, "kota", "case", 1, "accusative")
    got = corrections.dismiss(engine.conn, kota, NOW, day_start)
    assert got == [corrections.Went(psa, "right", 2, 10)]
    went(engine, psa, "right", NOW + timedelta(days=10))
    assert corrections.undismiss(engine.conn, kota) == []
    state = engine.conn.execute(
        "SELECT times_right, done_at IS NOT NULL FROM corrections WHERE id = ?", (psa,)
    ).fetchone()
    assert state == (3, 1)


def test_an_older_database_takes_the_new_columns(tmp_path: Any) -> None:
    path = str(tmp_path / "reader.db")
    conn = store.connect(path)
    for column in ("times_right", "due_at", "put_first", "replaced_by", "dismissed_at", "undo"):
        conn.execute(f"ALTER TABLE corrections DROP COLUMN {column}")
    conn.execute(
        "INSERT INTO corrections (language, source, grp, kind, written, corrected, note, at)"
        " VALUES ('pl', 'talk', 'tense', 'tense', 'x', 'y', '', ?)",
        (NOW.isoformat(),),
    )
    conn.commit()
    conn.close()
    (c,) = corrections.to_bring_back(store.connect(path), "pl", NOW)
    assert (c.corrected, c.right, c.first) == ("y", 0, 0)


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
    # One that never came up last time is led to early; the others aren't.
    assert "Start with" not in play_intro(with_one)
    owed = replace(with_one, earlier=(earlier, replace(earlier, id=5, first=1)))
    assert "Start with 2: in one of your first few lines" in play_intro(owed)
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
    assert got["correction"] == back(app)[0]["id"]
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
        made = corrections.NewCorrection("x", corrected, "", "", mistake)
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
