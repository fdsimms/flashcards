"""At a stall: what the seller is told, and what a line of theirs settles (selling.py)."""

import asyncio
import json
from dataclasses import replace
from typing import Any

from scripted import ENTRIES
from test_app import AUTH
from test_generator import FakeClient, finish, response
from test_situations import CHECKER, COST, TURN, client, playing

from franki_reader.describing import Picture
from franki_reader.generator import Usage
from franki_reader.lexicon import Entry
from franki_reader.picture_games import can_pick
from franki_reader.selling import clean, clean_named, did_schema, intro, over, problem, turn_parts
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
from franki_reader.stall import Handed, Ordered, Stall, Ware

HERS = {**TURN, "line": "ได้ค่ะ", "english": "Sure."}
SELLER = Roles("a customer", "the seller at a street food stall", "The seller", "female")


def ware(id: str, price: int = 0, **more: Any) -> Ware:
    known: dict[str, Any] = {"name": id, "many": False, "sold": id, "word": id, "low": 0, "per": ""}
    known |= {"option": "", "handed": False}
    return Ware(**{**known, "id": id, "price": price, **more})


NOODLES = Stall(
    "a street food stall",
    "a word of greeting",
    ("which noodles", "what to drink"),
    ("There is one bowl left.",),
    "baht",
    10,
    (
        ware("pork", 50, sold="pork noodles", option="chili", handed=True),
        ware("shrimp", 60, sold="shrimp noodles", option="chili", handed=True),
        ware("chili", facts=("It is free",)),
        ware("water", 10, option="ice", handed=True),
    ),
)
FRUIT = Stall(
    "a fruit stall",
    "a word of greeting",
    (),
    (),
    "baht",
    10,
    (
        ware("mangoes", 60, many=True, per="kilo", word="mango"),
        ware("limes", 5, many=True, per="piece", word="lime"),
        ware("hat", 100, low=80),
    ),
)
START = Picture(4, game="shop", stall=NOODLES)
AT_FRUIT = Picture(3, game="shop", stall=FRUIT)


def at(picture: Picture, **now: Any) -> Picture:
    assert picture.stall is not None
    return replace(picture, stall=replace(picture.stall, **now))


BOUGHT = at(START, order=(Ordered("shrimp", 1, "no"),), counter=(Handed("bowl", "shrimp", "yes"),))


def buying(picture: Picture, *lines: Line) -> Conversation:
    return Conversation("th", "Street food", SELLER, lines, picture=picture)


def did(**what: Any) -> dict[str, Any]:
    return {"order": [], "lowered": [], "fixed": False, "total": 0, "paid": False, **what}


def asked(thing: str, count: float = 0, option: str = "", gone: bool = False) -> dict[str, Any]:
    return {"thing": thing, "count": count, "option": option, "gone": gone}


# ==== What the seller is told ====


def test_the_seller_knows_the_whole_stall() -> None:
    said = "\n".join(turn_parts(START))
    assert (
        "- shrimp (`shrimp`, sold as shrimp noodles): 60 baht. Ask whether they want chili." in said
    )
    assert "- chili (`chili`): Not sold by itself. It is free." in said
    assert "They hadn't asked for anything" in said
    assert "You put these on the counter for them: pork noodles, shrimp noodles, water." in said
    assert (
        "once each, the next once they have the one before or don't want it: which noodles; "
        in said
    )
    fruit = "\n".join(turn_parts(AT_FRUIT))
    assert "- mangoes (`mangoes`): 60 baht a kilo." in fruit
    assert "- limes (`limes`): 5 baht each." in fruit
    assert "The lowest you go is 80." in fruit
    assert "counter" not in fruit and "one after another" not in fruit
    assert "{" not in intro("Thai", "The seller")


def test_whats_still_to_ask_is_said() -> None:
    shrimp = "\n".join(turn_parts(at(START, order=(Ordered("shrimp", 1, ""),))))
    assert "last line: whether" not in shrimp
    assert (
        "Still to ask, unless their last line says: whether they want chili in the shrimp" in shrimp
    )
    assert "comes to" not in shrimp
    fruit = "\n".join(turn_parts(at(AT_FRUIT, order=(Ordered("mangoes", 0, ""),))))
    assert "how many kilos of mangoes they want" in fruit
    two = at(AT_FRUIT, order=(Ordered("mangoes", 2, ""), Ordered("limes", 3, "")))
    said = "\n".join(turn_parts(two))
    assert "2 kilos of mangoes; 3 limes" in said and "That comes to 135 baht." in said
    assert "Still to ask" not in said


def test_a_wrong_bowl_is_the_learners_to_point_out() -> None:
    said = "\n".join(turn_parts(BOUGHT))
    assert "What they are buying (before their last line): shrimp noodles without chili." in said
    assert "On the counter in front of them: shrimp noodles with chili." in said
    assert "the shrimp noodles came with chili, and they asked for none" in said
    assert "say nothing of it unless they do" in said
    right = at(BOUGHT, counter=(Handed("bowl", "shrimp", "no"),))
    assert "mistake" not in "\n".join(turn_parts(right))


