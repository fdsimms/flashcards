"""Ordering at the bar: what the waiter may take, bring and charge for (ordering.py)."""

import json
import re
from dataclasses import replace
from typing import Any, get_args

import pytest
from scripted import ENTRIES
from test_app import AUTH
from test_generator import FakeClient, finish, response
from test_meeting import ALL, ALONE, BODY, HERS, PLOY, START, body, run_line, said, talking, told
from test_situations import client, playing

from franki_reader import meeting, ordering
from franki_reader.bar_menu import Count, Item, Menu, Slip
from franki_reader.character_voices import gender_of
from franki_reader.describing import Picture
from franki_reader.gender import full_voices
from franki_reader.languages import LANGUAGES, Code
from franki_reader.meeting import (
    clean,
    did_schema,
    next_line,
    over,
    people,
    problem,
    turn_parts,
    voice,
)
from franki_reader.picture_games import can_pick
from franki_reader.situations import (
    Line,
    claude_play,
    conversation_message,
    feedback_message,
    play_intro,
)

MENU = Menu(
    money="baht",
    items=(
        Item("fish", "grilled fish", 180, False),
        Item("shrimp", "shrimp", 160, False, hated=True),
        Item("mango", "mango", 60, False, loved=True),
        Item("beer", "beer", 90, True),
    ),
    room=2,
)
ORDERED: dict[str, Any] = {
    "ordered": (Count("fish", 1), Count("beer", 2)),
    "dishes": ("fish",),
    "room": 1,
}


def bar(here: Any = "no", met: dict[str, Any] | None = None, **now: Any) -> Picture:
    return replace(
        START, meeting=replace(PLOY, here=here, menu=replace(MENU, **now), **(met or {}))
    )


def one(thing: str, count: int = 1, *who: str, gone: bool = False) -> dict[str, Any]:
    return {"thing": thing, "count": count, "for": list(who), "gone": gone}


def did(who: str = "waiter", **what: Any) -> dict[str, Any]:
    return {
        "told": [],
        "heard": [],
        "mood": "talking",
        "introduced": [],
        "who": who,
        "order": [],
        "refused": "",
        "fixed": False,
        "total": 0,
        **what,
    }


# ==== What Claude is told ====


def test_the_menu_and_what_was_ordered_are_told() -> None:
    parts = "\n".join(turn_parts(bar(**ORDERED)))
    assert "On the menu: grilled fish (`fish`), 180 baht; shrimp (`shrimp`), 160 baht;" in parts
    assert "Ploy can't stand the shrimp." in parts and "Ploy loves the mango." in parts
    assert "1 x grilled fish, 2 x beer. That comes to 360 baht." in parts
    assert "Dishes on the table: grilled fish." in parts and "for one more dish." in parts
    full = "\n".join(turn_parts(bar(**{**ORDERED, "room": 0})))
    assert "There's no room on the table for another dish." in full
    assert "Nothing had been ordered" in "\n".join(turn_parts(bar()))
    assert "menu" not in "\n".join(turn_parts(START))


def test_a_mistake_nobody_has_noticed_is_told_as_one() -> None:
    parts = "\n".join(turn_parts(bar(**{**ORDERED, "slip": Slip("fish", "mango")})))
    assert "the learner ordered the grilled fish, and the mango came. Nobody has noticed" in parts


def test_the_friend_suggests_food_once_and_gives_nothing_away() -> None:
    def suggests(picture: Picture) -> bool:
        return any("Mali suggests getting something to eat" in p for p in turn_parts(picture))

    assert suggests(bar("yes")) and not suggests(bar())
    assert not suggests(bar("yes", treated=True)) and not suggests(bar("yes", room=0))
    assert not suggests(bar("yes", billed=True))


def test_the_evening_ends_with_the_check_when_something_was_ordered() -> None:
    nothing, something = turn_parts(bar("yes")), turn_parts(bar("yes", **ORDERED))
    assert any("ends it well" in p for p in nothing)
    assert any("suggests asking for the check" in p for p in something)
    assert not any("ends it well" in p for p in something)
    everything = turn_parts(bar("yes", {"told": told(*ALL)}, **ORDERED))
    assert any("Mali knows all five now" in p for p in everything)


def test_who_can_speak_next_has_the_waiter() -> None:
    assert next_line(bar()) == "Say the next line, Ploy's or the waiter's."
    assert next_line(bar("yes")) == "Say the next line, Mali's, Ploy's or the waiter's."
    assert next_line(bar("now")) == "Say Mali's first line."


