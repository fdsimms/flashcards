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
    RULES,
    STATES,
    THINGS,
    Picture,
    Placed,
    can_be,
    can_pick,
    changed,
    clean_called,
    clean_draw,
    clean_said,
    describe,
    intro,
    name_of,
    told,
    turn_parts,
    word_of,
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
    feedback_system,
    next_line,
    play_intro,
)

MALI = Roles("a friend", "a friend", "Mali", "female")
CAT = Placed("cat", "under", "table", "sleeping")
DRAWN = (Placed("table"), CAT)
NOW = 3  # an app with every drawing this server knows (`Picture.draws`)


def picture_talk(picture: Picture, *lines: tuple[str, str]) -> Conversation:
    said = tuple(Line(s, t) for s, t in lines)  # type: ignore[arg-type]
    return Conversation("th", SCENE, MALI, said, picture=picture)


def change(thing: str, **rest: Any) -> dict[str, Any]:
    """A change as Claude writes one: every field, the ones it leaves empty."""
    return {"thing": thing, "place": "", "of": "", "state": "", "color": "", "gone": False, **rest}


# ==== What a line changes ====


def test_a_thing_on_another_brings_it_when_it_isnt_drawn_yet() -> None:
    got = clean_draw([change("cat", place="under", of="table", state="sleeping")], (), NOW)
    assert got == [
        {"thing": "table"},
        {"thing": "cat", "state": "sleeping", "place": "under", "of": "table"},
    ]
    # With the table there already, only the cat is new.
    assert len(clean_draw([change("cat", place="on", of="table")], (Placed("table"),), NOW)) == 1


def test_what_cant_be_drawn_is_left_out() -> None:
    assert clean_draw([change("unicorn"), "cat", None, {}], (), NOW) == []
    assert clean_draw("cat", (), NOW) == []
    # A refrigerator doesn't sleep, and nobody stands on a table.
    assert clean_draw([change("fridge", state="sleeping", color="beige")], (), NOW) == [
        {"thing": "fridge"}
    ]
    assert clean_draw([change("man", place="on", of="table")], (), NOW) == [
        {"thing": "man", "place": "floor"}
    ]


