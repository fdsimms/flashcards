"""A role-play with the tutor: what it does in the place, and back at her table (acting.py)."""

import asyncio
from dataclasses import replace
from typing import Any

import pytest
from scripted import ENTRIES
from test_app import AUTH
from test_situations import CHECKER, TURN, client, playing

from franki_reader import acting
from franki_reader.acting import after, hear, on_pad, set_line, with_heard
from franki_reader.character_voices import voice_of_line
from franki_reader.describing import Picture
from franki_reader.gender import full_voices, wrong_gender_words
from franki_reader.languages import LANGUAGES
from franki_reader.picture_games import can_pick, rules_of, turn_schema
from franki_reader.played import NONE, SHOWN, TOLD, Fix, Fixing, Play
from franki_reader.situations import (
    TURN_SCHEMA,
    Conversation,
    Line,
    Roles,
    conversation_message,
    feedback_message,
    feedback_system,
    next_line,
    play_intro,
)

PIM = Roles("a student", "their Thai tutor", "Pim", "female")
GOALS = ("Say where it hurts", "Ask how often to take it", "Ask what it costs")
LIMES = Fix("เอามะนาวสามอันครับ", "เอามะนาวสามลูกครับ", "I'd like three limes.")
PRICE = Fix("ราคาอะไรครับ", "ราคาเท่าไหร่ครับ", "How much is it?")
PLAY = Play("At the pharmacy", "a customer", "The pharmacist", GOALS, ("The pills are 80 baht.",))


def there(*done: int) -> Picture:
    return Picture(3, game="play", play=replace(PLAY, done=done))


def table(fixing: Fixing) -> Picture:
    return Picture(3, game="play", play=replace(PLAY, part="table", fixing=fixing))


def talking(picture: Picture, *lines: Line) -> Conversation:
    return Conversation("th", "At the pharmacy", PIM, lines, picture=picture)


BOTH = Fixing((LIMES, PRICE))


# ==== In the place ====


def test_she_plays_who_is_there_and_is_told_what_is_done() -> None:
    conversation = talking(there(1), Line("them", "สวัสดีค่ะ"), Line("you", "ผมปวดหัวครับ"))
    message = conversation_message(conversation)
    assert "You play the pharmacist, a woman." in message
    assert "1. Say where it hurts (done)" in message and "2. Ask how often to take it\n" in message
    assert "The pills are 80 baht." in message
    intro = play_intro(conversation)
    assert "never step out of the part" in intro and "Pim" in intro
    assert "The word list (word | meaning" in intro


def test_once_everything_is_done_she_rounds_it_off() -> None:
    said = (Line("them", "สวัสดีค่ะ"), Line("you", "เท่าไหร่ครับ"))
    assert "Round it off" in conversation_message(talking(there(1, 2, 3), *said))
    assert "Round it off" not in conversation_message(talking(there(1, 2), *said))


def test_only_goals_that_are_new_and_there_count() -> None:
    clean = rules_of(there(1)).clean
    assert clean({"goals": [3, 1, 2, 9, True, "2"]}, there(1)) == {"goals": [2, 3]}
    assert clean(None, there()) == {"goals": []}


def test_the_feedback_hears_of_the_place_and_keeps_the_answer_out_of_its_notes() -> None:
    conversation = talking(there(1), Line("them", "สวัสดีค่ะ"), Line("you", "ผมปวดหัวครับ"))
    assert "never has the right words in it" in feedback_system(conversation)
    assert "the tutor played the pharmacist" in feedback_message(conversation)


def test_she_keeps_her_own_voice_in_any_costume() -> None:
    roles, chosen = {"name": "Pim", "gender": "female"}, full_voices(LANGUAGES["th"].voices)
    lesson = voice_of_line(Conversation("th", "x", PIM, ()), roles, {}, chosen)
    assert voice_of_line(talking(there()), roles, {"goals": []}, chosen) == lesson
    assert lesson != chosen["female"]  # that one's the friend's


# ==== At the table ====