def test_the_waiters_lines_and_what_was_pointed_at_are_given_as_such() -> None:
    lines = (
        Line("them", "สวัสดีค่ะ"),
        Line("you", "ขออันนี้ครับ", about="fish"),
        Line("them", "ปลาหนึ่งที่", waiter=True),
        Line("you", "ครับ"),
    )
    text = conversation_message(talking(bar(**ORDERED), *lines))
    assert "Learner (pointing at the grilled fish): ขออันนี้ครับ\nWaiter: ปลาหนึ่งที่" in text
    assert can_pick("fish", bar()) and not can_pick("cat", bar()) and not can_pick("fish", START)


def test_a_drink_pointed_at_says_whose_it_is() -> None:
    def shown(glass: str) -> str:
        line = Line("you", "อร่อยไหมครับ", about="beer", glass=glass)
        return conversation_message(talking(bar(), Line("them", "สวัสดีค่ะ"), line))

    assert "Learner (pointing at Ploy's beer): อร่อยไหมครับ" in shown("stranger")
    assert "Learner (pointing at Mali's beer)" in shown("friend")
    assert "Learner (pointing at their own beer)" in shown("learner")
    assert "Learner (pointing at the beer)" in shown("")


def test_the_answer_has_the_menus_part_only_where_there_is_one() -> None:
    def schema_of(picture: Picture) -> Any:
        fake = FakeClient(response("end_turn", json.dumps({**HERS, "did": did()})))
        finish(claude_play(fake)(ENTRIES, talking(picture), ""))  # type: ignore[arg-type]
        return fake.calls[0]["output_config"]["format"]["schema"]["properties"]["did"]

    alone = schema_of(bar())
    assert {"who", "order", "refused", "fixed", "total"} <= set(alone["required"])
    assert alone["properties"]["who"]["enum"] == ["stranger", "waiter"]
    assert schema_of(bar("yes"))["properties"]["who"]["enum"] == ["stranger", "friend", "waiter"]
    assert "order" not in schema_of(START)["properties"]


# ==== Who the waiter is ====


@pytest.mark.parametrize("language", get_args(Code))
@pytest.mark.parametrize("gender", ["male", "female"])
@pytest.mark.parametrize("friend", ["male", "female"])
def test_the_waiter_sounds_like_nobody_else_there(language: Code, gender: str, friend: str) -> None:
    there = bar("yes", {"gender": gender, "friend_gender": friend})
    voices = LANGUAGES[language].voices
    waiter = voice(did(), there, language)
    if not voices:
        return
    theirs = [voice(did(who=who), there, language) for who in ("stranger", "friend")]
    assert waiter in voices
    if len(voices) > 2 and all(v in voices for v in theirs):
        assert waiter not in theirs


def test_the_waiters_thai_goes_with_the_voice() -> None:
    assert "The waiter is a man, who says ผม and ครับ." in people(bar(), "th")
    man = bar(met={"gender": "male"})
    assert "The waiter is a woman, who says ค่ะ and คะ." in people(man, "th")
    assert voice(did(), man, "th") == "female2"
    assert "waiter" not in people(START, "th")


# ==== What can't be so ====


def test_an_order_is_the_waiters_to_take_and_has_to_fit() -> None:
    assert problem(did(order=[one("fish"), one("beer", 2)]), bar()) == ""
    assert "the waiter who says that" in problem(did("stranger", order=[one("fish")]), bar())
    assert "room on the table for one more dish" in problem(
        did(order=[one("fish", 2)]), bar(room=1)
    )
    assert "no room" in problem(did(order=[one("fish")]), bar(room=0)).lower()
    assert problem(did(order=[one("beer", 3)]), bar(room=0)) == ""
    # One is taken back to make room for another.
    swap = did(order=[one("fish", gone=True), one("mango")])
    assert problem(swap, bar(**{**ORDERED, "room": 0})) == ""
    assert "paid already" in problem(did(order=[one("beer")]), bar(billed=True))


