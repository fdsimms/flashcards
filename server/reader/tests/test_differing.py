"""Spot the difference: what the friend is told, and what their line tells of their picture (differing.py)."""

import asyncio
from dataclasses import replace
from typing import Any

from scripted import ENTRIES
from test_app import AUTH
from test_describing import MALI, change
from test_situations import CHECKER, COST, SCENE, TURN, client, playing

from franki_reader.describing import Picture, Placed
from franki_reader.differing import clean, intro, problem, turn_parts
from franki_reader.generator import Usage
from franki_reader.lexicon import Entry
from franki_reader.situations import (
    Conversation,
    Line,
    conversation_message,
    feedback_message,
    feedback_system,
    next_line,
    play_intro,
)

HERS = (
    Placed("table"),
    Placed("cat", "under", "table", "sitting"),
    Placed("shirt", "on", "table", "", "green"),
    Placed("door", "", "", "closed"),
)
PICTURE = Picture(3, HERS, game="differ")


def differing(picture: Picture, *lines: Line) -> Conversation:
    return Conversation("th", SCENE, MALI, lines, picture=picture)


# ==== What the friend is told ====


def test_the_friend_has_their_own_picture_and_nothing_of_the_learners() -> None:
    talk = differing(
        replace(PICTURE, found=("door",)), Line("them", "?"), Line("you", "?", about="hat")
    )
    said = conversation_message(talk)
    assert "- cat under the table, sitting" in said and "- shirt on the table, green" in said
    assert "They have found the door, with 2 to go." in said
    assert "Learner (showing you the hat): ?" in said
    assert "found none yet" in "\n".join(turn_parts(PICTURE))
    assert "{" not in intro("Thai", "Mali")
    assert play_intro(talk) == play_intro(differing(PICTURE))


def test_the_first_line_gives_nothing_away() -> None:
    first = conversation_message(differing(PICTURE))
    assert "Say nothing of what is in it" in first


# ==== What a line tells ====


def test_clothes_and_the_wall_are_told_as_the_picture_has_them() -> None:
    her = Placed("woman", state="sad", wear=(("dress", "red"), ("shoes", "blue")))
    picture = replace(PICTURE, drawing=(Placed("wall", color="pink"), her))
    assert "- woman, sad, wearing a red dress and blue shoes" in turn_parts(picture)
    dress = change("woman", garment="dress", color="red")
    wall = change("wall", color="pink")
    hat = change("woman", garment="hat", gone=True)
    assert clean([dress, wall, hat], picture) == [
        {"thing": "woman", "garment": "dress", "color": "red"},
        {"thing": "wall", "color": "pink"},
        {"thing": "woman", "garment": "hat", "gone": True},
    ]
    assert problem([dress, wall, hat], picture) == ""
    for wrong in (
        change("woman", garment="dress", color="blue"),
        change("woman", garment="hat", color="red"),
        change("woman", garment="shoes", gone=True),
        change("wall", color="blue"),
    ):
        assert "isn't so" in problem([wrong], picture)
    # A picture from before those were something to say has nothing to hold the line to.
    bare = replace(PICTURE, drawing=(Placed("woman", state="sad"),))
    assert problem([dress, wall], bare) == "" and clean([dress, wall], bare) == []


def test_only_what_the_line_says_counts_as_told() -> None:
    assert clean([change("cat", place="under", of="table")], PICTURE) == [
        {"thing": "cat", "place": "under", "of": "table"}
    ]
    assert clean([change("cat", state="sitting")], PICTURE) == [
        {"thing": "cat", "state": "sitting"}
    ]
    assert clean([change("shirt", color="green")], PICTURE) == [
        {"thing": "shirt", "color": "green"}
    ]
    assert clean([change("door", place="floor")], PICTURE) == [{"thing": "door", "place": "floor"}]
    assert clean([change("table")], PICTURE) == [{"thing": "table"}]


