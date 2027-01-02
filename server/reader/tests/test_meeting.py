"""At the bar: what Claude is told of who's there, and what a line of theirs tells (meeting.py)."""

import asyncio
import json
from dataclasses import replace
from typing import Any

import pytest
from franki_speech.icons import drawing_of
from scripted import ENTRIES
from test_app import AUTH
from test_generator import FakeClient, finish, response
from test_situations import CHECKER, COST, TURN, client, playing

from franki_reader import meeting, situations
from franki_reader.describing import Picture
from franki_reader.generator import Usage
from franki_reader.languages import LANGUAGES
from franki_reader.lexicon import Entry
from franki_reader.meeting import (
    OPENINGS,
    clean,
    clean_mixed,
    opening,
    over,
    people,
    problem,
    turn_parts,
    voice,
)
from franki_reader.picture_games import can_pick
from franki_reader.situations import (
    Conversation,
    Line,
    Roles,
    claude_play,
    clean_feedback,
    conversation_message,
    feedback_message,
    feedback_schema,
    feedback_system,
    next_line,
)
from franki_reader.strangers import Heard, Meeting, Told

HERS = {**TURN, "line": "พลอยค่ะ", "english": "I'm Ploy."}
ROLES = Roles("someone on a night out", "someone they just met", "Ploy", "female")
PLOY = Meeting(
    name="Ploy",
    spelled="พลอย",
    gender="female",
    age="in her twenties",
    manner="shy at first",
    looks="long dark hair and a denim jacket",
    facts={"from": "Chiang Mai", "work": "a nurse", "loves": "cats", "hates": "spicy food"},
    friend="Mali",
    friend_gender="female",
    friend_looks="a yellow sweater",
    table="a beer in front of Ploy, and peanuts to share",
    shared="hates",
)
# With the app as it is now nobody comes over: the learner calls the friend afterwards (last_night.py).
ALONE = replace(PLOY, friend="", friend_looks="", shared="loves")
START = Picture(5, game="meet", meeting=PLOY)
MALIS = LANGUAGES["th"].voices["female"]
ALL: tuple[Any, ...] = ("name", "from", "work", "loves", "hates")


def at(**now: Any) -> Picture:
    return replace(START, meeting=replace(PLOY, **now))


def told(*facts: str) -> tuple[Told, ...]:
    return tuple(Told(f, "so", True) for f in facts)  # type: ignore[arg-type]


def talking(picture: Picture, *lines: Line, language: Any = "th") -> Conversation:
    return Conversation(language, "At the bar", ROLES, lines, picture=picture)


def did(**what: Any) -> dict[str, Any]:
    return {"told": [], "heard": [], "mood": "talking", **what}


def heard(about: str, what: str, picture: str = "", fixed: bool = False) -> dict[str, Any]:
    return {"about": about, "what": what, "picture": picture, "fixed": fixed}


def said(fact: str, what: str, right: bool = True, picture: str = "") -> dict[str, Any]:
    return {"fact": fact, "what": what, "picture": picture, "right": right}


# ==== What Claude is told ====


def test_the_facts_are_given_and_what_is_still_to_find_out() -> None:
    parts = "\n".join(turn_parts(at(known=("name", "work"), heard=(Heard("pet", "a horse"),))))
    assert "- work: a nurse" in parts and "- something Ploy can't stand: spicy food" in parts
    assert "`pet`: a horse" in parts
    assert "The learner knows Ploy's name, what Ploy does." in parts
    assert "doesn't know yet: where Ploy is from, something Ploy loves," in parts
    assert "about to come over" not in parts and "Mali" not in parts


def test_a_line_before_someone_comes_over_asks_nothing() -> None:
    assert any(p.startswith("Someone is about to") for p in turn_parts(at(soon=True)))
    last = turn_parts(at(known=ALL[:4]))
    assert any(p.startswith("If your line tells them that, someone is about to") for p in last)