def test_the_seller_has_no_name_and_sees_whats_pointed_at() -> None:
    start = conversation_message(buying(START))
    assert "You are the seller at a street food stall, a woman." in start
    assert "say the seller's first line, a word of greeting." in start
    talk = buying(BOUGHT, Line("them", "ได้แล้วค่ะ"), Line("you", "อันนี้มีพริกครับ", about="bowl"))
    said = conversation_message(talk)
    assert "The seller: ได้แล้วค่ะ" in said
    assert "Learner (pointing at the shrimp noodles on the counter): อันนี้มีพริกครับ" in said
    assert said.endswith("Say the seller's next line.")


def test_only_whats_there_can_be_pointed_at() -> None:
    assert can_pick("shrimp", START) and not can_pick("cat", START)
    assert can_pick("bowl", BOUGHT) and not can_pick("bowl", START)


# ==== What a line settles ====


def test_a_line_adds_only_what_the_stall_sells() -> None:
    raw = did(
        order=[asked("shrimp", 2, "yes"), asked("chili"), asked("cat"), "x"], lowered=["pork"]
    )
    assert clean(raw, START) == {"order": [{"thing": "shrimp", "option": True}], "lowered": []}
    assert clean(None, START) == {"order": [], "lowered": []}
    assert clean(did(order=[asked("water", gone=True)]), START)["order"] == []
    gone = did(order=[asked("shrimp", gone=True)])
    assert clean(gone, BOUGHT)["order"] == [{"thing": "shrimp", "gone": True}]


def test_fruit_is_sold_by_the_half_kilo_and_the_piece() -> None:
    raw = did(order=[asked("mangoes", 1.5), asked("limes", 3.0, "yes")])
    order = [{"thing": "mangoes", "count": 1.5}, {"thing": "limes", "count": 3}]
    assert clean(raw, AT_FRUIT)["order"] == order
    assert clean(did(order=[asked("mangoes")]), AT_FRUIT)["order"] == [{"thing": "mangoes"}]
    many = did(order=[asked("limes", 40)])
    assert "10 is the most you have of the limes" in problem(many, AT_FRUIT)
    assert clean(many, AT_FRUIT)["order"] == []


def test_paying_waits_until_nothing_is_left_to_ask() -> None:
    paid = did(paid=True)
    assert "haven't asked for anything" in problem(paid, START)
    assert "paid" not in clean(paid, START)
    half = did(order=[asked("shrimp")], paid=True)
    assert "ask whether they want chili in the shrimp noodles" in problem(half, START)
    assert problem(did(paid=True, total=60), BOUGHT) == ""
    assert over(clean(paid, BOUGHT), BOUGHT) and not over(clean(did(), BOUGHT), BOUGHT)


def test_a_wrong_total_is_said_again() -> None:
    two = did(order=[asked("mangoes", 2)], total=130)
    assert "comes to 120 baht, not 130" in problem(two, AT_FRUIT)
    assert problem({**two, "total": 120}, AT_FRUIT) == ""
    # What a price comes down to counts at once.
    assert problem(did(order=[asked("hat")], lowered=["hat"], total=80), AT_FRUIT) == ""


def test_other_noodles_take_the_first_ones_place() -> None:
    assert problem(did(order=[asked("pork")], total=50), BOUGHT) == ""
    with_water = at(BOUGHT, order=(*(BOUGHT.stall.order if BOUGHT.stall else ()),))
    assert problem(did(order=[asked("water", 0, "no")], total=70), with_water) == ""


def test_only_a_mistake_is_put_right() -> None:
    fixed = did(fixed=True)
    assert problem(fixed, BOUGHT) == "" and clean(fixed, BOUGHT)["fixed"] is True
    right = at(BOUGHT, counter=(Handed("bowl", "shrimp", "no"),))
    assert "as they asked for it" in problem(fixed, right)
    assert "fixed" not in clean(fixed, right)


# ==== The line ====


def run_line(answers: list[dict[str, Any]], picture: Picture) -> tuple[dict[str, Any], list[str]]:
    said: list[str] = []

    async def play(
        entries: list[Entry], conversation: Conversation, feedback: str
    ) -> tuple[dict[str, Any], Usage]:
        said.append(feedback)
        return answers[len(said) - 1], COST

    talk = buying(picture, Line("you", "เอาอันนี้ครับ"))
    line, _, _ = asyncio.run(next_line(play, ENTRIES, talk, CHECKER))
    return line, said


def test_what_a_line_did_goes_with_it() -> None:
    line, said = run_line([{**HERS, "did": did(order=[asked("shrimp")])}], START)
    assert line["did"] == {"order": [{"thing": "shrimp"}], "lowered": []}
    assert line["done"] is False and said == [""] and "draw" not in line
    line, _ = run_line([{**HERS, "repeat": True, "did": did(paid=True)}], BOUGHT)
    assert line["did"] == {"order": [], "lowered": []}


