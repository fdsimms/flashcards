"""Describing a picture: what a friend's line changes in their drawing (describing.py)."""

import asyncio
import json
from dataclasses import replace
from typing import Any

from scripted import ENTRIES
from test_app import AUTH
from test_generator import FakeClient, finish, response
from test_situations import CHECKER, COST, SCENE, TURN, client, playing

from franki_reader.describing import (
    HOLDERS,
    STATES,
    THINGS,
    Picture,
    Placed,
    can_be,
    changed,
    clean_draw,
    clean_said,
    intro,
    told,
    turn_parts,
)
from franki_reader.generator import Usage
from franki_reader.lexicon import Entry
from franki_reader.situations import (
    Conversation,
    Line,
    Roles,
    claude_feedback,
    claude_play,
    clean_feedback,
    conversation_message,
    feedback_message,
    next_line,
    play_intro,
)

MALI = Roles("a friend", "a friend", "Mali", "female")
CAT = Placed("cat", "under", "table", "sleeping")
DRAWN = (Placed("table"), CAT)


def picture_talk(picture: Picture, *lines: tuple[str, str]) -> Conversation:
    said = tuple(Line(s, t) for s, t in lines)  # type: ignore[arg-type]
    return Conversation("th", SCENE, MALI, said, picture=picture)


def change(thing: str, **rest: Any) -> dict[str, Any]:
    """A change as Claude writes one: every field, the ones it leaves empty."""
    return {"thing": thing, "place": "", "of": "", "state": "", "color": "", "gone": False, **rest}


# ==== What a line changes ====


def test_a_thing_on_another_brings_it_when_it_isnt_drawn_yet() -> None:
    got = clean_draw([change("cat", place="under", of="table", state="sleeping")], ())
    assert got == [
        {"thing": "table"},
        {"thing": "cat", "state": "sleeping", "place": "under", "of": "table"},
    ]
    # With the table there already, only the cat is new.
    assert len(clean_draw([change("cat", place="on", of="table")], (Placed("table"),))) == 1


def test_what_cant_be_drawn_is_left_out() -> None:
    assert clean_draw([change("lamp"), "cat", None, {}], ()) == []
    assert clean_draw("cat", ()) == []
    # A door has no color, a cat isn't open, and nobody stands on a table.
    assert clean_draw([change("door", state="sleeping", color="red")], ()) == [{"thing": "door"}]
    assert clean_draw([change("man", place="on", of="table")], ()) == [
        {"thing": "man", "place": "floor"}
    ]


def test_a_change_that_changes_nothing_is_left_out() -> None:
    assert clean_draw([change("cat", place="under", of="table"), change("table")], DRAWN) == []
    assert clean_draw([change("dog", gone=True)], DRAWN) == []
    assert clean_draw([change("cat", state="running")], DRAWN) == [
        {"thing": "cat", "state": "running"}
    ]


def test_a_change_leaves_the_rest_as_it_was() -> None:
    assert changed(DRAWN, {"thing": "cat", "state": "sitting"})[1] == replace(CAT, state="sitting")
    assert changed(DRAWN, {"thing": "cat", "place": "floor"})[1] == Placed("cat", state="sleeping")
    # What was under the table is still in the room once the table is rubbed out.
    assert changed(DRAWN, {"thing": "table", "gone": True}) == (Placed("cat", state="sleeping"),)


def test_nothing_can_end_up_in_itself() -> None:
    """Only furniture holds a thing that can hold something, so no chain of them comes back round."""
    for of in HOLDERS:
        for held in HOLDERS:
            for place in THINGS[of].holds:
                if can_be(held, place, of):
                    assert not any(can_be(of, p, held) for p in THINGS[held].holds)
                    assert not any(can_be(of, p, x) for x in HOLDERS for p in THINGS[x].holds)


# ==== What Claude is told ====


def test_the_friend_is_told_how_much_there_is_and_never_what() -> None:
    picture = Picture(5, DRAWN, shows=("The man is sad.",), off=("The man is sad.",))
    talk = picture_talk(picture, ("them", "เห็นอะไรคะ"), ("you", "มีแมวอยู่ใต้โต๊ะ"))
    said = play_intro(talk) + conversation_message(talk)
    assert "The man is sad" not in said
    assert "- cat under the table, sleeping" in said and "4 more things" in said
    # The start is cached, so nothing in it changes as the drawing does.
    assert play_intro(talk) == play_intro(replace(talk, picture=Picture(5)))
    assert "{" not in intro("Thai", "Mali")


def test_a_table_only_there_to_hold_something_isnt_one_more_thing_told() -> None:
    assert told(DRAWN) == 1
    assert told((Placed("table"), Placed("door"))) == 2


def test_the_friend_asks_about_what_hasnt_been_said_and_ends_when_its_all_there() -> None:
    parts = "\n".join(turn_parts(Picture(2, (*DRAWN, Placed("man"), Placed("shoes")))))
    assert "the man: which it is of smiling, surprised, sad" in parts
    assert "the shoes: its color" in parts and "the cat:" not in parts
    assert "say you are done" in parts
    assert "empty" in turn_parts(Picture(6))[0]