def test_what_she_cant_stand_is_refused_by_her() -> None:
    for order in (one("shrimp", 1, "stranger"), one("shrimp", 2)):
        assert "Ploy answers, not the waiter" in problem(did(order=[order]), bar())
    # For themselves, or for the two friends, is fine.
    assert problem(did(order=[one("shrimp")]), bar()) == ""
    assert problem(did(order=[one("shrimp", 2, "learner", "friend")]), bar("yes")) == ""
    assert problem(did("stranger", refused="shrimp"), bar()) == ""
    assert "Ploy who says" in problem(did(refused="shrimp"), bar())
    got = clean(did("stranger", refused="shrimp"), bar())
    assert got["refused"] == "shrimp" and got["told"] == ["hates"] and got["order"] == []
    assert "refused" not in clean(did("stranger", refused="fish"), bar())


def test_only_a_mistake_is_put_right() -> None:
    wrong = bar(**{**ORDERED, "slip": Slip("fish", "mango")})
    assert problem(did(fixed=True), wrong) == "" and clean(did(fixed=True), wrong)["fixed"]
    assert "is what they ordered" in problem(did(fixed=True), bar(**ORDERED))
    assert "fixed" not in clean(did(fixed=True), bar(**ORDERED))


def test_the_check_has_to_be_right() -> None:
    there = bar(**ORDERED)
    assert problem(did(total=360), there) == "" and clean(did(total=360), there)["bill"]
    assert "comes to 360 baht, not 350" in problem(did(total=350), there)
    assert "bill" not in clean(did(total=350), there)
    assert "nothing to pay" in problem(did(total=50), bar())
    # With what the same line ordered or took off.
    assert clean(did(total=450, order=[one("beer")]), there)["bill"]
    assert clean(did(total=180, order=[one("fish", gone=True)]), there)["bill"]


# ==== What the app is sent ====


def test_the_app_is_sent_only_what_fits_and_always_an_order() -> None:
    assert clean(did("stranger"), bar())["order"] == [] and "order" not in clean(did(), START)
    assert clean(None, bar())["order"] == []
    got = clean(did(order=[one("fish", 1, "learner", "cook"), one("stew"), one("beer", 50)]), bar())
    assert got["who"] == "waiter" and got["order"] == [
        {"thing": "fish", "count": 1, "for": ["learner"]},
        {"thing": "beer", "count": 9, "for": []},
    ]
    assert clean(did(order=[one("fish", 2)]), bar(room=1))["order"] == []
    assert clean(did(order=[one("shrimp", 1, "stranger")]), bar())["order"] == []
    assert clean(did(order=[one("beer")]), bar(billed=True))["order"] == []
    gone = [one("fish", gone=True), one("mango", gone=True)]
    assert [o["thing"] for o in clean(did(order=gone), bar(**ORDERED))["order"]] == ["fish"]


def test_there_is_no_waiter_without_a_menu_or_as_the_friend_walks_in() -> None:
    assert clean(did(), START)["who"] == "stranger"
    assert clean(did(), bar("now"))["who"] == "friend"


def test_it_ends_once_everything_is_told_and_paid_for() -> None:
    last: dict[str, Any] = {"told": told(*ALL[:4])}
    tells = did("friend", introduced=[said("hates", "spicy food")])
    assert over(clean(tells, bar("yes", last)), bar("yes", last))
    assert not over(clean(tells, bar("yes", last, **ORDERED)), bar("yes", last, **ORDERED))
    paid = bar("yes", last, billed=True, **ORDERED)
    assert over(clean(tells, paid), paid)
    # The line that says what it comes to waits for the learner to catch it.
    everything = bar("yes", {"told": told(*ALL)}, **ORDERED)
    assert not over(clean(did(total=360), everything), everything)
    # And so does one that orders something more.
    more = bar("yes", {"told": told(*ALL)})
    assert not over(clean(did(order=[one("beer")]), more), more)


def test_a_line_that_cant_be_so_is_said_again() -> None:
    talk = talking(bar(**ORDERED), Line("you", "เช็คบิลครับ"))
    wrong = {**HERS, "line": "สองร้อยบาทครับ", "did": did(total=200)}
    right = {**HERS, "line": "สามร้อยหกสิบบาทครับ", "did": did(total=360)}
    line, asked = run_line([wrong, right], talk)
    assert line["did"]["bill"] and not line["done"] and "360 baht, not 200" in asked[1]


def test_the_feedback_says_who_each_thing_was_for() -> None:
    off = ("Ploy is a nurse.", "This isn't what I ordered. I ordered a grilled fish.")
    text = feedback_message(talking(replace(bar("yes"), off=off), Line("you", "ครับ")))
    assert "What the learner never told Mali, or the waiter when it's about an order:" in text
    assert "2. This isn't what I ordered." in text


