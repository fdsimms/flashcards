"""A drill with the tutor: what the learner's line did, what she says to it and asks next (drilling.py)."""

import asyncio
from dataclasses import replace
from typing import Any

import pytest
from scripted import ENTRIES
from test_app import AUTH
from test_situations import CHECKER, TURN, client, playing

from franki_reader import drilling
from franki_reader.character_voices import voice_of_line
from franki_reader.describing import Picture
from franki_reader.drilled import Drill, Kind, Round, Sentence, has_word
from franki_reader.drilling import after, hear, on_pad, set_line, with_heard
from franki_reader.gender import full_voices, wrong_gender_words
from franki_reader.languages import LANGUAGES
from franki_reader.picture_games import can_pick, turn_schema
from franki_reader.played import NONE, SHOWN, TOLD
from franki_reader.situations import (
    TURN_SCHEMA,
    Conversation,
    Line,
    Roles,
    conversation_message,
    next_line,
    play_intro,
)

PIM = Roles("a student", "their Thai tutor", "Pim", "female")


def made(id: int, ask: str, answer: str, word: str = "แล้ว", kind: Kind = "picture") -> Round:
    return Round(
        id, kind, word, "already", Sentence(ask, f"ask {id}"), Sentence(answer, f"answer {id}")
    )


ATE = replace(made(1, "กินข้าวหรือยังคะ", "กินแล้ว"), also=("กินข้าวแล้ว",), glosses=(("กิน", "to eat"),))
NOT_HUNGRY = made(2, "ยังหิวอยู่ไหมคะ", "ไม่หิวแล้ว", "ไม่...แล้ว", "change")
TODAY = made(3, "วันนี้ทำอะไรบ้างคะ", "ทำงานแล้วกลับบ้าน", kind="free")
FIXED = Sentence("ผมไปตลาดแล้วกลับบ้าน", "I went to the market and then home.")


def drill(now: Round | None = ATE, then: Round | None = NOT_HUNGRY, **more: Any) -> Picture:
    return Picture(1, game="drill", drill=Drill("แล้ว", now, then, **more))


def says(picture: Picture, text: str | None) -> dict[str, Any] | None:
    return set_line(with_heard(picture, text))


def turn(picture: Picture, text: str | None, *answers: dict[str, Any]) -> dict[str, Any]:
    lines = () if text is None else (Line("them", "ค่ะ"), Line("you", text))
    play, seen = playing(*answers)
    got, _, _ = asyncio.run(
        next_line(
            play, ENTRIES, Conversation("th", "A drill", PIM, lines, picture=picture), CHECKER
        )
    )
    assert len(seen) == len(answers)
    return got


def heard(what: str, right: str = "", english: str = "", line: str = "อยากกิน") -> dict[str, Any]:
    return {
        **TURN,
        "line": line,
        "english": "How nice.",
        "did": {"heard": what, "right": right, "english": english},
    }


# ==== What a line did ====


@pytest.mark.parametrize(
    ("line", "did"),
    [
        ("กินแล้วครับ", "right"),
        ("ผมกินแล้ว", "right"),
        ("กิน ข้าว แล้ว ค่ะ", "right"),
        ("กินข้าว", None),
        ("ช่วยหน่อยครับ", "hint"),
        ("ไม่รู้ครับ", "hint"),
        ("ไม่รู้แล้ว", None),
    ],
)
def test_what_a_line_did(line: str, did: str | None) -> None:
    picture = drill()
    assert picture.drill and hear(line, picture.drill) == did


def test_a_pattern_has_both_its_parts_in_order() -> None:
    assert has_word("ตอนนี้ไม่หิวแล้ว", "ไม่...แล้ว") and has_word("ไม่ หิว แล้ว", "ไม่…แล้ว")
    assert not has_word("หิวแล้วไม่", "ไม่...แล้ว") and not has_word("ไม่หิว", "ไม่...แล้ว")


# ==== What comes next ====