def test_the_first_line_asks_what_the_learner_sees() -> None:
    first = conversation_message(picture_talk(Picture(6)))
    assert "asking what the learner sees" in first and "Mali" in first


def test_a_second_try_starts_on_a_new_sheet() -> None:
    first, again = (conversation_message(picture_talk(Picture(6, again=a))) for a in (False, True))
    assert "again from the start" in again and "again from the start" not in first
    # Only before anything is drawn: after that it's a conversation like any other.
    assert turn_parts(Picture(6, DRAWN, again=True)) == turn_parts(Picture(6, DRAWN))


def test_claude_can_only_choose_what_the_phone_can_draw() -> None:
    fake = FakeClient(response("end_turn", json.dumps({**TURN, "draw": []})))
    finish(claude_play(fake)(ENTRIES, picture_talk(Picture(6)), ""))  # type: ignore[arg-type]
    schema = fake.calls[0]["output_config"]["format"]["schema"]
    assert "draw" in schema["required"]
    drawn = schema["properties"]["draw"]["items"]["properties"]
    assert drawn["thing"]["enum"] == list(THINGS) and drawn["state"]["enum"] == ["", *STATES]


# ==== A turn ====


def run_line(answers: list[dict[str, Any]], picture: Picture) -> dict[str, Any]:
    async def play(
        entries: list[Entry], conversation: Conversation, feedback: str
    ) -> tuple[dict[str, Any], Usage]:
        return answers.pop(0), COST

    talk = picture_talk(picture, ("you", "มีแมว"))
    return asyncio.run(next_line(play, ENTRIES, talk, CHECKER))[0]


HERS = {**TURN, "line": "ค่ะ", "repeat": False}


def test_the_drawing_comes_from_the_line_thats_kept() -> None:
    # The first try is a man's Thai, so it goes back and the second one's drawing is the one used.
    his = {**TURN, "draw": [change("dog")]}
    line = run_line([his, {**HERS, "draw": [change("cat")]}], Picture(6))
    assert line["line"] == "ค่ะ" and line["draw"] == [{"thing": "cat"}]


def test_a_line_that_asks_again_draws_nothing() -> None:
    line = run_line([{**HERS, "repeat": True, "draw": [change("cat")]}], Picture(6))
    assert line["repeat"] is True and line["draw"] == []


# ==== The feedback ====


def test_the_feedback_says_how_each_thing_it_got_wrong_is_said() -> None:
    picture = Picture(3, DRAWN, ("The man is sad.", "The cat is running."), ("The man is sad.",))
    talk = picture_talk(picture, ("them", "เห็นอะไรคะ"), ("you", "ครับ"))
    message = feedback_message(talk)
    assert "- The cat is running." in message and "1. The man is sad." in message
    fake = FakeClient(response("end_turn", '{"lines": [], "words": [], "said": []}'))
    finish(claude_feedback(fake)(talk))  # type: ignore[arg-type]
    assert "said" in fake.calls[0]["output_config"]["format"]["schema"]["required"]
    answer = {"lines": [], "words": [], "said": [{"number": 1, "line": " ผู้ชาย  เสียใจ "}]}
    assert clean_feedback(answer, talk, CHECKER)["said"] == ["ผู้ชาย เสียใจ"]


def test_a_way_to_say_it_thats_missing_or_unusable_is_empty() -> None:
    picture = Picture(3, off=("a", "b", "c"))
    raw = [{"number": 3, "line": "ค"}, {"number": 1, "line": "ก|ก"}, {"number": 9, "line": "x"}, 4]
    assert clean_said(raw, picture) == ["", "", "ค"]
    assert clean_said(None, picture) == ["", "", ""]


# ==== The API ====

BODY: dict[str, Any] = {
    "language": "th",
    "scene": "Tell Mali what you see",
    "roles": {"you": "a friend", "them": "a friend", "name": "Mali", "gender": "female"},
}


def test_the_turn_endpoint_says_what_changed_and_needs_who_is_drawing() -> None:
    play, seen = playing({**HERS, "draw": [change("cat", place="on", of="table")]})
    app = client(play)
    body = {
        **BODY,
        "lines": [{"speaker": "you", "text": "มีแมวอยู่บนโต๊ะ"}],
        "picture": {
            "things": 6,
            "drawing": [
                {"thing": "shoes", "color": "red", "place": "under", "of": "bed", "state": ""},
                {"thing": "lamp"},
            ],
        },
    }
    got = app.post("/api/situations/turn", json=body, headers=AUTH).json()
    assert got["draw"] == [{"thing": "table"}, {"thing": "cat", "place": "on", "of": "table"}]
    assert seen[0].picture == Picture(
        6, (Placed("bed"), Placed("shoes", "under", "bed", "", "red"))
    )
    without = {**body, "roles": None, "lines": []}
    assert app.post("/api/situations/turn", json=without, headers=AUTH).status_code == 422


def test_other_conversations_have_no_drawing() -> None:
    play, seen = playing({**HERS, "draw": [change("cat")]})
    app = client(play)
    body = {**BODY, "lines": [{"speaker": "you", "text": "ครับ"}], "partner": "friend"}
    got = app.post("/api/situations/turn", json=body, headers=AUTH).json()
    assert seen[0].picture is None and "draw" not in got