@pytest.mark.parametrize(
    ("line", "heard"),
    [
        ("เอามะนาวสามลูกครับ", "right"),
        ("เอา มะนาว สามลูก", "right"),
        ("เอามะนาวสามอันครับ", "almost"),
        ("ไม่รู้ครับ", "hint"),
        ("ช่วยหน่อยครับ", "hint"),
        ("เอามะนาวสามผลครับ", None),
    ],
)
def test_what_a_line_did_is_worked_out_where_it_can_be(line: str, heard: str | None) -> None:
    assert hear(line, BOTH) == heard


def test_a_line_to_fix_that_asks_for_help_itself_is_not_asking_for_a_hint() -> None:
    help_me = Fixing((Fix("ช่วยหน่อยกระเป๋า", "ช่วยยกกระเป๋าหน่อยครับ", "Please help me with the bag."),))
    assert hear("ช่วยหน่อยยกกระเป๋า", help_me) is None
    # A tone mark makes another word.
    near = Fixing((Fix("ข้าว", "ขาว", "white"),))
    assert hear("ขาว", near) == "right" and hear("ข้าว", near) == "almost"


def test_help_comes_a_step_at_a_time_and_then_it_goes_on() -> None:
    assert after(BOTH, "right") == (Fixing(BOTH.fixes, 1), "own")
    shown, how = after(BOTH, "almost")
    assert shown.help == SHOWN and how == ""
    assert after(shown, "right")[1] == "help"
    told, _ = after(shown, "hint")
    assert told.help == TOLD
    once, how = after(told, "almost")
    assert once.tries == 1 and how == ""
    assert after(once, "almost") == (Fixing(BOTH.fixes, 1), "help")
    assert after(told, "hint") == (told, "") and after(shown, "other") == (shown, "")


def says(fixing: Fixing, text: str | None) -> dict[str, Any] | None:
    return set_line(with_heard(table(fixing), text))


def test_her_set_lines_say_where_it_is() -> None:
    def english(fixing: Fixing, text: str | None) -> str:
        line = says(fixing, text)
        assert line is not None
        return str(line["english"])

    one = Fixing((LIMES,))
    assert "one sentence" in english(one, None) and "two sentences" in english(BOTH, None)
    assert "nothing to fix" in english(Fixing(()), None)
    assert english(BOTH, LIMES.right) == "That's right. Now try this one."
    assert "really well" in english(one, LIMES.right)
    assert english(one, LIMES.said).startswith("Almost right.")
    assert english(one, "ไม่รู้") == "Take a look at this."
    shown = replace(one, help=SHOWN)
    assert LIMES.english in english(shown, "ไม่รู้")
    assert "next time" in english(replace(one, help=TOLD, tries=1), LIMES.said)
    assert says(one, "เอามะนาวสามผลครับ") is None


def test_every_set_line_is_a_womans() -> None:
    told = replace(BOTH, help=TOLD, fixes=(Fix("ก", "ข", "x"), Fix("ค", "ง", "y")))
    for fixing in (told, Fixing(()), Fixing(told.fixes), replace(told, help=SHOWN)):
        for text in (None, "ไม่รู้", "ก", "ข"):
            if line := says(fixing, text):
                assert not wrong_gender_words("th", line["line"], "female"), line["line"]


def test_the_pad_has_the_sentence_to_put_right_and_then_the_right_one() -> None:
    def pad(fixing: Fixing, text: str | None) -> str:
        picture = with_heard(table(fixing), text)
        return on_pad(picture, rules_of(picture).clean(None, picture))

    assert pad(BOTH, None) == LIMES.said
    assert pad(BOTH, "ไม่รู้") == LIMES.said
    assert pad(replace(BOTH, help=SHOWN), "ไม่รู้") == LIMES.right
    assert pad(BOTH, LIMES.right) == PRICE.said
    assert pad(Fixing((LIMES,)), LIMES.right) == LIMES.right
    assert on_pad(there(), {"goals": []}) == ""


