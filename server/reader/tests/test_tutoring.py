"""A lesson: what the learner's line did, which of the tutor's set lines follows, and what Claude is asked for
(tutoring.py)."""

import asyncio
from dataclasses import replace
from typing import Any

import pytest
from scripted import ENTRIES
from test_app import AUTH
from test_situations import CHECKER, TURN, client, playing

from franki_reader import tutoring
from franki_reader.describing import Picture
from franki_reader.gender import wrong_gender_words
from franki_reader.generator import Usage
from franki_reader.languages import LANGUAGES
from franki_reader.picture_games import can_pick, turn_schema
from franki_reader.situations import (
    CHECKED,
    TURN_SCHEMA,
    Conversation,
    Line,
    Roles,
    conversation_message,
    feedback_message,
    feedback_system,
    next_line,
    play_intro,
    to_check,
)
from franki_reader.tutor_lesson import CHOICE, GAP, TOLD, Counted, Lesson, Moment, Verdict
from franki_reader.tutoring import hear, next_moment, said_wrong, set_line, turn_parts

PIM = Roles("a student", "their Thai tutor", "Pim", "female")
MANGOES = Counted("มะม่วง", "mango", "three mangoes", 3, "ลูก")
APPLES = Counted("แอปเปิ้ล", "apple", "two apples", 2, "ลูก")
BAGS = Counted("กระเป๋า", "bag", "two bags", 2, "ใบ")
COFFEE = Counted("กาแฟ", "coffee", "two coffees", 2, "แก้ว")
WORDS = ("ลูก", "ใบ", "แก้ว")

TRY = Moment("try", (MANGOES,))
BOTH = Moment("memory", (BAGS, APPLES))


def helped(now: Moment, help: int, target: int = 0) -> Moment:
    return replace(now, help=help, target=target, other="ใบ" if help == CHOICE else "")


def lesson(now: Moment, **after: Moment) -> Picture:
    """`almost_1_0`: the second thing is off, and the first was right."""
    steps = {}
    for key, moment in after.items():
        what, *about = key.split("_")
        steps[f"{what}:{about[0]}/{''.join(about[1:])}" if about else what] = moment
    return Picture(3, game="lesson", lesson=Lesson("counting", WORDS, now, steps))


def says(picture: Picture, text: str) -> dict[str, Any] | None:
    return set_line(tutoring.with_heard(picture, text), 0)


def learner(text: str) -> tuple[Line, ...]:
    return (Line("them", "ในรูปมีอะไรบ้างคะ"), Line("you", text))


def talking(picture: Picture, *lines: Line) -> Conversation:
    return Conversation("th", "A lesson", PIM, lines, picture=picture)


# ==== What a line did ====


@pytest.mark.parametrize(
    ("line", "heard", "thing"),
    [
        ("กระเป๋าสองใบกับแอปเปิ้ลสองลูกครับ", "right", -1),
        ("แอปเปิ้ลสองลูก กระเป๋าสองใบ", "right", -1),
        ("สองใบกับสองลูก", "right", -1),
        ("กระเป๋าสองใบครับ", "part", -1),
        ("กระเป๋าสองลูกกับแอปเปิ้ลสองลูก", "almost", 0),
        ("กระเป๋าสองใบกับแอปเปิ้ลสองใบ", "almost", 1),
        ("กระเป๋าสองกับแอปเปิ้ลสองลูก", "almost", 0),
        ("กระเป๋าสองใบกับแอปเปิ้ลสองอัน", "an", 1),
        ("กระเป๋าสองไปครับ", "unsure", 0),
        ("กระเป๋าสองลูก ไม่ใช่ กระเป๋าสองใบ แอปเปิ้ลสองลูก", "right", -1),
        ("มีกระเป๋าครับ", "uncounted", 0),
        ("ไม่รู้ครับ", "lost", -1),
        ("ช่วยหน่อยครับ", "hint", -1),
        ("krapao song bai", "other", -1),
        ("แมวสามตัว", "other", -1),
        ("วันนี้ร้อนมาก", "other", -1),
    ],
)
def test_what_a_line_did(line: str, heard: str, thing: int) -> None:
    got = hear(line, BOTH)
    assert (got.heard, got.thing) == (heard, thing)


def test_what_was_right_before_counts() -> None:
    assert hear("แอปเปิ้ลสองลูก", replace(BOTH, done=(0,))).heard == "right"
    assert hear("กระเป๋าสองใบกับแอปเปิ้ลสองใบ", BOTH).done == (0,)


