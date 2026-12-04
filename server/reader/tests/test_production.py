import json
import random
from datetime import datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from scripted import ENTRIES, IN_RANGE
from scripted import ScriptedModel as AppModel
from test_app import AUTH, NOW, started
from test_generator import GOOD, MANGO, FakeClient, ScriptedModel, finish, response, run

from franki_reader import store
from franki_reader.app import create_app
from franki_reader.engine import Engine
from franki_reader.generator import TextRequest, Usage
from franki_reader.production import (
    AttemptRequest,
    ProductionFailed,
    attempt_message,
    claude_attempt,
    clean_attempt,
)

COST = Usage(1_000_000, 0, 0, 0, "claude-sonnet-5-5")  # $2

TRANSLATION = AttemptRequest(
    "pl",
    "translate",
    "Potrzebuję narzędzie.",
    english="I need a tool.",
    reference="Potrzebuję narzędzia.",
)
JUDGED = {
    "verdict": "almost",
    "corrected": "Potrzebuję narzędzia.",
    "english": "I need a tool.",
    "notes": ["Potrzebować takes the genitive: narzędzia."],
    "hints": ["The noun after the verb is in the wrong case."],
}


def client(check_attempt: Any = None) -> tuple[TestClient, int]:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, ENTRIES, NOW)
    generated = run(ScriptedModel(GOOD, GOOD, GOOD), TextRequest("food", (MANGO,)))
    text_id = store.save_text(conn, store.add_topic(conn, "food", NOW).id, generated, [], 0.95, NOW)
    engine = Engine(
        conn, AppModel(IN_RANGE).ask_for, None, lambda: datetime(2026, 10, 19, 9), random.Random(1)
    )
    app = create_app(engine, "open sesame", check_attempt=check_attempt)
    return started(app), text_id


# ==== Cleaning what Claude sent ====


def test_a_slip_is_corrected_with_its_notes() -> None:
    assert clean_attempt(JUDGED, TRANSLATION) == JUDGED


def test_a_hint_that_gives_the_fix_away_is_dropped() -> None:
    hints = ["It should be narzędzia.", "The noun after Potrzebuję is in the wrong case.", " ", 5]
    cleaned = clean_attempt({**JUDGED, "hints": hints}, TRANSLATION)
    # The first names a word of the correction the learner didn't write; the second names only theirs.
    assert cleaned is not None
    assert cleaned["hints"] == ["The noun after Potrzebuję is in the wrong case."]


def test_a_hint_in_plain_english_is_kept_though_the_fix_shares_its_little_words() -> None:
    german = AttemptRequest("de", "translate", "Ich gehe Schule.", english="I go to school.")
    hints = [
        "A preposition is missing in this sentence.",  # "in" is the hint's English, not the fix
        'Use "in" before the school.',  # quoted: named
        "It should be in die Schule.",  # the correction written out
    ]
    cleaned = clean_attempt(
        {**JUDGED, "corrected": "Ich gehe in die Schule.", "hints": hints}, german
    )
    assert cleaned is not None and cleaned["hints"] == [
        "A preposition is missing in this sentence."
    ]
    english = AttemptRequest("en", "translate", "I school.", english="I went to school.")
    cleaned = clean_attempt(
        {
            **JUDGED,
            "corrected": "I went to school.",
            "hints": ["A verb is missing.", 'Add "went".'],
        },
        english,
    )
    assert cleaned is not None and cleaned["hints"] == ["A verb is missing."]


def test_a_hint_that_gives_the_fix_away_is_dropped_in_thai_and_japanese_too() -> None:
    thai = AttemptRequest("th", "translate", "ฉันไปตลาดพรุ่งนี้", english="I will go to the market.")
    hints = [
        "Something about the future is missing.",
        "Put จะ before the verb.",  # the fix, inside no spaces at all
        "The word ไป is fine here.",  # the learner's own word
    ]
    cleaned = clean_attempt({**JUDGED, "corrected": "ฉันจะไปตลาดพรุ่งนี้", "hints": hints}, thai)
    assert cleaned is not None
    assert cleaned["hints"] == [
        "Something about the future is missing.",
        "The word ไป is fine here.",
    ]
    japanese = AttemptRequest("ja", "translate", "私は本読みます", english="I read a book.")
    hints = ["A particle is missing after the book.", "Add を after 本."]
    cleaned = clean_attempt({**JUDGED, "corrected": "私は本を読みます", "hints": hints}, japanese)
    assert cleaned is not None and cleaned["hints"] == ["A particle is missing after the book."]