def test_how_they_look_is_told_and_the_friend_only_once_there() -> None:
    alone = people(START, "th")
    assert "Ploy (พลอย) is a woman in her twenties, who says ค่ะ and คะ." in alone
    assert "How Ploy looks: long dark hair and a denim jacket." in alone and "Mali" not in alone
    both = people(at(here="yes"), "es")
    assert all(
        "On the table: a beer in front of Ploy, and peanuts to share." in s for s in (alone, both)
    )
    assert "How Mali looks: a yellow sweater." in both and "ค่ะ" not in both


def test_what_the_friend_has_been_told_and_got_wrong() -> None:
    wrong = Told("work", "a doctor", False)
    parts = "\n".join(turn_parts(at(here="yes", told=(*told("name"), wrong))))
    assert "True of Mali too: Mali can't stand spicy food." in parts
    assert "has told Mali (before their last line): Ploy's name." in parts
    assert "They got what Ploy does wrong, and haven't said it right since: a doctor." in parts
    assert "Still to tell Mali: where Ploy is from, what Ploy does," in parts


def test_each_line_is_given_with_who_said_it() -> None:
    lines = (Line("them", "สวัสดีค่ะ"), Line("you", "ครับ"), Line("them", "นี่ใครคะ", friend=True))
    text = conversation_message(talking(at(here="yes"), *lines, Line("you", "พลอยครับ")))
    assert "Ploy: สวัสดีค่ะ\nLearner: ครับ\nMali: นี่ใครคะ\nLearner: พลอยครับ" in text
    assert text.endswith("Say the next line, Mali's or Ploy's.")
    assert conversation_message(talking(at(here="now"), *lines)).endswith("Say Mali's first line.")
    first = conversation_message(talking(START))
    assert f"say Ploy's first line, to someone sitting nearby: {opening(PLOY)}." in first
    assert first.startswith("Ploy (พลอย) is a woman")


def test_people_dont_all_start_the_same_way() -> None:
    homes = [replace(PLOY, facts={**PLOY.facts, "from": f"{n}"}) for n in range(300)]
    assert {opening(m) for m in homes} == set(OPENINGS)
    assert opening(homes[0]) == opening(homes[0])
    assert not any("crowd" in o or "busy" in o for o in OPENINGS)


def test_the_drawings_are_named_and_the_word_list_comes_last() -> None:
    intro = meeting.intro("Thai", "Ploy")
    assert "horse" in intro and "{" not in intro
    assert intro.rstrip().endswith("M mature, Y young):")


# ==== What a line did ====


def test_what_was_understood_comes_with_its_drawing() -> None:
    got = clean(
        did(heard=[heard("Pet", "a horse", "horse"), heard("family", "two sisters")]), START
    )
    assert got["heard"] == [
        {"about": "pet", "what": "a horse", "picture": drawing_of("horse")},
        {"about": "family", "what": "two sisters"},
    ]
    fixed = clean(did(heard=[heard("pet", "a dog", "no such drawing", True)]), START)
    assert fixed["heard"] == [{"about": "pet", "what": "a dog", "fixed": True}]


def test_what_was_understood_is_said_to_the_learner() -> None:
    def said(text: Any) -> Any:
        got = clean(did(heard=[{**heard("pet", "a horse"), "said": text}]), START)["heard"]
        return got[0].get("said")

    assert said("You have a  horse.") == "You have a horse."
    assert said("You’re from Boston.") == "You're from Boston."
    # Anything else, and the phone says it from the word.
    for odd in (
        "They have a horse.",
        "Youth is a horse.",
        "You have a horse",
        "You " + "x" * 90 + ".",
        3,
    ):
        assert said(odd) is None


def test_only_what_makes_sense_is_kept() -> None:
    got = clean({"told": ["name", "shoes"], "heard": [3, heard("", "x")], "mood": "odd"}, START)
    assert got == {
        "who": "stranger",
        "told": ["name"],
        "heard": [],
        "introduced": [],
        "mood": "talking",
    }
    assert clean(None, START)["told"] == []


