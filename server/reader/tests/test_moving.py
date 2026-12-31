"""Moving day: what the friend is told of the room, and what a line puts where (moving.py)."""

import asyncio
import json
from dataclasses import replace
from typing import Any

from scripted import ENTRIES
from test_app import AUTH
from test_describing import MALI, change
from test_generator import FakeClient, finish, response
from test_situations import CHECKER, COST, SCENE, TURN, client, playing

from franki_reader.describing import Picture, Placed
from franki_reader.generator import Usage
from franki_reader.lexicon import Entry
from franki_reader.moving import cat_places, clean, intro, over, problem, turn_parts
from franki_reader.situations import (
    Conversation,
    Line,
    claude_play,
    conversation_message,
    feedback_message,
    feedback_system,
    next_line,
    play_intro,
)

ROOM = (Placed("bed"), Placed("table"), Placed("window"), Placed("basket"))
SHOES, HAT, PILLOW = Placed("shoes"), Placed("hat"), Placed("pillow")
START = Picture(3, ROOM, game="move", carrying=(SHOES, HAT, PILLOW))


def moving(picture: Picture, *lines: Line) -> Conversation:
    return Conversation("th", SCENE, MALI, lines, picture=picture)


def put(thing: str, place: str, of: str = "") -> list[dict[str, Any]]:
    return [change(thing, place=place, of=of)]


# ==== What the friend is told ====


def test_the_friend_knows_the_room_and_everything_thats_waiting() -> None:
    room = (*ROOM, Placed("gift", "under", "bed"))
    said = "\n".join(turn_parts(replace(START, drawing=room)))
    assert "- gift under the bed" in said
    where = "on the bed; under the bed; on the table; under the table; in the basket; on the floor"
    assert all(f"- {thing}: {where}" in said for thing in ("shoes", "hat", "pillow"))
    assert "the last thing" not in said
    assert "Taken" not in said and "cat" not in said
    assert "It is the last thing." in turn_parts(replace(START, carrying=(PILLOW,)))
    assert "{" not in intro("Thai", "Mali")


def test_a_place_thats_taken_says_why() -> None:
    room = (*ROOM, Placed("cat", "on", "bed", "sleeping"), Placed("flowers", "in", "basket"))
    said = "\n".join(
        turn_parts(replace(START, drawing=room, full=(("on", "bed"), ("in", "basket"))))
    )
    assert "on the bed (the cat is asleep there)" in said
    assert "in the basket (there is no room left)" in said


def test_the_cat_can_only_be_where_nothing_is_yet() -> None:
    room = (*ROOM, Placed("gift", "under", "bed"))
    places = cat_places(replace(START, drawing=room, cat=True))
    assert ("on", "bed") in places and ("under", "bed") not in places
    assert cat_places(START) == []


def test_the_noun_is_the_learners_to_say() -> None:
    first = conversation_message(moving(START))
    assert "never naming anything that is waiting" in first and "help them move in" in first
    told = intro("Thai", "Mali")
    assert "What goes on the bed?" in told
    # Told a word, they still have to use it: "where does it go?" could be answered without it.
    assert "Don't ask where" in told
    # The start is cached, so nothing in it changes as the room does.
    assert play_intro(moving(START)) == play_intro(moving(replace(START, carrying=(HAT,))))


def test_a_thing_can_be_pointed_at() -> None:
    said = conversation_message(moving(START, Line("them", "?"), Line("you", "?", about="basket")))
    assert "Learner (pointing at the basket): ?" in said


# ==== What a line does ====


def test_a_waiting_thing_goes_where_they_say_whichever_it_is() -> None:
    assert clean(put("shoes", "under", "bed"), START) == [
        {"thing": "shoes", "place": "under", "of": "bed"}
    ]
    assert clean(put("pillow", "floor"), START) == [{"thing": "pillow", "place": "floor"}]


def test_only_whats_there_can_be_put_anywhere() -> None:
    # Neither in the room nor waiting, no such place, furniture, and a place it can't be.
    for raw in (
        put("dog", "on", "bed"),
        put("shoes", "on", "chair"),
        put("table", "under", "bed"),
        put("shoes", "in", "bed"),
        put("shoes", ""),
        put("cat", "on", "bed"),
        None,
        ["shoes"],
    ):
        assert clean(raw, START) == []


def test_something_in_the_room_can_be_moved_but_not_a_sleeping_cat() -> None:
    room = (*ROOM, Placed("gift", "under", "bed"), Placed("cat", "on", "bed", "sleeping"))
    now = replace(START, drawing=room)
    assert clean(put("gift", "on", "table"), now) == [
        {"thing": "gift", "place": "on", "of": "table"}
    ]
    assert clean(put("gift", "under", "bed"), now) == []
    assert clean(put("cat", "floor"), now) == []