def test_help_comes_a_step_at_a_time_and_then_it_moves_on() -> None:
    at = drill().drill
    assert at is not None
    at, how = after(at, "almost")
    assert (at.help, how) == (SHOWN, "")
    at, how = after(at, "hint")
    assert (at.help, at.tries, how) == (TOLD, 0, "")
    at, how = after(at, "almost")
    assert (at.help, at.tries, how) == (TOLD, 1, "")
    assert after(at, "almost")[1] == "missed"
    assert after(at, "right")[1] == "help"
    assert after(replace(at, help=NONE), "right")[1] == "own"
    assert after(at, "other") == (at, "")


def test_their_own_sentence_is_said_the_right_way_at_once() -> None:
    at = drill(TODAY, None).drill
    assert at is not None
    then, _ = after(at, "almost", FIXED)
    assert (then.help, then.fixed) == (TOLD, FIXED)
    assert after(at, "hint")[0].help == SHOWN


# ==== What she says ====


def test_it_starts_with_what_is_drilled_and_the_first_question() -> None:
    got = turn(drill(None, ATE), None)
    assert got["line"] == "วันนี้มาฝึกคำว่าแล้วกันค่ะ กินข้าวหรือยังคะ"
    assert got["did"] == {
        "heard": "start", "asks": 1, "help": 0, "tries": 0, "how": "", "fixed": None,
    }  # fmt: skip
    counting = Picture(1, game="drill", drill=Drill("Counting things", None, ATE))
    assert (says(counting, None) or {})["line"].startswith("วันนี้มาฝึกพูดกันค่ะ ")


def test_a_right_answer_is_praised_and_the_next_one_asked_without_claude() -> None:
    got = turn(drill(turn=1), "กินแล้วครับ")
    assert got["line"] == "ถูกต้องค่ะ ยังหิวอยู่ไหมคะ" and not got["done"]
    assert got["did"]["asks"] == 2 and got["did"]["how"] == "own"
    last = turn(drill(then=None), "กินแล้วครับ")
    assert last["line"] == "ใช่ค่ะ วันนี้เก่งมากค่ะ" and last["done"]


def test_help_shows_how_it_is_said_and_then_says_it() -> None:
    first = turn(drill(), "ช่วยหน่อยครับ")
    assert first["line"] == "ลองดูตรงนี้นะคะ" and first["did"]["asks"] == 1
    picture = drill(help=SHOWN)
    told = turn(picture, "ไม่รู้ครับ")
    assert "กินแล้ว" in told["line"] and told["did"]["help"] == TOLD
    assert on_pad(picture, told["did"]) == "กินแล้ว" and on_pad(drill(), first["did"]) == ""


def test_claude_hears_what_was_not_written_down() -> None:
    other_way = turn(drill(), "เพิ่งกินข้าวไปแล้วครับ", heard("right"))
    assert other_way["line"] == "ใช่ค่ะ ยังหิวอยู่ไหมคะ"
    wrong = turn(drill(), "แล้วกิน", heard("almost", "กินแล้ว", "I've eaten."))
    assert wrong["line"] == "เกือบถูกแล้วค่ะ ลองดูตรงนี้นะคะ" and wrong["did"]["help"] == SHOWN


def test_a_right_answer_without_the_word_is_asked_for_with_it() -> None:
    got = turn(drill(), "กินข้าวเสร็จครับ", heard("right"))
    assert got["did"]["heard"] == "without" and got["line"] == "ลองใช้คำว่าแล้วด้วยนะคะ"
    pattern = turn(drill(NOT_HUNGRY, None), "อิ่มครับ", heard("right"))
    assert pattern["line"] == "ลองดูตรงนี้นะคะ" and not pattern["done"]


def test_she_answers_what_they_say_about_themselves() -> None:
    got = turn(drill(TODAY, ATE), "ไปตลาดแล้วกลับบ้านครับ", heard("right"))
    assert got["line"] == "อยากกิน กินข้าวหรือยังคะ"
    picture = drill(TODAY, ATE)
    off = turn(picture, "แล้วไปตลาดกลับบ้าน", heard("almost", FIXED.thai, FIXED.english))
    assert FIXED.thai in off["line"] and off["did"]["fixed"]["thai"] == FIXED.thai
    assert on_pad(picture, off["did"]) == FIXED.thai
    back = turn(drill(TODAY, ATE, help=TOLD, fixed=FIXED), "ไปตลาดแล้วกลับบ้าน")
    assert back["did"]["how"] == "help" and back["did"]["fixed"] is None


