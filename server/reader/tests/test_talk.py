"""One-minute talk (talk.py): the words the app counts, what's worth fixing, and what is kept."""

import json
from typing import Any

from test_app import AUTH
from test_corrections import COST, NOW, client
from test_generator import FakeClient, finish, response

from franki_reader import corrections, talk
from franki_reader.generator import Usage
from franki_reader.lexicon import lexicon_from
from franki_reader.situations import SituationFailed
from franki_reader.talk import Talk, claude_talk, clean_fixes, message, system

CHECKER = lexicon_from([], "pl")
SAID = "w weekend byłem w dom yyy oglądałem film potem ja jeść obiad z rodzina"


def fix(said: str, corrected: str, kind: str = "", case: str = "", **more: Any) -> dict[str, Any]:
    return {
        "said": said,
        "corrected": corrected,
        "corrected_english": "What it says.",
        "note": "Why.",
        "kind": kind,
        "case": case,
        "governor": "",
        **more,
    }


HOME = fix("byłem w dom", "byłem w domu", "case", "locative", governor="w")
FAMILY = fix("ja jeść obiad z rodzina", "jadłem obiad z rodziną", "verb_form")


def checking(*answers: Any) -> tuple[Any, list[Talk]]:
    seen: list[Talk] = []
    queue = list(answers)

    async def check(said: Talk) -> tuple[dict[str, Any], Usage]:
        seen.append(said)
        answer = queue.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return {"fixes": answer}, COST

    return check, seen


def body(**more: Any) -> dict[str, Any]:
    return {"language": "pl", "topic": "Your weekend", "text": SAID, **more}


def test_a_talk_comes_back_as_its_words_and_what_to_fix() -> None:
    check, seen = checking([HOME, FAMILY])
    app, engine, _ = client(check_talk=check)
    got = app.post("/api/talk", json=body(text=f"  {SAID}  "), headers=AUTH)
    assert got.status_code == 200, got.text
    out = got.json()
    assert out["words"] == SAID.split()
    assert [f["corrected"] for f in out["fixes"]] == ["byłem w domu", "jadłem obiad z rodziną"]
    assert out["fixes"][0]["mistake"]["case"] == "locative"
    assert out["fixes"][0]["correction"]
    assert (seen[0].topic, seen[0].text, seen[0].learner) == ("Your weekend", SAID, None)
    # Kept for the Mistakes page and the weekly review, as a mistake made in a talk.
    back = app.get("/api/corrections?language=pl", headers=AUTH).json()["corrections"]
    assert {(c["source"], c["corrected"]) for c in back} == {
        ("talk", "byłem w domu"),
        ("talk", "jadłem obiad z rodziną"),
    }
    week = app.get("/api/week?language=pl&start=2026-12-14T04:00:00", headers=AUTH).json()
    assert sum(m["count"] for m in week["talk"]) == 2 and week["situations"] == []
    spent = engine.conn.execute("SELECT feature, cost_usd FROM call_costs").fetchall()
    assert [f for f, _ in spent] == ["talk"] and spent[0][1] > 0


def test_a_day_that_only_counts_the_words_asks_claude_nothing() -> None:
    check, seen = checking()
    app, _, _ = client(check_talk=check)
    out = app.post("/api/talk", json=body(fix=False), headers=AUTH).json()
    assert (len(out["words"]), out["fixes"], seen) == (len(SAID.split()), [], [])
    # So it works with no key on the server too.
    nokey, _, _ = client()
    assert nokey.post("/api/talk", json=body(fix=False), headers=AUTH).status_code == 200
    refused = nokey.post("/api/talk", json=body(), headers=AUTH)
    assert refused.status_code == 503 and "check your talk" in refused.json()["detail"]


def test_a_failed_check_says_so_and_its_cost_is_kept() -> None:
    check, _ = checking(SituationFailed("Claude didn't answer. Try again in a moment.", COST))
    app, engine, _ = client(check_talk=check)
    got = app.post("/api/talk", json=body(), headers=AUTH)
    assert got.status_code == 503
    assert got.json()["detail"] == "Claude didn't answer. Try again in a moment."
    assert engine.conn.execute("SELECT COUNT(*) FROM call_costs").fetchone() == (1,)
    assert corrections.to_bring_back(engine.conn, "pl", NOW) == []


def test_only_fixes_of_what_was_said_are_shown() -> None:
    said = Talk("pl", "Your weekend", SAID)
    unusable = [
        fix("byłam w dom", "byłam w domu"),  # not in the talk as written
        fix("oglądałem film", "oglądałem film"),  # changes nothing
        fix("oglądałem film", "oglądałem — film"),
        fix("oglądałem film", "obejrzałem film", corrected_english=" "),
        "nonsense",
    ]
    assert clean_fixes({"fixes": unusable}, said, CHECKER) == []
    # One sentence is corrected once, and only the first two are kept.
    many = [HOME, fix("w dom", "do domu"), FAMILY, fix("oglądałem film", "obejrzałem film")]
    assert [f["said"] for f in clean_fixes({"fixes": many}, said, CHECKER)] == [
        HOME["said"],
        FAMILY["said"],
    ]
    # A fix Claude named no kind for is shown, but isn't counted as a mistake.
    plain = clean_fixes({"fixes": [fix("oglądałem film", "obejrzałem film")]}, said, CHECKER)
    assert plain[0]["mistake"] is None and talk.corrections_of(plain) == {}


def test_the_prompt_says_whose_forms_are_right() -> None:
    said = Talk("th", "Your weekend", "ผมไปตลาด", "male")
    assert "ผม and ครับ are right for him" in system(said)
    assert "The learner is" not in system(Talk("th", "Your weekend", "ไปตลาด"))
    assert message(said).endswith("What the phone wrote down:\nผมไปตลาด")
    assert "at most 2" in system(said)


def test_claude_is_asked_for_the_fixes_alone() -> None:
    fake = FakeClient(response("end_turn", json.dumps({"fixes": [HOME]})))
    answer, _ = finish(claude_talk(fake)(Talk("pl", "Your weekend", SAID)))  # type: ignore[arg-type]
    assert answer == {"fixes": [HOME]}
    sent = fake.calls[0]
    assert SAID in sent["messages"][0]["content"] and "Your weekend" not in sent["system"]


def test_a_fix_brings_the_words_it_needed() -> None:
    # One they already had in the sentence isn't suggested.
    words = [{"word": "obiad", "english": "dinner"}, {"word": "kolacja", "english": "supper"}]
    one = fix("potem ja jeść obiad z rodzina", "potem jadłem kolację", new_words=words)
    said = Talk("pl", "Your weekend", SAID)
    [got] = clean_fixes({"fixes": [one]}, said, CHECKER)
    assert got["new_words"] == words[1:]