def test_a_change_that_changes_nothing_is_left_out() -> None:
    assert clean_draw([change("cat", place="under", of="table"), change("table")], DRAWN, NOW) == []
    assert clean_draw([change("dog", gone=True)], DRAWN, NOW) == []
    assert clean_draw([change("cat", state="running")], DRAWN, NOW) == [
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


def noodles_line(drawing: tuple[Placed, ...], *changes: dict[str, Any]) -> tuple[Placed, ...]:
    """The drawing after a line, as Claude's changes are kept and the phone makes them."""
    for step in RULES.clean(list(changes), Picture(6, drawing, draws=NOW)):
        drawing = changed(drawing, step)
    return drawing


def test_noodles_never_stand_in_a_second_bowl() -> None:
    table = Placed("table")
    on_table = Placed("noodles", place="on", of="table")
    bowl = change("bowl", place="on", of="table")
    in_bowl = change("noodles", place="in", of="bowl")
    # Said in one line, in either order.
    assert noodles_line((table,), bowl, in_bowl) == (table, on_table)
    assert noodles_line((table,), in_bowl, bowl) == (table, on_table)
    # A bowl drawn before is rubbed out, and so is one from before this rule, on the next line.
    drawn = (table, Placed("bowl", place="on", of="table"))
    assert noodles_line(drawn, in_bowl) == (table, on_table)
    assert noodles_line((*drawn, Placed("noodles", place="in", of="bowl"))) == (table, on_table)
    # With no place said they wait for one.
    assert noodles_line((), change("bowl"), in_bowl) == (Placed("noodles", waiting=True),)
    # A bowl with something else in it stays.
    egg = change("egg", place="in", of="bowl")
    assert "bowl" in [p.thing for p in noodles_line(drawn, egg, in_bowl)]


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
    assert "empty" in turn_parts(Picture(6, draws=NOW))[0]


def test_what_has_no_place_yet_waits_and_is_asked_about() -> None:
    dog = clean_draw([change("dog", state="sleeping")], (), NOW)
    assert dog == [{"thing": "dog", "state": "sleeping"}]
    drawing = changed((), dog[0])
    assert drawing == (Placed("dog", state="sleeping", waiting=True),)
    parts = "\n".join(turn_parts(Picture(6, (*drawing, Placed("cat", state="sitting")))))
    assert "- dog, sleeping, waiting beside it" in parts and "the dog: where it goes" in parts
    assert "the cat:" not in parts
    # Any place puts it in, the floor included, and only furniture and people go straight in.
    floor = [{"thing": "dog", "place": "floor"}]
    assert clean_draw([change("dog", place="floor")], drawing, NOW) == floor
    assert changed(drawing, floor[0]) == (Placed("dog", state="sleeping"),)
    assert not any(changed((), {"thing": t})[0].waiting for t in ("man", "bed", "door", "tv"))


def test_anything_but_a_person_has_a_color_and_is_asked_for_one_it_has_to_tell() -> None:
    assert clean_draw([change("door", color="red")], (), NOW) == [{"thing": "door", "color": "red"}]
    assert clean_draw([change("man", color="red")], (), NOW) == [{"thing": "man"}]
    drawing = (Placed("door", state="closed"), Placed("bed"), Placed("shoes"))
    asked = "\n".join(turn_parts(Picture(6, drawing, uncolored=("bed",))))
    assert "the bed: its color" in asked and "the door:" not in asked and "the shoes:" not in asked
    # An app from before it says has colors on shoes and shirts alone.
    assert "You haven't been told: the shoes: its color." in "\n".join(
        turn_parts(Picture(6, drawing))
    )


def test_the_app_counts_what_has_been_told() -> None:
    assert "1 more thing" in "\n".join(turn_parts(Picture(6, DRAWN, told=5)))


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


# ==== Showing the friend a thing and asking what it's called ====

ASKED = Line("you", "อันนี้ภาษาไทยเรียกว่าอะไรครับ", about="basket")
CALLS_IT = {"lines": [], "words": [], "said": [], "called": [{"number": 1, "word": " ตะกร้า "}]}


def showing(*lines: Line, check_from: int = 0) -> Conversation:
    talk = Conversation("th", SCENE, MALI, lines, picture=Picture(4))
    return replace(talk, check_from=check_from)


def test_the_friend_sees_only_the_thing_shown_and_is_told_to_name_it() -> None:
    talk = showing(Line("them", "มีอะไรอีกไหมคะ"), ASKED)
    assert "Learner (showing you the basket): อันนี้" in conversation_message(talk)
    assert "ask what it is called" in play_intro(talk) and "draw nothing for it" in play_intro(talk)


def test_any_conversation_can_be_asked_how_to_say_something() -> None:
    scene = Conversation("th", "Ordering street food", MALI, ())
    for talk in (scene, replace(scene, friend=True), showing()):
        assert "ask" in play_intro(talk) and "how to say something" in play_intro(talk)
    assert "a word the line asks how to say" in feedback_system(scene)


def test_the_feedback_gives_what_each_thing_shown_is_called() -> None:
    talk = showing(ASKED, Line("them", "ตะกร้าค่ะ"), Line("you", "ครับ", about="cat"), ASKED)
    message = feedback_message(talk)
    assert "Learner line 0 (showing their partner the basket): " in message
    assert "What the learner showed their partner:\n1. basket\n2. cat\n" in message
    fake = FakeClient(response("end_turn", json.dumps(CALLS_IT)))
    finish(claude_feedback(fake)(talk))  # type: ignore[arg-type]
    assert "called" in fake.calls[0]["output_config"]["format"]["schema"]["required"]
    asked = [
        {"word": "ตะกร้า", "english": "basket", "why": "asked"},
        {"word": "ตะเกียบ", "english": "chopsticks", "why": "asked"},
    ]
    got = clean_feedback({**CALLS_IT, "words": asked}, talk, CHECKER)
    assert got["called"] == [{"thing": "basket", "word": "ตะกร้า"}]
    # It has its own place, so it isn't among the words to add too.
    assert [w["word"] for w in got["words"]] == ["ตะเกียบ"]


def test_a_thing_shown_before_the_lines_being_judged_isnt_asked_about_again() -> None:
    talk = showing(ASKED, Line("them", "ตะกร้าค่ะ"), Line("you", "ครับ"), check_from=2)
    assert "What the learner showed" not in feedback_message(talk)
    fake = FakeClient(response("end_turn", '{"lines": [], "words": [], "said": []}'))
    finish(claude_feedback(fake)(talk))  # type: ignore[arg-type]
    assert "called" not in fake.calls[0]["output_config"]["format"]["schema"]["properties"]
    assert clean_feedback(CALLS_IT, talk, CHECKER)["called"] == []


def test_what_a_thing_is_called_is_left_out_when_its_unusable() -> None:
    raw = [{"number": 2, "word": "แมว|"}, {"number": 1, "word": "ก"}, {"number": 1, "word": "ข"}, 4]
    assert clean_called(raw, ("basket", "cat")) == [{"thing": "basket", "word": "ก"}]
    assert clean_called(None, ("basket",)) == []


def test_what_somebody_has_on_is_drawn_a_piece_at_a_time() -> None:
    red = {"thing": "woman", "garment": "shirt", "color": "red"}
    shoes = {"thing": "woman", "garment": "shoes"}
    raw = [change("woman", garment="shirt", color="red"), change("woman", garment="shoes")]
    assert clean_draw(raw, (), NOW) == [red, shoes]
    dressed = changed(changed((), red), shoes)
    assert dressed == (Placed("woman", wear=(("shirt", "red"), ("shoes", ""))),)
    assert describe(dressed[0]) == "woman, wearing a red shirt and shoes"
    # Said again it's no change, a dress takes the shirt's place, and something else can be taken off.
    assert clean_draw([change("woman", garment="shirt")], dressed, NOW) == []
    assert changed(dressed, {**red, "garment": "dress"})[0].wear == (
        ("dress", "red"),
        ("shoes", ""),
    )
    gone = changed(dressed, {"thing": "woman", "garment": "shoes", "gone": True})
    assert gone[0].wear == (("shirt", "red"),)
    # Nobody else is dressed, and only in what there is.
    assert clean_draw([change("dog", garment="hat"), change("man", garment="cape")], (), NOW) == []


def test_the_friend_asks_what_somebody_is_wearing_until_its_all_told() -> None:
    def asked(wear: tuple[tuple[str, str], ...], undressed: tuple[str, ...]) -> str:
        her = Placed("woman", state="sad", wear=wear)
        return "\n".join(turn_parts(Picture(6, (her,), told=1, draws=NOW, undressed=undressed)))

    assert "the woman: what they're wearing, and its color" in asked((), ("woman",))
    some = asked((("dress", ""),), ("woman",))
    assert "what else they're wearing" in some and "the color of the dress" in some
    assert "You haven't been told" not in asked((("dress", "red"), ("shoes", "blue")), ())


def test_the_wall_and_the_floor_are_only_their_color() -> None:
    assert clean_draw([change("wall", color="pink"), change("floor")], (), NOW) == [
        {"thing": "wall", "color": "pink"}
    ]
    parts = turn_parts(Picture(6, DRAWN, told=1, uncolored=("wall", "floor"), draws=NOW))
    assert any("the color of the wall and the floor either" in p for p in parts)
    painted = (*DRAWN, Placed("wall", color="pink"))
    parts = turn_parts(Picture(6, painted, told=2, uncolored=("floor",), draws=NOW))
    assert "- wall, pink" in parts and any("the color of the floor either" in p for p in parts)


def test_an_older_app_is_never_sent_what_it_cant_draw() -> None:
    raw = [
        change("sofa"),
        change("wall", color="pink"),
        change("man", garment="hat"),
        change("cat", place="on", of="sofa"),
        change("bed"),
    ]
    assert clean_draw(raw, (), 1) == [{"thing": "cat", "place": "floor"}, {"thing": "bed"}]
    told_so = "\n".join(turn_parts(Picture(6, DRAWN)))
    assert "you can't draw any of these" in told_so and "sofa" in told_so and "wearing" in told_so
    assert "can't draw any" not in "\n".join(turn_parts(Picture(6, DRAWN, draws=NOW)))


def test_one_thing_somebody_has_on_can_be_picked() -> None:
    assert name_of("woman.shirt") == "woman's shirt" and word_of("woman.shirt") == "shirt"
    assert can_pick("wall") and can_pick("man.glasses")
    assert not any(can_pick(x) for x in ("dog.hat", "woman.cape", "woman.", "unicorn", ""))


# ==== The API ====

BODY: dict[str, Any] = {
    "language": "th",
    "scene": "Tell Mali what you see",
    "roles": {"you": "a friend", "them": "a friend", "name": "Mali", "gender": "female"},
}


def test_the_turn_endpoint_says_what_changed_and_needs_who_is_drawing() -> None:
    hers = {**HERS, "draw": [change("cat", place="on", of="table")]}
    play, seen = playing(hers, hers, hers)
    app = client(play)
    body = {
        **BODY,
        "lines": [{"speaker": "you", "text": "มีแมวอยู่บนโต๊ะ"}],
        "picture": {
            "things": 6,
            "drawing": [
                {"thing": "shoes", "color": "red", "place": "under", "of": "bed", "state": ""},
                {"thing": "unicorn"},
                {"thing": "dog", "waiting": True},
                {"thing": "cat"},
            ],
            "told": 3,
            "uncolored": ["dog", "unicorn"],
        },
    }
    got = app.post("/api/situations/turn", json=body, headers=AUTH).json()
    assert got["draw"] == [{"thing": "table"}, {"thing": "cat", "place": "on", "of": "table"}]
    shoes = Placed("shoes", "under", "bed", "", "red")
    assert seen[0].picture == Picture(
        6,
        (Placed("bed"), shoes, Placed("dog", waiting=True), Placed("cat")),
        told=3,
        uncolored=("dog",),
    )
    # What a line shows them comes with it, and one this server doesn't know is only the line.
    for about, told_of in (("basket", "basket"), ("unicorn", "")):
        shown = {**body, "lines": [{"speaker": "you", "text": "อันนี้อะไร", "about": about}]}
        app.post("/api/situations/turn", json=shown, headers=AUTH)
        assert seen[-1].lines[0].about == told_of
    without: dict[str, Any] = {**body, "roles": None, "lines": []}
    assert app.post("/api/situations/turn", json=without, headers=AUTH).status_code == 422


def test_the_turn_endpoint_takes_what_somebody_has_on() -> None:
    hers = {**HERS, "draw": [change("woman", garment="shoes", color="black")]}
    play, seen = playing(hers, hers)
    body: dict[str, Any] = {
        **BODY,
        "lines": [{"speaker": "you", "text": "รองเท้าสีดำ", "about": "woman.shoes"}],
        "picture": {
            "things": 7,
            "drawing": [
                {"thing": "woman", "state": "sad", "wear": {"shirt": "red", "cape": "red"}}
            ],
            "told": 1,
            "uncolored": ["wall"],
            "undressed": ["woman"],
            "draws": NOW,
        },
    }
    got = client(play).post("/api/situations/turn", json=body, headers=AUTH).json()
    assert got["draw"] == [{"thing": "woman", "garment": "shoes", "color": "black"}]
    picture = seen[0].picture
    assert picture is not None and picture.undressed == ("woman",) and picture.draws == NOW
    assert picture.drawing == (Placed("woman", state="sad", wear=(("shirt", "red"),)),)
    assert seen[0].lines[0].about == "woman.shoes"


def test_other_conversations_have_no_drawing() -> None:
    play, seen = playing({**HERS, "draw": [change("cat")]})
    app = client(play)
    body = {**BODY, "lines": [{"speaker": "you", "text": "ครับ"}], "partner": "friend"}
    got = app.post("/api/situations/turn", json=body, headers=AUTH).json()
    assert seen[0].picture is None and "draw" not in got


def test_a_picture_outside_is_of_one_place_and_has_no_color() -> None:
    assert clean_draw([change("park", color="red", place="on", of="table")], (), NOW) == [
        {"thing": "park"}
    ]
    park = changed((), {"thing": "park"})
    assert clean_draw([change("park")], park, NOW) == []
    # It's in one place, and not in a room anymore.
    assert [p.thing for p in changed((*park, CAT), {"thing": "beach"})] == ["cat", "beach"]
    assert [p.thing for p in changed((Placed("wall", color="red"),), {"thing": "farm"})] == ["farm"]
    assert clean_draw([change("sky", color="pink"), change("rain")], park, NOW) == [
        {"thing": "sky", "color": "pink"},
        {"thing": "rain"},
    ]


def test_the_friend_asks_where_it_is_and_about_the_weather_until_told() -> None:
    def asked(*drawn: Placed, unplaced: bool = False, weather: bool = False) -> str:
        told = Picture(7, drawn, told=len(drawn), draws=NOW, unplaced=unplaced, weather=weather)
        return "\n".join(turn_parts(told))

    first = asked(unplaced=True, weather=True)
    assert "a street, a park, a beach or a farm" in first and "either: ask that next" in first
    # Somewhere else has been said, or nothing of it yet.
    assert "haven't been told where" in asked(Placed("cow"), unplaced=True)
    after = asked(Placed("farm"), weather=True)
    assert "what the weather is like" in after and "told where" not in after
    assert "weather" not in asked(Placed("farm"), Placed("rain"))


def test_a_bag_is_carried_and_an_older_app_isnt_sent_a_new_garment() -> None:
    raw = [change("man", garment="shirt"), change("man", garment="jacket", color="red")]
    assert clean_draw(raw, (), 2) == [{"thing": "man", "garment": "shirt"}]
    assert len(clean_draw(raw, (), NOW)) == 2
    told_so = "\n".join(turn_parts(Picture(6, DRAWN, draws=2)))
    assert "jacket on anyone" in told_so and "shirt on anyone" not in told_so
    both = (("jacket", "red"), ("bag", "blue"))
    assert describe(Placed("grandmother", wear=both)) == (
        "grandmother, wearing a red jacket and carrying a blue bag"
    )
    assert describe(Placed("man", wear=(("bag", ""),))) == "man, carrying a bag"