def test_another_number_with_the_right_word_is_right() -> None:
    got = hear("มะม่วงสี่ลูก", TRY)
    assert got.heard == "right" and got.miscounted
    line = set_line(tutoring.with_heard(lesson(TRY, right=BOTH), "มะม่วงสี่ลูก"), 0)
    assert line and line["line"].startswith("มะม่วงสามลูกนะคะ")


def test_the_word_alone_answers_what_it_was_asked_for() -> None:
    assert hear("ลูกครับ", TRY).heard == "other"
    assert hear("ลูกครับ", helped(TRY, GAP)).heard == "right"
    assert hear("ใบ", helped(TRY, GAP)).heard == "almost"
    assert hear("อัน", helped(TRY, GAP)).heard == "an"


def test_what_they_said_is_shown_around_what_is_off() -> None:
    got = hear("ผมดื่มสองกาแฟครับ", Moment("try", (COFFEE,)))
    assert got.how == "order" and got.said == ("ผม", "ดื่ม", "สอง", "กาแฟ")
    unsure = hear("กาแฟสองแล้วครับ", Moment("try", (COFFEE,)))
    assert unsure.said == ("กาแฟ", "สอง", "แล้ว") and unsure.at == 2


def test_talk_that_asks_for_nothing_is_never_judged() -> None:
    assert hear("กระเป๋าสองลูก", Moment("yours")).heard == "right"


# ==== Her set lines ====


@pytest.mark.parametrize(
    ("line", "then", "says_this"),
    [
        ("มะม่วงสามใบ", helped(TRY, 1), "เกือบถูกแล้วค่ะ ลองอีกทีนะคะ"),
        ("มะม่วงสามใบ", helped(TRY, GAP), "มะม่วงสามอะไรคะ"),
        ("มะม่วงสามใบ", helped(TRY, CHOICE), "ลูกหรือใบคะ"),
        ("มะม่วงสามใบ", helped(TRY, TOLD), "มะม่วงสามลูกค่ะ ลองพูดดูค่ะ"),
        ("มะม่วงสามใบ", replace(TRY, kind="meet", target=0), "มะม่วงสามลูกค่ะ ลองพูดดูค่ะ"),
    ],
)
def test_each_step_of_help_gives_away_only_its_own(line: str, then: Moment, says_this: str) -> None:
    got = says(lesson(TRY, almost_0=then), line)
    assert got and got["line"] == says_this


def test_an_is_understood_and_not_called_a_mistake() -> None:
    got = says(lesson(TRY, an_0=replace(TRY, kind="meet", target=0)), "มะม่วงสามอันครับ")
    assert got and got["line"].startswith("เข้าใจค่ะ ") and "เกือบ" not in got["line"]


def test_she_only_asks_again_when_she_is_not_sure() -> None:
    coffee = Moment("try", (COFFEE,))
    unsure = says(lesson(coffee), "กาแฟสองแล้วครับ")
    assert unsure and "อะไรนะคะ" in unsure["line"]
    wrong = says(lesson(coffee, almost_0=helped(coffee, 1)), "กาแฟสองใบครับ")
    assert wrong and "อะไรนะคะ" not in wrong["line"]


def test_somebody_stuck_is_helped_rather_than_asked_again() -> None:
    picture = lesson(TRY, lost=helped(TRY, GAP))
    assert picture.lesson is not None
    picture = replace(picture, lesson=replace(picture.lesson, stuck=True))
    for line in ("มีมะม่วงครับ", "มะม่วงสามถูก"):
        got = says(picture, line)
        assert got and got["line"] == "มะม่วงสามอะไรคะ"


def test_a_right_answer_is_said_back_and_the_next_picture_is_not_named() -> None:
    got = says(lesson(TRY, right=BOTH), "มะม่วงสามลูกครับ")
    assert got and got["line"] == "ใช่ค่ะ มะม่วงสามลูกค่ะ แล้วในรูปนี้มีอะไรบ้างคะ"
    assert "กระเป๋า" not in got["line"] and "ใบ" not in got["line"]


def test_told_twice_she_goes_on() -> None:
    told = helped(TRY, TOLD)
    got = says(lesson(told, almost_0=BOTH), "มะม่วงสามใบ")
    assert got and got["line"].startswith("ไม่เป็นไรค่ะ มะม่วงสามลูกค่ะ แล้ว")
    both = helped(BOTH, TOLD, 1)
    rest = says(lesson(both, almost_1=replace(BOTH, done=(1,))), "แอปเปิ้ลสองใบ")
    assert rest and rest["line"].endswith("แล้วอะไรอีกคะ")
    # With the other one right in the same line, there's nothing more in this picture to ask about.
    both_done = lesson(both, almost_1_0=Moment("buy", (MANGOES,)))
    on = says(both_done, "กระเป๋าสองใบกับแอปเปิ้ลสองใบ")
    assert on and on["line"].endswith("รับอะไรดีคะ")


