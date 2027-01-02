"""What a drill asks: the uses of a word, and its rounds, written by Claude and checked here (tutor_drill.py)."""

import asyncio
from dataclasses import replace
from typing import Any

import pytest
from test_app import AUTH
from test_situations import CHECKER, COST, client

from franki_reader import tutor_drill
from franki_reader.generator import Usage
from franki_reader.languages import Code
from franki_reader.situations import SituationFailed
from franki_reader.tutor_drill import Batch, Use, batches, clean_round, find_uses, write_drill

WANT = Use("want", "อยาก", "want to", "อยากกิน", "I want to eat.", "Before the verb")
NOT = Use("not", "ไม่...แล้ว", "not anymore", "ไม่กินแล้ว", "I'm not eating anymore.", "Around it")
ONE = Batch((WANT, NOT), 4, "food", False)
MIXED = Batch((WANT, NOT), 4, "food", True)


def made(**more: Any) -> dict[str, Any]:
    return {
        "use": 1,
        "kind": "picture",
        "ask": "รับอะไรดี",
        "ask_english": "What would you like?",
        "tell": "Say you want to eat it",
        "cues": [{"drawing": "To Eat", "word": "", "english": ""}],
        "answer": "ผมอยากกินข้าวเหนียวมะม่วง",
        "answer_english": "I want to eat mango sticky rice.",
        "also": ["อยากกินข้าวเหนียวมะม่วง", "กิน"],
        "glosses": [{"word": "รับ", "english": "to have"}, {"word": "", "english": "x"}],
        **more,
    }


def test_a_round_is_tidied() -> None:
    got, wrong = clean_round(made(), ONE, CHECKER)
    assert got is not None and not wrong
    assert got["cues"] == [{"drawing": "to-eat", "word": "", "english": ""}]
    assert got["also"] == ["อยากกินข้าวเหนียวมะม่วง"]  # the other has nothing of what's drilled in it
    assert got["glosses"] == {"รับ": "to have"} and got["use"] == "want" and not got["mixed"]


@pytest.mark.parametrize(
    ("more", "why"),
    [
        ({"use": 3}, "no use"),
        ({"use": 2}, "doesn't have ไม่...แล้ว"),
        ({"answer": "กินข้าวเหนียวมะม่วง"}, "doesn't have อยาก"),
        ({"ask": "ผมอยากกินข้าวเหนียวมะม่วง"}, "in the question"),
        ({"cues": [{"drawing": "no such thing", "word": "", "english": ""}]}, "cues"),
        ({"cues": [{"drawing": "", "word": "อยาก", "english": "want to"}]}, "cues"),
        ({"kind": "join"}, "cues"),
        ({"tell": "x" * 60}, "missing or too long"),
        ({"answer": "อยากทอนตลาดโรงเรียน"}, "words they don't know"),
    ],
)
def test_a_round_that_would_not_work_is_refused(more: dict[str, Any], why: str) -> None:
    got, wrong = clean_round(made(**more), ONE, CHECKER)
    assert got is None and why in wrong


def test_what_is_drilled_is_never_a_word_they_do_not_know() -> None:
    got, _ = clean_round(made(use=2, answer="ผมไม่กินแล้ว"), ONE, CHECKER)
    assert got is not None


def test_one_about_their_own_life_has_no_cue() -> None:
    got, _ = clean_round(made(kind="free", tell="x" * 60), MIXED, CHECKER)
    assert got is not None and got["cues"] == [] and got["mixed"]


def test_rounds_are_written_a_few_at_a_time_each_about_something_else() -> None:
    got = batches([WANT, NOT], 3, 10)
    assert [(len(b.uses), b.count, b.mixed) for b in got] == [
        (1, 3, False),
        (1, 3, False),
        (2, 8, True),
        (2, 2, True),
    ]
    assert got[2].about != got[3].about
    assert all(b.mixed for b in batches([WANT], 0, 6))


def writing(*answers: Any) -> tuple[Any, list[str]]:
    asked: list[str] = []
    queue = list(answers)

    async def write(language: Code, words: str, ask: str) -> tuple[dict[str, Any], Usage]:
        asked.append(ask)
        got = queue.pop(0)
        if isinstance(got, Exception):
            raise got
        return {"rounds": got}, COST

    return write, asked