def test_nobody_is_introduced_until_the_friend_is_there() -> None:
    line = did(introduced=[said("work", "a nurse")], who="friend")
    assert clean(line, START)["introduced"] == [] and clean(line, START)["who"] == "stranger"
    there = clean(line, at(here="yes"))
    assert there["introduced"] == [{"fact": "work", "what": "a nurse", "right": True}]
    assert there["who"] == "friend"
    # The friend has the first line, whoever Claude says it's from.
    assert clean(did(introduced=[], who="stranger"), at(here="now"))["who"] == "friend"


def test_the_friend_tells_the_learner_nothing_about_them() -> None:
    line = did(told=["work"], introduced=[], who="friend")
    assert clean(line, at(here="yes"))["told"] == []
    assert clean({**line, "who": "stranger"}, at(here="yes"))["told"] == ["work"]


def test_telling_everything_at_once_is_said_again() -> None:
    assert "leave the rest" in problem(did(told=["name", "from", "work"]), START)
    assert problem(did(told=["name", "from"]), START) == ""


def test_a_wrong_fact_is_put_right_by_the_one_its_about() -> None:
    there = at(here="yes")
    wrong = did(introduced=[said("work", "a doctor", False)], who="friend")
    assert "got what Ploy does wrong, so Ploy answers, and not Mali" in problem(wrong, there)
    assert problem({**wrong, "who": "stranger"}, there) == ""
    assert problem(did(introduced=[said("work", "a nurse")], who="friend"), there) == ""


def test_it_ends_once_the_friend_has_been_told_all_five() -> None:
    there = at(here="yes", told=told(*ALL[:4]))
    assert over(did(introduced=[said("hates", "spicy food")]), there)
    assert not over(did(introduced=[said("hates", "fish", False)]), there)
    assert not over(did(introduced=[]), there)
    # One told right before and wrong now isn't told.
    assert not over(did(introduced=[said("hates", "x"), said("name", "Mint", False)]), there)
    assert not over(did(introduced=[said("hates", "spicy food")]), at(told=told(*ALL[:4])))


@pytest.mark.parametrize(
    ("gender", "friend", "stranger", "hers"),
    [("female", "female", "female2", "female"), ("male", "female", "male", "female")],
)
def test_two_people_never_share_a_voice(gender: str, friend: str, stranger: str, hers: str) -> None:
    there = at(here="yes", gender=gender, friend_gender=friend)
    assert voice(did(who="stranger"), there, "th") == stranger
    assert voice(did(who="friend"), there, "th") == hers
    assert voice(None, at(gender=gender, friend_gender=friend), "th") == stranger


# ==== A turn ====


def run_line(answers: list[dict[str, Any]], talk: Conversation) -> tuple[dict[str, Any], list[str]]:
    asked: list[str] = []

    async def play(
        entries: list[Entry], conversation: Conversation, feedback: str
    ) -> tuple[dict[str, Any], Usage]:
        asked.append(feedback)
        return answers[len(asked) - 1], COST

    line, _, _ = asyncio.run(next_line(play, ENTRIES, talk, CHECKER))
    return line, asked


def test_each_ones_thai_fits_them_and_not_the_other() -> None:
    there = at(here="yes", gender="male")
    talk = talking(there, Line("you", "เขาเป็นหมอ"))
    his = {**HERS, "line": "พยาบาลครับ", "did": did(introduced=[], who="stranger")}
    line, asked = run_line([his], talk)
    assert line["line"] == "พยาบาลครับ" and asked == [""]
    hers = {**his, "did": did(introduced=[], who="friend")}
    line, asked = run_line([hers, {**hers, "line": "ได้ค่ะ"}], talk)
    assert line["line"] == "ได้ค่ะ" and "You are a woman" in asked[1]
    # The other one answers the second time.
    line, asked = run_line([hers, his], talk)
    assert line["did"]["who"] == "stranger" and len(asked) == 2