@pytest.mark.parametrize("right", ["", "I went", "ไปตลาด กลับบ้าน"])
def test_a_correction_that_cannot_be_said_back_is_left_out(right: str) -> None:
    got = turn(drill(TODAY, ATE), "แล้วไปตลาด", heard("almost", right, "I went."))
    assert got["did"]["fixed"] is None and got["did"]["help"] == SHOWN


def test_a_question_of_theirs_is_answered_and_the_round_waits() -> None:
    got = turn(drill(), "แปลว่าอะไรครับ", heard("other", line="อยากกินอยากกิน"))
    assert got["line"] == "อยากกินอยากกิน"
    assert got["did"]["asks"] == 1 and got["did"]["help"] == NONE


def test_one_that_never_came_right_moves_on_and_is_not_praised() -> None:
    got = turn(drill(help=TOLD, tries=1), "แล้วกิน", heard("almost", "กินแล้ว", "I've eaten."))
    assert got["did"]["how"] == "missed" and got["line"].startswith("ไม่เป็นไรค่ะ ")


def test_every_line_she_says_is_a_womans() -> None:
    pictures = [
        drill(None, ATE),
        *(drill(help=h, tries=t) for h in (NONE, SHOWN, TOLD) for t in (0, 1)),
    ]
    for picture in pictures:
        assert picture.drill is not None
        for what in ("right", "almost", "without", "hint"):
            did = drilling._did(picture.drill, what, None)
            got = drilling.line_of(picture, did, None)
            assert got and not wrong_gender_words("th", got["line"], "female")


# ==== What Claude is told ====


def test_claude_is_told_the_round_and_asked_what_the_line_did() -> None:
    said = (Line("them", TODAY.ask.thai), Line("you", "ไปตลาด"))
    conversation = Conversation("th", "A drill", PIM, said, picture=drill(TODAY, ATE, help=TOLD))
    message = conversation_message(conversation)
    assert TODAY.ask.thai in message and TODAY.answer.thai in message
    assert "own life" in message and "saying it back" in message
    intro = play_intro(conversation)
    assert "Pim" in intro and "The word list (word | meaning" in intro
    schema = turn_schema(TURN_SCHEMA, drill())
    assert schema["properties"]["did"]["required"] == ["heard", "right", "english"]


def test_she_has_the_tutors_voice_and_no_picture_is_found_for_it() -> None:
    chosen = full_voices(LANGUAGES["th"].voices)
    roles = {"name": "Pim", "gender": "female"}
    conversation = Conversation("th", "A drill", PIM, (), picture=drill())
    assert voice_of_line(conversation, roles, {}, chosen) != chosen["female"]  # the friend's
    assert not can_pick("cat", drill())


# ==== The API ====

BODY = {
    "id": 1,
    "kind": "picture",
    "word": "แล้ว",
    "use": "already",
    "ask": {"thai": "กินข้าวหรือยังคะ", "english": "Have you eaten?"},
    "answer": {"thai": "กินแล้ว", "english": "I have."},
}


def asked(**more: Any) -> dict[str, Any]:
    return {
        "language": "th",
        "scene": "A drill",
        "roles": {"you": "a student", "them": "their tutor", "name": "Pim", "gender": "female"},
        "lines": [{"speaker": "them", "text": "ค่ะ"}, {"speaker": "you", "text": "ไม่รู้ครับ"}],
        "picture": {"game": "drill", "things": 1, "drill": {"title": "แล้ว", **more}},
    }


def test_the_app_gets_what_a_line_did_and_the_sentence_for_the_pad() -> None:
    play, seen = playing()
    app = client(play)
    url = "/api/situations/turn"
    got = app.post(url, json=asked(now=BODY, help=SHOWN), headers=AUTH)
    assert got.status_code == 200, got.text
    assert got.json()["did"]["help"] == TOLD and not seen
    assert "".join(w["text"] for w in got.json()["pad"]) == "กินแล้ว"
    assert app.post(url, json=asked(), headers=AUTH).status_code == 422
    other = asked(now=BODY)
    other["picture"]["game"] = "tell"
    assert app.post(url, json=other, headers=AUTH).status_code == 422