def write(ask: Any, uses: list[Use], each: int, mixed: int) -> tuple[list[dict[str, Any]], Usage]:
    return asyncio.run(write_drill(ask, "th", "กิน", CHECKER, uses, each, mixed))


FREE = made(kind="free", answer="อยากกิน")


def test_too_few_that_work_are_asked_for_once_more_with_why() -> None:
    ask, asked = writing([made(), made(answer="กิน")], [made(answer="ผมอยากกิน")], [FREE])
    got, used = write(ask, [WANT], 3, 1)
    assert [r["mixed"] for r in got] == [False, False, True]
    assert used == COST + COST + COST
    again = next(a for a in asked if "couldn't be used" in a)
    assert "doesn't have อยาก" in again and made()["answer"] in again


def test_the_same_answer_comes_once() -> None:
    ask, _ = writing([made()], [made(kind="free")])
    got, _ = write(ask, [WANT], 1, 1)
    assert len(got) == 1


def test_a_use_with_nothing_to_ask_stops_it_and_says_what_it_cost() -> None:
    down = SituationFailed("Claude didn't answer.", COST)
    ask, _ = writing(down, [FREE])
    with pytest.raises(SituationFailed, match="didn't answer") as e:
        write(ask, [WANT], 2, 1)
    assert e.value.usage == COST + COST
    # Without the mixed ones, there's still a drill.
    ask, _ = writing([made()], down)
    assert len(write(ask, [WANT], 1, 1)[0]) == 1


def test_what_was_typed_becomes_something_to_drill() -> None:
    use = {"word": "ไม่ … แล้ว", "means": "not anymore", "text": "ไม่กินแล้ว", "english": "I'm not.", "where": "Around"}  # fmt: skip

    async def find(language: Code, typed: str) -> tuple[dict[str, Any], Usage]:
        if typed == "asdf":
            return {"word": "", "means": "", "uses": []}, COST
        odd = {**use, "text": "กิน"}
        return {"word": "ไม่ … แล้ว", "means": "not anymore", "uses": [odd, use]}, COST

    got, _ = asyncio.run(find_uses(find, "th", "not anymore"))
    assert got is not None and got["word"] == "ไม่...แล้ว"
    assert [(u["key"], u["word"]) for u in got["uses"]] == [("use-1", "ไม่...แล้ว")]
    assert asyncio.run(find_uses(find, "th", "asdf"))[0] is None


def test_the_prompt_names_the_drawings_and_the_words() -> None:
    text = tutor_drill.system("th", "กิน, ผม")
    assert "to-eat" in text and "กิน, ผม" in text
    ask, asked = writing([made()], [made(answer="อยากกินมาก")], [FREE])
    write(ask, [WANT, replace(WANT, key="again")], 1, 1)
    assert ["telling them apart" in a for a in asked] == [False, False, True]


# ==== The API ====

USE = {
    "key": "want",
    "word": "อยาก",
    "means": "want to",
    "text": "อยากกิน",
    "english": "I want to eat.",
    "where": "Before the verb",
}


def test_the_app_gets_its_rounds_word_by_word_with_their_drawings() -> None:
    ask, asked = writing([made()], [FREE])
    app = client(write_rounds=ask)
    body = {"language": "th", "uses": [USE], "each": 1, "mixed": 1, "avoid": ["ผมอยากกินมาก"]}
    got = app.post("/api/situations/drill", json=body, headers=AUTH)
    assert got.status_code == 200, got.text
    first = got.json()["rounds"][0]
    assert "".join(w["text"] for w in first["words"]) == first["answer"]
    assert got.json()["drawings"]["to-eat"].startswith("#")
    assert "ผมอยากกินมาก" in asked[0]


def test_what_cannot_be_drilled_is_said() -> None:
    async def nothing(language: Code, typed: str) -> tuple[dict[str, Any], Usage]:
        return {}, COST

    app = client(find_uses=nothing)
    url = "/api/situations/drill/uses"
    got = app.post(url, json={"language": "th", "typed": "asdf"}, headers=AUTH)
    assert got.status_code == 422 and "isn't something to drill" in got.json()["detail"]
    body = {"language": "th", "uses": [USE], "each": 1, "mixed": 1}
    assert app.post("/api/situations/drill", json=body, headers=AUTH).status_code == 503