def test_claude_judges_only_a_line_said_another_way_and_her_line_is_still_a_set_one() -> None:
    said = (Line("them", "มีประโยคหนึ่งค่ะ"), Line("you", "เอามะนาวสามผลครับ"))
    conversation = talking(table(BOTH), *said)
    answer = {**TURN, "line": "ดีมากค่ะ", "did": {"heard": "right"}, "done": True}
    play, seen = playing(answer)
    line, _, used = asyncio.run(next_line(play, ENTRIES, conversation, CHECKER))
    assert line["line"].startswith("ถูกแล้วค่ะ") and used.input_tokens
    assert line["did"] == {"heard": "right", "at": 1, "help": NONE, "tries": 0, "how": "own"}
    assert not line["done"]  # there's another to go
    message = conversation_message(seen[0])
    assert LIMES.said in message and LIMES.right in message

    play, _ = playing({**answer, "line": "ฉันอยากกิน", "did": {"heard": "other"}})
    line, _, _ = asyncio.run(next_line(play, ENTRIES, conversation, CHECKER))
    assert line["line"] == "ฉันอยากกิน" and line["did"]["at"] == 0


def test_it_ends_with_the_last_line_and_costs_nothing_where_it_can_be_told() -> None:
    play, seen = playing()
    one = table(Fixing((LIMES,)))
    said = (Line("them", "มีประโยคหนึ่งค่ะ"), Line("you", LIMES.right))
    line, unknown, used = asyncio.run(next_line(play, ENTRIES, talking(one, *said), CHECKER))
    assert line["done"] and not unknown and not used.cost_usd() and not seen
    line, _, _ = asyncio.run(next_line(play, ENTRIES, talking(one), CHECKER))
    assert not line["done"] and line["did"]["heard"] == "start"


def test_each_part_asks_claude_for_its_own() -> None:
    at_table = turn_schema(TURN_SCHEMA, table(BOTH))["properties"]["did"]
    assert list(at_table["properties"]) == ["heard"]
    assert list(turn_schema(TURN_SCHEMA, there())["properties"]["did"]["properties"]) == ["goals"]
    assert "judge what they've said" in play_intro(talking(table(BOTH))).lower()
    assert not can_pick("mango", there())


# ==== The API ====

SENT = {
    "title": "At the pharmacy",
    "you": "a customer",
    "who": "The pharmacist",
    "goals": list(GOALS),
    "facts": ["The pills are 80 baht."],
}


def body(lines: list[dict[str, str]], **play: Any) -> dict[str, Any]:
    roles = {"you": "a student", "them": "their Thai tutor", "name": "Pim", "gender": "female"}
    return {
        "language": "th",
        "scene": "At the pharmacy",
        "roles": roles,
        "lines": lines,
        "picture": {"game": "play", "things": 3, "play": {**SENT, **play}},
    }


def test_a_turn_says_which_goals_got_done_and_the_table_what_is_on_the_pad() -> None:
    play, _ = playing({**TURN, "line": "ฉันอยากกิน", "did": {"goals": [1]}})
    app = client(play)
    url = "/api/situations/turn"
    said = [{"speaker": "them", "text": "สวัสดีค่ะ"}, {"speaker": "you", "text": "ผมปวดหัวครับ"}]
    got = app.post(url, json=body(said, part="there"), headers=AUTH).json()
    assert got["game"] == "play" and got["did"] == {"goals": [1]} and "pad" not in got

    fixes = [{"said": LIMES.said, "right": LIMES.right, "english": LIMES.english}]
    got = app.post(url, json=body([], part="table", fixes=fixes), headers=AUTH).json()
    assert got["did"]["at"] == 0
    assert "".join(w["text"] for w in got["pad"]) == LIMES.said


def test_a_role_play_goes_with_its_own_game() -> None:
    app = client(playing()[0])
    sent = body([], part="there")
    sent["picture"]["game"] = "tell"
    assert app.post("/api/situations/turn", json=sent, headers=AUTH).status_code == 422
    sent["picture"] = {"game": "play", "things": 3}
    assert app.post("/api/situations/turn", json=sent, headers=AUTH).status_code == 422


def test_acting_rules_differ_only_where_the_parts_do() -> None:
    assert acting.rules_of(PLAY) is acting.THERE
    assert acting.rules_of(replace(PLAY, part="table")) is acting.TABLE