def test_asking_to_hear_it_again_understood_nothing() -> None:
    line, _ = run_line(
        [{**HERS, "repeat": True, "did": did(heard=[heard("pet", "a horse")])}],
        talking(START, Line("them", "สวัสดีค่ะ"), Line("you", "ฟหก")),
    )
    assert line["repeat"] and line["did"]["heard"] == []


def test_claude_says_who_speaks_only_once_there_are_two() -> None:
    def schema_of(picture: Picture) -> Any:
        fake = FakeClient(response("end_turn", json.dumps({**HERS, "did": did()})))
        finish(claude_play(fake)(ENTRIES, talking(picture), ""))  # type: ignore[arg-type]
        return fake.calls[0]["output_config"]["format"]["schema"]["properties"]["did"]

    assert set(schema_of(START)["properties"]) == {"told", "heard", "mood"}
    assert {"who", "introduced"} <= set(schema_of(at(here="yes"))["required"])
    assert not can_pick("cat", START)


# ==== The feedback ====


def test_the_feedback_says_how_to_tell_the_friend_and_what_was_mixed_up() -> None:
    picture = replace(at(here="yes"), shows=("pet: a horse",), off=("what Ploy does: a nurse", "x"))
    talk = talking(picture, Line("you", "ผมมีม้า"), Line("them", "ม้าเหรอ", friend=True))
    text = feedback_message(talk)
    assert "1. pet: a horse" in text and "What the learner never told Mali:" in text
    assert "Mali: ม้าเหรอ" in text
    assert "`mixed`" in feedback_system(talk)
    assert "mixed" in feedback_schema(talk)["required"]
    assert "mixed" not in feedback_schema(talking(START, Line("you", "x")))["required"]
    mix = {"number": 1, "heard": "ม้า", "heard_english": "horse"}
    mix |= {"meant": "หมา", "meant_english": "dog"}
    got = clean_feedback({"lines": [], "words": [], "mixed": [mix]}, talk, CHECKER)
    assert got["mixed"] == [mix]


def test_a_mix_up_needs_both_words_and_something_understood() -> None:
    picture = replace(START, shows=("pet: a horse",))
    mix = {"number": 1, "heard": "ม้า", "heard_english": "horse"}
    mix |= {"meant": "หมา", "meant_english": "dog"}
    assert clean_mixed([mix, mix, {**mix, "number": 2}, 5], picture) == [mix]
    assert clean_mixed([{**mix, "meant": ""}], picture) == []
    assert clean_mixed([{**mix, "meant": "ม้า"}], picture) == []
    assert clean_mixed(None, picture) == []


# ==== The API ====

BODY: dict[str, Any] = {
    "language": "th",
    "scene": "At the bar",
    "roles": {
        "you": "someone on a night out",
        "them": "someone they just met",
        "name": "Ploy",
        "gender": "female",
    },
    "lines": [{"speaker": "them", "text": "สวัสดีค่ะ"}, {"speaker": "you", "text": "ชื่ออะไรครับ"}],
    "picture": {
        "game": "meet",
        "things": 5,
        "meeting": {
            "name": "Ploy",
            "spelled": "พลอย",
            "gender": "female",
            "age": "in her twenties",
            "manner": "shy at first",
            "looks": "long dark hair and a denim jacket",
            "home": "Chiang Mai",
            "work": "a nurse",
            "loves": "cats",
            "hates": "spicy food",
            "friend": "Mali",
            "friend_gender": "female",
            "friend_looks": "a yellow sweater",
            "table": "a beer in front of Ploy, and peanuts to share",
            "shared": "hates",
        },
    },
}


def body(lines: list[dict[str, Any]] | None = None, **now: Any) -> dict[str, Any]:
    picture = {**BODY["picture"], "meeting": {**BODY["picture"]["meeting"], **now}}
    return {**BODY, "picture": picture, **({} if lines is None else {"lines": lines})}