def test_a_right_answer_has_no_hints_and_a_missing_list_is_none() -> None:
    right = clean_attempt({**JUDGED, "verdict": "right"}, TRANSLATION)
    assert right is not None and right["hints"] == []
    older = clean_attempt({k: v for k, v in JUDGED.items() if k != "hints"}, TRANSLATION)
    assert older is not None and older["hints"] == []


def test_a_right_answer_keeps_the_learners_own_words() -> None:
    answer = {**JUDGED, "verdict": "right", "corrected": "Potrzebuję narzędzia!"}
    cleaned = clean_attempt(answer, TRANSLATION)
    assert cleaned is not None and cleaned["corrected"] == "Potrzebuję narzędzie."


@pytest.mark.parametrize(
    "answer",
    [
        {**JUDGED, "verdict": "great"},
        {**JUDGED, "corrected": ""},
        {**JUDGED, "corrected": "Potrzebuję — narzędzia."},
        {**JUDGED, "english": None},
    ],
)
def test_an_answer_that_cant_be_used_is_none(answer: dict[str, Any]) -> None:
    assert clean_attempt(answer, TRANSLATION) is None


def test_notes_are_trimmed_to_three() -> None:
    answer = {**JUDGED, "notes": ["a", " ", "b", "c", "d", 5]}
    cleaned = clean_attempt(answer, TRANSLATION)
    assert cleaned is not None and cleaned["notes"] == ["a", "b", "c"]


def test_messages_carry_what_was_asked() -> None:
    message = attempt_message(TRANSLATION)
    assert "Asked to say: I need a tool." in message
    assert "Written for the exercise: Potrzebuję narzędzia." in message
    assert "The learner wrote: Potrzebuję narzędzie." in message


# ==== Claude's calls ====


def test_claude_checks_a_translation() -> None:
    fake = FakeClient(response("end_turn", json.dumps(JUDGED)))
    answer, used = finish(claude_attempt(fake)(TRANSLATION))  # type: ignore[arg-type]
    assert answer == JUDGED
    assert used.cost_usd() > 0
    assert "version written for the exercise" in fake.calls[0]["system"]


def test_an_answer_cut_off_fails_with_its_cost() -> None:
    fake = FakeClient(response("max_tokens", "{"))
    with pytest.raises(ProductionFailed) as e:
        finish(claude_attempt(fake)(TRANSLATION))  # type: ignore[arg-type]
    assert e.value.usage.cost_usd() > 0


# ==== The API ====


def test_checks_a_translation_and_keeps_its_cost() -> None:
    seen: list[AttemptRequest] = []

    async def check(request: AttemptRequest) -> tuple[dict[str, Any], Usage]:
        seen.append(request)
        return JUDGED, COST

    app, _ = client(check)
    body = {
        "kind": "translate",
        "language": "pl",
        "attempt": " Potrzebuję narzędzie. ",
        "english": " I need a tool. ",
        "reference": "Potrzebuję narzędzia.",
    }
    got = app.post("/api/production/check", json=body, headers=AUTH)
    assert got.json() == JUDGED
    assert seen == [TRANSLATION]
    costs = app.get("/api/costs", headers=AUTH).json()["production"]
    assert costs["asked"] == 1 and costs["cost_usd"] == 2.0


def test_a_translation_needs_its_english_and_there_is_no_sentence_kind() -> None:
    async def check(request: AttemptRequest) -> tuple[dict[str, Any], Usage]:
        return JUDGED, COST

    app, _ = client(check)
    body = {"kind": "translate", "language": "pl", "attempt": "Tak."}
    assert app.post("/api/production/check", json=body, headers=AUTH).status_code == 422
    # A sentence with a word (Use today's words) was removed; an older app's request is refused.
    old = {"kind": "sentence", "language": "pl", "attempt": "Tak.", "english": "Yes."}
    assert app.post("/api/production/check", json=old, headers=AUTH).status_code == 422