def test_the_cat_turns_up_in_the_place_they_wanted_and_nothing_is_put_there() -> None:
    now = replace(START, cat=True)
    raw = [change("cat", place="on", of="bed", state="sleeping"), *put("shoes", "on", "bed")]
    assert clean(raw, now) == [{"thing": "cat", "place": "on", "of": "bed", "state": "sleeping"}]
    assert not over(clean(raw, now), now)


def test_a_line_that_puts_something_where_it_cant_go_is_said_again() -> None:
    full = replace(START, full=(("in", "basket"),))
    assert "the basket: there is no room left" in problem(put("hat", "in", "basket"), full)
    assert "can't go there" in problem(put("shoes", "on", "chair"), START)
    assert problem(put("shoes", "under", "bed"), full) == ""
    assert problem([], START) == problem(put("shoes", "floor"), START) == ""


def run_line(answers: list[dict[str, Any]], picture: Picture) -> tuple[dict[str, Any], list[str]]:
    asked: list[str] = []

    async def play(
        entries: list[Entry], conversation: Conversation, feedback: str
    ) -> tuple[dict[str, Any], Usage]:
        asked.append(feedback)
        return answers.pop(0), COST

    talk = moving(picture, Line("you", "ในตะกร้า"))
    return asyncio.run(next_line(play, ENTRIES, talk, CHECKER))[0], asked


HERS = {**TURN, "line": "ค่ะ", "repeat": False}


def test_the_line_and_the_room_say_the_same() -> None:
    full = replace(START, full=(("in", "basket"),))
    into = {**HERS, "draw": put("shoes", "in", "basket")}
    line, asked = run_line([into, {**HERS, "draw": []}], full)
    assert line["draw"] == [] and "there is no room left" in asked[1]
    # Said twice, it's drawn: the picture goes by what the friend says.
    line, asked = run_line([into, into], full)
    assert line["draw"] == [{"thing": "shoes", "place": "in", "of": "basket"}] and len(asked) == 2


def test_it_ends_when_the_last_thing_is_in() -> None:
    down = {**HERS, "draw": put("shoes", "on", "bed")}
    assert run_line([down], START)[0]["done"] is False
    assert run_line([down], replace(START, carrying=(SHOES,)))[0]["done"] is True
    assert run_line([{**HERS, "draw": []}], replace(START, carrying=(SHOES,)))[0]["done"] is False


# ==== The feedback, and the endpoint ====


def test_the_feedback_gives_what_they_could_also_have_said() -> None:
    done = replace(START, shows=("The shoes are on the bed.",), off=("Put the hat in the basket.",))
    talk = moving(done, Line("you", "บนเตียง"))
    said = feedback_message(talk)
    assert "- The shoes are on the bed." in said and "1. Put the hat in the basket." in said
    assert "moving into a room" in said and "moving into a room" in feedback_system(talk)
    assert "drew it" not in said + feedback_system(talk)


def test_the_turn_endpoint_takes_the_room() -> None:
    drawing = [
        {"thing": "bed"},
        {"thing": "basket"},
        {"thing": "flowers", "place": "in", "of": "basket"},
    ]
    body = {
        "language": "th",
        "scene": "Moving day",
        "roles": {"you": "a friend", "them": "a friend", "name": "Mali", "gender": "female"},
        "lines": [{"speaker": "them", "text": "?"}, {"speaker": "you", "text": "?"}],
        "picture": {
            "game": "move",
            "things": 2,
            "drawing": drawing,
            "carrying": [{"thing": "hat"}, {"thing": "spaceship"}],
            "full": [{"place": "in", "of": "basket"}, {"place": "in", "of": "spaceship"}],
            "cat": True,
        },
    }
    play, seen = playing({**HERS, "draw": put("hat", "on", "bed")})
    got = client(play).post("/api/situations/turn", json=body, headers=AUTH).json()
    assert got["draw"] == [{"thing": "hat", "place": "on", "of": "bed"}]
    assert got["game"] == "move" and got["done"] is True
    picture = seen[0].picture
    assert picture is not None and picture.carrying == (HAT,)
    assert picture.full == (("in", "basket"),) and picture.cat


def test_claude_answers_in_the_same_shape_as_for_a_drawing() -> None:
    fake = FakeClient(response("end_turn", json.dumps({**TURN, "draw": []})))
    finish(claude_play(fake)(ENTRIES, moving(START), ""))  # type: ignore[arg-type]
    assert "draw" in fake.calls[0]["output_config"]["format"]["schema"]["required"]