def test_she_is_the_seller_at_the_market() -> None:
    buy = Moment("buy", (MANGOES, BAGS))
    start = says(lesson(BOTH, right=buy), "กระเป๋าสองใบกับแอปเปิ้ลสองลูก")
    assert start and start["line"].endswith("รับอะไรดีคะ")
    more = says(lesson(buy, right=Moment("yours")), "เอามะม่วงสามลูกครับ")
    assert more and more["line"] == "ได้ค่ะ เอาอะไรอีกคะ"


def test_her_set_lines_are_a_womans_and_glossed() -> None:
    steps = [helped(TRY, h) for h in range(1, 5)]
    lines = [says(lesson(TRY, almost_0=s), "มะม่วงสามใบ") for s in steps]
    lines += [says(lesson(TRY), t) for t in ("มีมะม่วงครับ", "มะม่วงสามถูก")]
    lines += [
        says(lesson(TRY, right=BOTH, an_0=helped(TRY, TOLD)), t)
        for t in ("มะม่วงสามลูก", "มะม่วงสามอัน")
    ]
    for line in lines:
        assert line is not None
        assert not wrong_gender_words("th", line["line"], "female")
        assert line["english"] and "—" not in line["english"]


# ==== What Claude writes ====


def test_claude_writes_what_follows_from_what_they_said() -> None:
    # Anything besides the counting is hers to answer.
    assert says(lesson(TRY, right=BOTH), "มะม่วงสามลูกครับ ผมชอบมาก") is None
    assert says(lesson(Moment("hello"), right=TRY), "สบายดีครับ") is None
    assert says(lesson(TRY, right=Moment("yours")), "มะม่วงสามลูก") is None
    assert says(lesson(TRY), "วันนี้ร้อน") is None


def told(picture: Picture, text: str) -> str:
    return "\n".join(turn_parts(tutoring.with_heard(picture, text)))


def test_claude_is_told_the_one_thing_to_do() -> None:
    assert tutoring.QUESTION in told(lesson(Moment("hello"), right=TRY), "สบายดีครับ")
    assert "mango" not in told(lesson(Moment("hello"), right=TRY), "สบายดีครับ")
    assert "their own life" in told(lesson(TRY, right=Moment("yours")), "มะม่วงสามลูก")
    assert "say goodbye" in told(lesson(Moment("yours"), right=Moment("bye")), "มีส้มสองลูก")
    unclear = told(lesson(TRY, right=BOTH), "mamuang sam luk")
    assert 'set `heard` to "right"' in unclear and "bags" not in unclear


def test_her_line_gives_nothing_away() -> None:
    at = tutoring.with_heard(lesson(TRY, right=BOTH), "มะม่วงสามลูกครับ ผมชอบมาก")
    assert said_wrong("มะม่วงสามลูกอร่อยนะคะ แล้วในรูปนี้มีอะไรบ้างคะ", at) == ""
    assert "in the picture" in said_wrong("ดีค่ะ มีกระเป๋าไหมคะ", at)
    home = tutoring.with_heard(lesson(TRY, right=Moment("yours")), "มะม่วงสามลูก")
    assert "counting word" in said_wrong("ที่บ้านมีหมวกกี่ใบคะ", home)
    assert said_wrong("ที่บ้านมีหมวกเท่าไหร่คะ", home) == ""


def test_the_prompt_has_everything_filled_in() -> None:
    picture = lesson(Moment("hello"))
    start = talking(picture)
    assert "{" not in play_intro(start) and "You are Pim" in play_intro(start)
    assert "Don't correct the learner" not in play_intro(start)
    assert "your name" in conversation_message(start)
    assert "did" in turn_schema(TURN_SCHEMA, picture)["required"]
    assert not can_pick("hint", picture)


def test_a_set_line_costs_nothing_and_asks_nobody() -> None:
    async def play(*_: Any) -> tuple[dict[str, Any], Usage]:
        raise AssertionError("Claude isn't needed for this line")

    now = talking(lesson(TRY, almost_0=helped(TRY, 1)), *learner("มะม่วงสามใบครับ"))
    line, unknown, used = asyncio.run(next_line(play, ENTRIES, now, CHECKER))
    assert line["did"] == {
        "heard": "almost",
        "done": [],
        "thing": 0,
        "how": "wrong",
        "said": ["มะม่วง", "สาม", "ใบ"],
    }
    assert not line["done"] and unknown == [] and used == Usage()