def test_without_claude_it_says_so() -> None:
    app, _ = client()
    body = {"kind": "translate", "language": "de", "attempt": "Wir warten.", "english": "We wait."}
    got = app.post("/api/production/check", json=body, headers=AUTH)
    assert got.status_code == 503 and "ANTHROPIC_API_KEY" in got.json()["detail"]


def test_a_failed_check_keeps_what_it_cost() -> None:
    async def check(request: AttemptRequest) -> tuple[dict[str, Any], Usage]:
        raise ProductionFailed("Claude didn't check this. Try again in a moment.", COST)

    app, _ = client(check)
    body = {"kind": "translate", "language": "de", "attempt": "Wir warten.", "english": "We wait."}
    got = app.post("/api/production/check", json=body, headers=AUTH)
    assert got.status_code == 503 and got.json()["detail"].startswith("Claude didn't check")
    assert app.get("/api/costs", headers=AUTH).json()["production"]["asked"] == 1


def test_needs_the_passphrase() -> None:
    app, _ = client()
    assert app.post("/api/production/check", json={}).status_code == 401


# ==== A sentence pattern ====

FRAME = AttemptRequest("th", "frame", "ขอ___หน่อย", english="Can I have ___?", meaning="food, thing")
FRAME_JUDGED = {
    "verdict": "almost",
    "corrected": "ขอ___ด้วย",
    "english": "Could I have ___ too?",
    "notes": ["ด้วย asks for more of something."],
    "hints": ["The ending says please, not also."],
}


def test_a_pattern_is_asked_with_its_english_and_the_kinds_of_word_that_fill_it() -> None:
    message = attempt_message(FRAME)
    assert "Language: Thai" in message
    assert "Meant to say: Can I have ___?" in message
    assert "Kinds of word that go in the gap: food, thing" in message
    assert "The learner wrote: ขอ___หน่อย" in message


def test_a_corrected_pattern_keeps_its_gap_once() -> None:
    assert clean_attempt(FRAME_JUDGED, FRAME) is not None
    for corrected in ("ขอน้ำด้วย", "ขอ___และ___ด้วย"):
        assert clean_attempt({**FRAME_JUDGED, "corrected": corrected}, FRAME) is None
    assert clean_attempt({**FRAME_JUDGED, "english": "Could I have water too?"}, FRAME) is None


def test_a_right_pattern_is_returned_as_written() -> None:
    answer = clean_attempt({**FRAME_JUDGED, "verdict": "right", "corrected": "x"}, FRAME)
    assert answer is not None and answer["corrected"] == "ขอ___หน่อย" and answer["hints"] == []


def test_claude_checks_a_pattern_with_the_pattern_prompt() -> None:
    fake = FakeClient(response("end_turn", json.dumps(FRAME_JUDGED)))
    answer, _ = finish(claude_attempt(fake)(FRAME))  # type: ignore[arg-type]
    assert answer["corrected"] == "ขอ___ด้วย"
    assert "sentence pattern" in fake.calls[0]["system"]


def test_a_pattern_is_checked_against_its_english() -> None:
    async def check(request: AttemptRequest) -> tuple[dict[str, Any], Usage]:
        return FRAME_JUDGED, COST

    app, _ = client(check)
    body = {"kind": "frame", "language": "th", "attempt": "ขอ___หน่อย", "meaning": "food"}
    assert app.post("/api/production/check", json=body, headers=AUTH).status_code == 422
    got = app.post(
        "/api/production/check", json={**body, "english": "Can I have ___?"}, headers=AUTH
    )
    assert got.status_code == 200 and got.json() == FRAME_JUDGED


def test_the_learners_speaker_goes_with_the_check() -> None:
    seen: list[AttemptRequest] = []

    async def check(request: AttemptRequest) -> tuple[dict[str, Any], Usage]:
        seen.append(request)
        return JUDGED, COST

    app, _ = client(check)
    body = {
        "kind": "translate",
        "language": "pl",
        "attempt": "Byłam tam.",
        "english": "I was there.",
    }
    for speaker in ("feminine", None):
        sent = {**body, "speaker": speaker} if speaker else body
        assert app.post("/api/production/check", json=sent, headers=AUTH).status_code == 200
    assert [r.learner for r in seen] == ["female", None]
