"""A Just talk call about the evening before at the bar (last_night.py)."""

from dataclasses import replace
from typing import Any

from test_app import AUTH
from test_situations import FRIEND, TURN, client, playing

from franki_reader.last_night import LastNight, note
from franki_reader.situations import (
    Conversation,
    Line,
    conversation_message,
    feedback_message,
    play_intro,
)

NIGHT = LastNight(
    False,
    ("Her name is Ploy (พลอย).", "She loves dogs."),
    ("what she does", "where she's from"),
    "love dogs",
)
CALL = Conversation("th", "Just talk", FRIEND, (), friend=True, last_night=NIGHT)


def test_the_friend_asks_openly_and_gives_nothing_away() -> None:
    intro = play_intro(CALL)
    assert "You weren't there" in intro and "- She loves dogs." in intro
    assert "Never say any of it before the learner has" in intro
    assert "never found out what she does or where she's from, so don't ask about that" in intro
    assert "You love dogs too." in intro and "{" not in intro
    first = conversation_message(CALL)
    assert "how last night was and whether they met anyone" in first and "Ploy" not in first
    again = conversation_message(replace(CALL, last_night=replace(NIGHT, again=True)))
    assert "whether anyone they know was there" in again


def test_what_is_not_known_of_the_evening_is_left_out() -> None:
    bare = play_intro(replace(CALL, last_night=LastNight(False, ("She loves dogs.",))))
    assert "never found out" not in bare and "same for you" not in bare


def test_any_other_call_has_nothing_about_last_night() -> None:
    plain = replace(CALL, last_night=None)
    assert "Last night" not in play_intro(plain) and "last night" not in conversation_message(plain)


def test_the_feedback_knows_what_was_meant() -> None:
    lines = (Line("them", "สวัสดีค่ะ"), Line("you", "เขาชื่อพอยครับ"))
    assert "- Her name is Ploy (พลอย)." in feedback_message(replace(CALL, lines=lines))


def test_it_comes_with_a_call_to_the_friend_and_nobody_else() -> None:
    sent: dict[str, Any] = {
        "language": "th",
        "scene": "Just talk",
        "roles": {"you": "a friend", "them": "a friend", "name": "Mali", "gender": "female"},
        "lines": [],
        "partner": "friend",
        "last_night": {
            "again": False,
            "facts": list(NIGHT.facts),
            "missing": list(NIGHT.missing),
            "shared": "love dogs",
        },
    }
    play, seen = playing(TURN, TURN, TURN, TURN)
    http = client(play)
    assert http.post("/api/situations/turn", json=sent, headers=AUTH).status_code == 200
    assert seen[0].last_night == NIGHT
    http.post("/api/situations/turn", json={**sent, "partner": None}, headers=AUTH)
    assert seen[-1].last_night is None
    empty = {**sent, "last_night": {"again": False, "facts": []}}
    assert http.post("/api/situations/turn", json=empty, headers=AUTH).status_code == 422


def test_a_lesson_is_told_about_too_and_used() -> None:
    lesson = LastNight(False, ("ลูก counts fruit and balls.",), lesson=True)
    call = replace(CALL, last_night=lesson)
    intro = play_intro(call)
    assert "lesson with their tutor" in intro and "- ลูก counts fruit and balls." in intro
    assert (
        "bar" not in intro.split("The learner has just had a lesson")[1].split("What the lesson")[0]
    )
    assert "how their lesson was" in conversation_message(call)
    lines = (Line("them", "สวัสดีค่ะ"), Line("you", "เรียนลักษณนามครับ"))
    assert "What the learner's lesson was about" in feedback_message(replace(call, lines=lines))


def test_a_role_play_is_told_as_somewhere_they_went() -> None:
    acted = LastNight(False, ("They bought two tickets.",), lesson=True, acted=True)
    said = note(acted)
    assert "acted out a situation" in said and "- They bought two tickets." in said
    assert "how many" not in said