def test_a_thing_with_no_color_given_has_its_usual_one_to_tell() -> None:
    assert "- cat under the table, sitting, orange as usual" in "\n".join(turn_parts(PICTURE))
    assert clean([change("cat", color="orange")], PICTURE) == [{"thing": "cat", "color": "orange"}]
    assert clean([change("cat", color="green")], PICTURE) == [{"thing": "cat"}]
    assert clean([change("shirt", color="white")], PICTURE) == [{"thing": "shirt"}]


def test_something_that_isnt_in_their_picture_is_told_too() -> None:
    assert clean([change("hat", gone=True)], PICTURE) == [{"thing": "hat", "gone": True}]


def test_what_isnt_so_is_never_told() -> None:
    assert clean([change("cat", place="on", of="table", state="sleeping")], PICTURE) == [
        {"thing": "cat"}
    ]
    assert clean([change("cat", gone=True), change("hat", place="on", of="table")], PICTURE) == []
    assert clean([change("cat", place="floor")], PICTURE) == [{"thing": "cat"}]
    assert clean(None, PICTURE) == clean(["cat", change("spaceship")], PICTURE) == []


def test_a_line_that_gets_their_picture_wrong_is_said_again() -> None:
    assert "It has: cat under the table, sitting." in problem(
        [change("cat", state="sleeping")], PICTURE
    )
    assert "It has: cat under the table, sitting." in problem([change("cat", gone=True)], PICTURE)
    assert "It has no hat." in problem([change("hat", color="red")], PICTURE)
    fine = [change("cat", state="sitting"), change("hat", gone=True), change("table")]
    assert problem(fine, PICTURE) == problem(None, PICTURE) == ""


def test_the_second_try_is_the_one_thats_kept() -> None:
    line = {**TURN, "line": "ค่ะ", "repeat": False}
    answers = [
        {**line, "draw": [change("cat", state="sleeping")]},
        {**line, "draw": [change("cat", state="sitting")]},
    ]

    async def play(
        entries: list[Entry], conversation: Conversation, feedback: str
    ) -> tuple[dict[str, Any], Usage]:
        assert bool(feedback) is (len(answers) == 1)
        return answers.pop(0), COST

    talk = differing(PICTURE, Line("you", "แมวนอนไหม"))
    got = asyncio.run(next_line(play, ENTRIES, talk, CHECKER))[0]
    assert got["draw"] == [{"thing": "cat", "state": "sitting"}] and got["done"] is False


# ==== The feedback, and the endpoint ====


def test_the_feedback_gives_how_to_say_what_wasnt_found() -> None:
    left = replace(PICTURE, shows=("The door is closed.",), off=("The cat is sitting.",))
    talk = differing(left, Line("you", "แมวอยู่ไหน"))
    said = feedback_message(talk)
    assert "didn't find" in said and "1. The cat is sitting." in said
    assert "asked about the friend's" in feedback_system(talk)
    assert "found everything" in feedback_message(differing(PICTURE, Line("you", "?")))


def test_the_turn_endpoint_says_what_was_told() -> None:
    body = {
        "language": "th",
        "scene": "Spot the difference",
        "roles": {"you": "a friend", "them": "a friend", "name": "Mali", "gender": "female"},
        "lines": [{"speaker": "them", "text": "?"}, {"speaker": "you", "text": "?"}],
        "picture": {
            "game": "differ",
            "things": 3,
            "drawing": [{"thing": "door", "state": "closed"}],
            "found": ["cat", "spaceship"],
        },
    }
    told = {**TURN, "line": "ค่ะ", "repeat": False, "draw": [change("door", state="closed")]}
    play, seen = playing(told)
    got = client(play).post("/api/situations/turn", json=body, headers=AUTH)
    assert got.json()["draw"] == [{"thing": "door", "state": "closed"}]
    assert got.json()["game"] == "differ"
    assert seen[0].picture is not None and seen[0].picture.found == ("cat",)