def test_a_wrong_total_goes_back_once_and_paying_ends_it() -> None:
    wrong, right = did(paid=True, total=90), did(paid=True, total=60)
    line, said = run_line([{**HERS, "did": wrong}, {**HERS, "did": right}], BOUGHT)
    assert "not 90" in said[1] and line["done"] is True
    assert line["did"] == {"order": [], "lowered": [], "paid": True}


# ==== The feedback ====


def test_the_feedback_gives_each_pointed_line_with_the_things_name() -> None:
    picture = replace(
        BOUGHT, shows=("They bought shrimp noodles.",), off=("This has chili in it.",)
    )
    lines = (
        Line("them", "รับอะไรดีคะ"),
        Line("you", "เอาอันนี้ครับ", about="shrimp"),
        Line("them", "ใส่พริกไหมคะ"),
        Line("you", "อันนี้เรียกว่าอะไรครับ", about="chili"),
        Line("them", "พริกค่ะ"),
        Line("you", "ไม่ใส่ครับ"),
    )
    talk = buying(picture, *lines)
    message = feedback_message(talk)
    assert "their partner was the seller at a street food stall." in message
    assert "Learner line 1 (pointing at the shrimp): เอาอันนี้ครับ" in message
    assert "1. shrimp\n2. chili" in message and "1. This has chili in it." in message
    assert "- They bought shrimp noodles." in message
    assert "Then give `named`" in feedback_system(talk)
    assert "named" in feedback_schema(talk)["properties"]
    raw = {
        "lines": [],
        "words": [],
        "said": [{"number": 1, "line": "อันนี้มีพริกครับ"}],
        "called": [{"number": 2, "word": "พริก"}],
        "named": [
            {"index": 1, "line": "เอาก๋วยเตี๋ยวกุ้งครับ"},
            {"index": 5, "line": "ไม่ใส่พริกครับ"},
        ],
    }
    out = clean_feedback(raw, talk, CHECKER)
    assert out["called"] == [{"thing": "chili", "word": "พริก"}]
    assert out["named"] == [{"index": 1, "line": "เอาก๋วยเตี๋ยวกุ้งครับ"}]
    assert out["said"] == ["อันนี้มีพริกครับ"]


def test_a_named_line_that_adds_nothing_is_left_out() -> None:
    pointed = {1: "เอากุ้งครับ", 3: "เอาอันนี้ครับ"}
    raw = [
        {"index": 1, "line": "เอากุ้งครับ "},
        {"index": 3, "line": "ก|"},
        {"index": 3, "line": "ข"},
        {"index": 3, "line": "ค"},
        7,
    ]
    assert clean_named(raw, pointed) == [{"index": 3, "line": "ข"}]
    assert clean_named(None, pointed) == []


# ==== The API ====

BODY: dict[str, Any] = {
    "language": "th",
    "scene": "Street food",
    "roles": {
        "you": "a customer",
        "them": "the seller at a street food stall",
        "name": "The seller",
        "gender": "female",
    },
    "lines": [
        {"speaker": "them", "text": "สวัสดีค่ะ"},
        {"speaker": "you", "text": "เอาอันนี้ครับ", "about": "shrimp"},
    ],
    "picture": {
        "game": "shop",
        "things": 2,
        "stall": {
            "place": "a street food stall",
            "first": "a word of greeting",
            "courses": ["which noodles"],
            "rules": [],
            "money": "baht",
            "most": 10,
            "wares": [
                {
                    "id": "shrimp",
                    "name": "shrimp",
                    "sold": "shrimp noodles",
                    "word": "shrimp",
                    "price": 60,
                    "option": "chili",
                    "handed": True,
                    "facts": [],
                }
            ],
            "order": [],
            "counter": [],
        },
    },
}


def test_the_turn_endpoint_takes_a_stall() -> None:
    play, seen = playing({**HERS, "did": did(order=[asked("shrimp")])})
    http = client(play)
    got = http.post("/api/situations/turn", json=BODY, headers=AUTH)
    assert got.status_code == 200, got.text
    assert got.json()["did"] == {"order": [{"thing": "shrimp"}], "lowered": []}
    assert got.json()["game"] == "shop" and "draw" not in got.json()
    picture = seen[0].picture
    assert picture is not None and picture.stall is not None
    assert picture.stall.wares[0].sold == "shrimp noodles"
    assert seen[0].lines[1].about == "shrimp"
    for wrong in ({"game": "shop", "things": 2}, {**BODY["picture"], "game": "move"}):
        bad = http.post("/api/situations/turn", json={**BODY, "picture": wrong}, headers=AUTH)
        assert bad.status_code == 422


def test_claude_can_only_name_what_the_stall_has() -> None:
    fake = FakeClient(response("end_turn", json.dumps({**HERS, "did": did()})))
    finish(claude_play(fake)(ENTRIES, buying(START), ""))  # type: ignore[arg-type]
    schema = fake.calls[0]["output_config"]["format"]["schema"]
    assert "draw" not in schema["properties"] and "did" in schema["required"]
    order = did_schema(START)["properties"]["order"]["items"]["properties"]
    assert order["thing"]["enum"] == ["pork", "shrimp", "chili", "water"]