# ==== The API ====

SENT: dict[str, Any] = {
    "money": "baht",
    "room": 2,
    "items": [
        {
            "id": i.id,
            "name": i.name,
            "price": i.price,
            "drink": i.drink,
            "hated": i.hated,
            "loved": i.loved,
        }
        for i in MENU.items
    ],
}


def test_the_turn_endpoint_takes_a_menu() -> None:
    took = {**HERS, "line": "ปลาครับ", "did": did(order=[one("fish")])}
    play, seen = playing(took, took, took)
    http = client(play)
    lines = [*BODY["lines"], {"speaker": "them", "text": "ได้ครับ", "waiter": True}]
    lines.append({"speaker": "you", "text": "ขออันนี้ครับ", "about": "fish"})
    got = http.post("/api/situations/turn", json=body(lines, menu=SENT), headers=AUTH)
    assert got.status_code == 200, got.text
    assert got.json()["did"]["who"] == "waiter"
    assert gender_of("th", got.json()["voice"], full_voices(LANGUAGES["th"].voices)) == "male"
    assert seen[0].picture is not None and seen[0].picture.meeting is not None
    assert seen[0].picture.meeting.menu == MENU
    assert seen[0].lines[2].waiter and seen[0].lines[3].about == "fish"
    # Whose glass it is comes with a drink that's picked, and not with something this server doesn't know.
    for about, glass in (("beer", "stranger"), ("stew", "")):
        said_of = {**lines[3], "about": about, "glass": "stranger"}
        http.post("/api/situations/turn", json=body([*lines[:3], said_of], menu=SENT), headers=AUTH)
        assert seen[-1].lines[3].glass == glass
    for wrong in (
        {"dishes": ["stew"]},
        {"ordered": [{"thing": "stew", "count": 1}]},
        {"slip": {"asked": "fish", "brought": "stew"}},
    ):
        bad = body(menu={**SENT, **wrong})
        assert http.post("/api/situations/turn", json=bad, headers=AUTH).status_code == 422


def test_the_rules_for_the_menu_are_in_the_intro() -> None:
    alone, both = meeting.intro("Thai", "Ploy"), meeting.intro("Thai", "Ploy", meeting.FRIEND)
    assert ordering.intro("Ploy", friend=False) in alone and "{" not in alone
    assert ordering.intro("Ploy", friend=True) in both and "{" not in both
    assert "friend" not in ordering.intro("Ploy", friend=False)


def test_a_dish_is_for_the_friend_only_where_one_walks_in() -> None:
    def who(friend: bool) -> Any:
        return ordering.schema(MENU, friend=friend)["order"]["items"]["properties"]["for"]["items"][
            "enum"
        ]

    assert who(True) == ["learner", "stranger", "friend"] and who(False) == ["learner", "stranger"]


def test_an_evening_with_nobody_else_coming_is_never_said_to_have_one() -> None:
    picture = Picture(5, game="meet", meeting=replace(ALONE, menu=MENU))
    intro = play_intro(talking(picture))
    assert "have never met" in intro and "Never end the conversation yourself" in intro
    assert not re.search(r"friend\b", intro.replace("a friend of yours", ""))
    assert "friend" not in people(picture, "th")
    schema = did_schema(picture)["properties"]
    assert schema["who"]["enum"] == ["stranger", "waiter"] and "introduced" not in schema
    everything = replace(ALONE, menu=MENU, known=ALL)
    text = "\n".join(turn_parts(replace(picture, meeting=everything)))
    assert "knows all five, and that ends nothing" in text and "come over" not in text
    # Nothing is left to say about all five while there are some to find out.
    assert "ends nothing" not in "\n".join(turn_parts(picture))


def test_leaving_without_the_check_is_mentioned_once_and_never_refused() -> None:
    owing = replace(MENU, ordered=(Count(MENU.items[0].id, 1),), billed=False)

    def text(menu: Any) -> str:
        return "\n".join(turn_parts(Picture(5, game="meet", meeting=replace(ALONE, menu=menu))))

    assert "should ask for the check first" in text(owing) and "let them go" in text(owing)
    assert "should ask" not in text(replace(owing, billed=True)) and "should ask" not in text(MENU)
