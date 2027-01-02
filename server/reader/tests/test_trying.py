"""What the learner tries to say in a conversation (trying.py), and what each turn says they just said."""

import json
from dataclasses import replace
from datetime import datetime
from typing import Any

from test_app import AUTH
from test_generator import FakeClient, finish, response
from test_situations import FRIEND, TURN, client, playing

from franki_reader import trying
from franki_reader.corrections import Correction
from franki_reader.situations import (
    TURN_SCHEMA,
    Conversation,
    Line,
    claude_play,
    play_intro,
)
from franki_reader.trying import Missing

AT = datetime(2027, 1, 2)
YEAR = Correction(
    7, "situations", "word_order", "word_order", "เรียนปีหนึ่ง", "ผมเรียนมาหนึ่งปี", "มา goes first.", AT
)
SPICY = replace(YEAR, id=9, written="ไม่ชอบมาก", corrected="ไม่ค่อยชอบ", note="", first=1)
FISH = Missing("ปลาเผา", "grilled fish")
TALK = Conversation("th", "Just talk", FRIEND, (), friend=True)


def test_the_prompt_numbers_them_all_and_asks_what_was_just_said() -> None:
    intro = play_intro(replace(TALK, earlier=(YEAR, SPICY), missing=FISH))
    assert "1. เรียนปีหนึ่ง -> ผมเรียนมาหนึ่งปี (มา goes first.)" in intro
    assert "3. ปลาเผา (grilled fish)" in intro and "Start with 2:" in intro
    assert "`used`: the numbers of the ones the learner's latest line said right" in intro
    alone = play_intro(replace(TALK, missing=FISH))
    assert "1. ปลาเผา (grilled fish)" in alone and "got these wrong" not in alone


def test_nothing_is_asked_with_nothing_to_try() -> None:
    assert "`used`" not in play_intro(TALK)
    assert trying.note((), None) == "" and trying.with_used(TURN_SCHEMA, False) is TURN_SCHEMA


def test_what_was_said_is_read_by_its_number() -> None:
    earlier = (YEAR, SPICY)
    assert trying.read_used([2, 3, 2, 9, "1"], earlier, FISH) == ([9], True)
    assert trying.read_used([1, 3], earlier, None) == ([7], False)
    assert trying.read_used(None, earlier, FISH) == ([], False)


def test_claude_is_asked_for_it_in_the_schema() -> None:
    lines = (Line("them", "ว่าไง"), Line("you", "สบายดีครับ"))
    for conversation in (
        replace(TALK, lines=lines, missing=FISH),
        replace(TALK, lines=(), missing=FISH),
        replace(TALK, friend=False, roles=None, earlier=(YEAR,)),
    ):
        fake = FakeClient(response("end_turn", json.dumps(TURN)))
        finish(claude_play(fake)([], conversation, ""))  # type: ignore[arg-type]
        schema = fake.calls[0]["output_config"]["format"]["schema"]
        assert "used" in schema["properties"] and "used" in schema["required"]
    fake = FakeClient(response("end_turn", json.dumps(TURN)))
    finish(claude_play(fake)([], replace(TALK, lines=lines), ""))  # type: ignore[arg-type]
    assert "used" not in fake.calls[0]["output_config"]["format"]["schema"]["properties"]


def sent(**more: Any) -> dict[str, Any]:
    return {
        "language": "th",
        "scene": "Just talk",
        "roles": {"you": "a friend", "them": "a friend", "name": "Mali", "gender": "female"},
        "lines": [{"speaker": "them", "text": "กินอะไรมา"}, {"speaker": "you", "text": "ปลาเผาครับ"}],
        "partner": "friend",
        **more,
    }


def test_each_turn_says_what_was_just_said() -> None:
    word = {"word": " ปลาเผา ", "english": "grilled fish"}

    def turn(answer: dict[str, Any], **more: Any) -> tuple[dict[str, Any], Conversation]:
        # A line that doesn't fit is asked for again, so there are two.
        play, seen = playing(answer, answer)
        got = client(play).post("/api/situations/turn", json=sent(**more), headers=AUTH)
        return got.json(), seen[0]

    got, seen = turn({**TURN, "used": [1]}, missing=word)
    assert got["used"] == [] and got["used_word"] is True
    assert seen.missing == FISH
    # Theirs asks for it again, so nothing in it was understood.
    got, _ = turn({**TURN, "used": [1], "repeat": True}, missing=word)
    assert got["repeat"] and got["used_word"] is False
    # An older app, or nothing to try: nothing said of it.
    got, _ = turn(TURN)
    assert "used" not in got and "used_word" not in got