def test_the_turn_endpoint_takes_someone_met() -> None:
    play, seen = playing({**HERS, "did": did(told=["name"])})
    http = client(play)
    got = http.post("/api/situations/turn", json=BODY, headers=AUTH)
    assert got.status_code == 200, got.text
    assert got.json()["did"]["told"] == ["name"] and got.json()["game"] == "meet"
    hers = got.json()["voice"]
    assert hers.startswith("th-TH-") and hers != MALIS  # the friend is a woman too
    assert seen[0].picture is not None and seen[0].picture.meeting == PLOY
    for wrong in ({"game": "meet", "things": 5}, {**BODY["picture"], "game": "tell"}):
        bad = http.post("/api/situations/turn", json={**BODY, "picture": wrong}, headers=AUTH)
        assert bad.status_code == 422


def test_the_turn_endpoint_takes_an_evening_with_nobody_coming() -> None:
    play, seen = playing({**HERS, "did": did(told=["name"])})
    http = client(play)
    her = {
        k: v
        for k, v in BODY["picture"]["meeting"].items()
        if k not in ("friend", "friend_looks", "shared")
    }
    alone = {**BODY, "picture": {**BODY["picture"], "meeting": her}}
    got = http.post("/api/situations/turn", json=alone, headers=AUTH)
    assert got.status_code == 200, got.text
    # The friend is still who the call afterwards is with, so the voice stays theirs.
    assert got.json()["voice"] != MALIS
    assert seen[0].picture is not None and seen[0].picture.meeting == ALONE
    nobody = {**alone, "picture": {**BODY["picture"], "meeting": {**her, "here": "yes"}}}
    assert http.post("/api/situations/turn", json=nobody, headers=AUTH).status_code == 422


def test_a_name_in_their_line_is_marked_as_one() -> None:
    line = "พลอยค่ะ นี่มะลิค่ะ"
    play, _ = playing({**HERS, "line": line, "names": ["มะลิ"], "did": did(told=["name"])})
    got = client(play).post("/api/situations/turn", json=BODY, headers=AUTH).json()
    # Hers is one even where Claude left it out of the list.
    assert [w["text"] for w in got["words"] if w["status"] == "name"] == ["พลอย", "มะลิ"]
    assert not {"พลอย", "มะลิ"} & set(got["unknown"])
    assert "".join(w["text"] for w in got["words"]) == line


def test_the_friend_speaks_when_they_walk_in() -> None:
    hers = {**HERS, "line": "สวัสดีค่ะ", "did": did(introduced=[], who="friend")}
    play, seen = playing(hers, hers)
    http = client(play)
    theirs = [{"speaker": "them", "text": "สวัสดีค่ะ"}]
    assert http.post("/api/situations/turn", json=body(theirs), headers=AUTH).status_code == 422
    walks_in = body(theirs, here="now", known=["name"])
    got = http.post("/api/situations/turn", json=walks_in, headers=AUTH)
    assert got.status_code == 200, got.text
    assert got.json()["voice"] == MALIS and got.json()["did"]["who"] == "friend"
    there = body([{"speaker": "them", "text": "นี่ใครคะ", "friend": True}, *BODY["lines"][1:]])
    http.post("/api/situations/turn", json=there, headers=AUTH)
    assert seen[-1].lines[0].friend


def test_it_can_go_on_longer_than_the_others() -> None:
    play, _ = playing({**HERS, "did": did()})
    http = client(play)
    lines = BODY["lines"] * 30
    assert situations.MAX_LINES < len(lines) <= meeting.MAX_LINES
    assert http.post("/api/situations/turn", json=body(lines), headers=AUTH).status_code == 200
    plain = {**BODY, "lines": lines}
    del plain["picture"]
    assert http.post("/api/situations/turn", json=plain, headers=AUTH).status_code == 422