@pytest.mark.parametrize(("judged", "heard"), [("right", "right"), ("other", "other")])
def test_claude_says_whether_a_line_in_latin_letters_was_right(judged: str, heard: str) -> None:
    hers = {**TURN, "line": "ค่ะ", "english": "Yes.", "did": {"heard": judged}, "done": True}
    now = talking(lesson(TRY, right=BOTH), *learner("mamuang sam luk"))
    line, _, _ = asyncio.run(next_line(playing(hers)[0], ENTRIES, now, CHECKER))
    assert line["did"]["heard"] == heard
    # Only the phone ends a lesson, or the learner saying goodbye.
    assert line["done"] is (judged == "other")


def test_claude_has_no_say_where_the_line_could_be_told() -> None:
    hers = {**TURN, "line": "ค่ะ", "english": "Yes.", "did": {"heard": "other"}}
    now = talking(lesson(Moment("yours"), right=Moment("bye")), *learner("มีส้มสองลูก"))
    line, _, _ = asyncio.run(next_line(playing(hers)[0], ENTRIES, now, CHECKER))
    assert line["did"]["heard"] == "right" and line["done"]


def test_asking_for_it_again_stays_where_it_was() -> None:
    hers = {
        **TURN,
        "line": "อะไรนะคะ",
        "english": "Sorry?",
        "did": {"heard": "other"},
        "repeat": True,
    }
    now = talking(lesson(Moment("hello"), right=TRY), *learner("xx"))
    line, _, _ = asyncio.run(next_line(playing(hers)[0], ENTRIES, now, CHECKER))
    assert line["did"]["heard"] == "other" and line["repeat"]


# ==== The feedback ====


def test_lines_put_right_in_the_lesson_are_not_judged_again() -> None:
    picture = lesson(Moment("bye"))
    assert picture.lesson is not None
    picture = replace(picture, lesson=replace(picture.lesson, settled=(1,)))
    done = talking(picture, *learner("มะม่วงสามใบ"), *learner("ผมชอบส้ม"))
    assert to_check(done) == {3}
    assert f"{CHECKED}: มะม่วงสามใบ" in feedback_message(done)
    assert "Learner line 3: ผมชอบส้ม" in feedback_message(done)
    assert "put some of their lines right" in feedback_system(done)
    assert "put some of their lines right" not in feedback_system(
        talking(lesson(TRY), *learner("x"))
    )


def test_her_verdicts_are_cleaned() -> None:
    at = tutoring.with_heard(lesson(TRY), "กาแฟ")
    assert tutoring.clean("right", at) == {"heard": "other", "done": []}
    assert next_moment(at.lesson, Verdict("almost", 2)) == TRY  # type: ignore[arg-type]


# ==== The request ====

STEP = {
    "kind": "try",
    "things": [
        {"thing": "มะม่วง", "name": "mango", "english": "three mangoes", "count": 3, "word": "ลูก"}
    ],
}


def body(**more: Any) -> dict[str, Any]:
    return {
        "language": "th",
        "scene": "A lesson",
        "roles": {
            "you": "a student",
            "them": "their Thai tutor",
            "name": "Pim",
            "gender": "female",
        },
        "speak": False,
        "lines": [
            {"speaker": "them", "text": "ในรูปมีอะไรบ้างคะ"},
            {"speaker": "you", "text": "มะม่วงสามใบ"},
        ],
        "picture": {
            "game": "lesson",
            "things": 3,
            "lesson": {"topic": "counting", "words": list(WORDS), "now": STEP, **more},
        },
    }


def test_a_turn_says_what_was_heard(tmp_path: Any) -> None:
    app = client(tmp_path, playing(TURN)[0])
    after = {"almost:0/": {**STEP, "help": 1, "target": 0}}
    got = app.post("/api/situations/turn", json=body(after=after), headers=AUTH)
    assert got.status_code == 200, got.text
    said = got.json()
    assert said["line"] == "เกือบถูกแล้วค่ะ ลองอีกทีนะคะ" and said["game"] == "lesson"
    assert said["did"]["heard"] == "almost"
    # The friend is a woman too, and nobody else has her voice.
    assert said["voice"].startswith("th-TH-")
    assert said["voice"] != LANGUAGES["th"].voices["female"]
    assert all(w["gloss"] for w in said["words"] if w["text"].strip())


@pytest.mark.parametrize(
    "now",
    [
        {**STEP, "done": [2]},
        {**STEP, "target": 1},
        {**STEP, "help": 2},
        {**STEP, "help": 3, "target": 0},
    ],
)
def test_a_step_that_cannot_be_is_refused(tmp_path: Any, now: dict[str, Any]) -> None:
    app = client(tmp_path, playing(TURN)[0])
    assert app.post("/api/situations/turn", json=body(now=now), headers=AUTH).status_code == 422
