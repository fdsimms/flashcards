"""Which corrected lines are worth practicing (worth.py)."""

from typing import Any

import pytest
from fastapi.testclient import TestClient
from test_app import AUTH
from test_corrections import NOW, answering, client, line, scene

from franki_reader import corrections, worth
from franki_reader.corrections import Correction, NewCorrection
from franki_reader.generator import Usage
from franki_reader.languages import Code
from franki_reader.mishearing import only_misheard, only_stumbled
from franki_reader.situations import SituationFailed


@pytest.mark.parametrize(
    ("language", "said", "corrected", "only"),
    [
        # A word said twice while thinking of the next one.
        ("th", "ชอบที่นี่เพราะว่ามีมีคนน่าสนใจครับ", "ชอบที่นี่ เพราะว่ามีคนน่าสนใจครับ", True),
        ("th", "ผมชอบผมชอบกินปลาครับ", "ผมชอบกินปลาครับ", True),
        ("es", "Quiero quiero un café", "Quiero un café.", True),
        ("pl", "Mam, mam dwa koty.", "Mam dwa koty.", True),
        ("ja", "私は私は学生です", "私は学生です。", True),
        # Sounds made while thinking.
        ("th", "ผมชอบเอ่อปลาครับ", "ผมชอบปลาครับ", True),
        ("es", "Quiero um un café", "Quiero un café", True),
        # Something else changed too, or what went wasn't a repeat.
        ("th", "มีมีคนน่าสนใจ", "มีคนที่น่าสนใจ", False),
        ("th", "ผมชอบปลามากครับ", "ผมชอบปลาครับ", False),
        ("th", "มีมีหมา", "มีม้า", False),
        ("es", "Quiero quiero un café", "Quiero una café", False),
        ("es", "La perrra come", "La perra come", False),
        ("de", "Ich bin in Berlin", "Ich bin Berlin", False),
        # A word here, though it's a sound made while thinking elsewhere.
        ("de", "Ich gehe um nach Hause", "Ich gehe nach Hause", False),
        # Only its punctuation changed, or nothing.
        ("es", "Quiero un café", "Quiero un café.", False),
        ("es", "hola", "hola", False),
    ],
)
def test_a_word_said_twice_is_no_mistake(
    language: Code, said: str, corrected: str, only: bool
) -> None:
    assert only_stumbled(language, said, corrected) is only


def test_a_line_the_phone_alone_got_wrong() -> None:
    wrong = [{"wrote": "ว่าง", "said": "ย่าง"}]
    assert only_misheard("th", "คุณชอบปลาว่างไหมครับ", "คุณชอบปลาย่างไหมครับ", wrong)
    assert only_misheard("th", "คุณคุณชอบปลาว่างไหมครับ", "คุณชอบปลาย่างไหมครับ", wrong)
    assert not only_misheard("th", "คุณชอบปลาว่างไหม", "คุณชอบปลาย่างไหมครับ", wrong)
    assert not only_misheard("es", "hola", "hola", [])


def correction(kind: str, written: str, corrected: str, english: str = "") -> NewCorrection:
    return NewCorrection(written, corrected, english, "Why.", {"kind": kind, "case": None})


def said(number: int, again: bool, english: str = "I have a dog.") -> dict[str, Any]:
    return {"number": number, "again": again, "english": english}


def judge(
    answers: list[dict[str, Any] | SituationFailed],
) -> tuple[worth.JudgeWorth, list[list[str]]]:
    asked: list[list[str]] = []

    async def ask(language: Code, mistakes: list[Correction]) -> tuple[dict[str, Any], Usage]:
        asked.append([c.corrected for c in mistakes])
        answer = answers.pop(0)
        if isinstance(answer, SituationFailed):
            raise answer
        return answer, Usage()

    return ask, asked


def shown(app: TestClient) -> list[str]:
    got = app.get("/api/corrections", params={"language": "pl"}, headers=AUTH).json()
    return [c["corrected"] for c in got["corrections"]]


def test_one_with_nothing_to_practice_never_comes_back() -> None:
    ask, asked = judge([{"mistakes": [said(1, False), said(2, True)]}])
    app, engine, _ = client(judge_worth=ask)
    made = [
        correction("word_choice", "Mam pies.", "Mam psa."),
        correction("word_choice", "Znam Annę.", "Znam Kraków."),
    ]
    corrections.keep(engine.conn, "pl", "situations", made, NOW)
    # Nobody has been asked about them yet, so neither is shown; asked after that answer, once.
    assert shown(app) == []
    assert asked == [["Znam Kraków.", "Mam psa."]]
    assert shown(app) == ["Mam psa."]
    assert len(asked) == 1
    # It isn't counted as one of its kind either.
    (left,) = corrections.to_bring_back(engine.conn, "pl", NOW)
    assert left.times == 1


def test_one_that_couldnt_be_asked_about_is_asked_about_again() -> None:
    ask, asked = judge([SituationFailed("no"), {"mistakes": []}, {"mistakes": [said(1, True)]}])
    app, engine, _ = client(judge_worth=ask)
    corrections.keep(
        engine.conn, "pl", "talk", [correction("word_choice", "Mam pies.", "Mam psa.")], NOW
    )
    assert [shown(app) for _ in range(4)] == [[], [], [], ["Mam psa."]]
    assert len(asked) == 3


def test_a_repeat_is_never_kept_and_an_old_one_is_settled_without_asking() -> None:
    ask, asked = judge([])
    app, engine, _ = client(judge_worth=ask)
    twice = correction("extra_word", "Mam mam psa.", "Mam psa.")
    assert corrections.keep(engine.conn, "pl", "situations", [twice], NOW) == [None]
    engine.conn.execute(
        "INSERT INTO corrections (language, source, grp, kind, written, corrected, note, at)"
        " VALUES ('pl', 'situations', 'extra_word', 'extra_word', 'Mam mam psa.', 'Mam psa.', '', ?)",
        (NOW.isoformat(),),
    )
    assert shown(app) == [] and shown(app) == []
    assert asked == [] and corrections.to_bring_back(engine.conn, "pl", NOW) == []


def test_with_no_claude_every_one_still_comes_back() -> None:
    app, engine, _ = client()
    corrections.keep(
        engine.conn, "pl", "talk", [correction("word_choice", "Mam pies.", "Mam psa.")], NOW
    )
    assert shown(app) == ["Mam psa."]


def test_what_claude_is_asked() -> None:
    _, engine, _ = client()
    corrections.keep(
        engine.conn, "pl", "talk", [correction("word_choice", "Mam pies.", "Mam psa.")], NOW
    )
    asked = corrections.unsorted(engine.conn, "pl")
    text = worth.message("pl", asked)
    assert "1. Mam pies.\nCorrected: Mam psa.\nNote: " in text and text.startswith(
        "Language: Polish"
    )
    junk = {"mistakes": [None, {"number": 5, "again": True}, {"number": 1, "again": "yes"}]}
    assert worth.read(junk, asked) == {}


def test_what_each_says_comes_with_it_and_one_without_it_is_asked_about() -> None:
    answers: list[dict[str, Any] | SituationFailed] = [
        {"mistakes": [said(1, True, "I have a dog — really.")]},
        {"mistakes": [said(1, True, "")]},
        {"mistakes": [said(1, False, "I know Anna.")]},
    ]
    ask, asked = judge(answers)
    app, engine, _ = client(judge_worth=ask)
    given = correction("word_choice", "Mam kot.", "Mam kota.", "I have a cat.")
    corrections.keep(engine.conn, "pl", "situations", [given], NOW)
    shown(app)

    def english() -> list[str]:
        got = app.get("/api/corrections", params={"language": "pl"}, headers=AUTH).json()
        return [c["english"] for c in got["corrections"]]

    # What the check said of it stays.
    assert english() == ["I have a cat."]
    assert len(asked) == 1
    # From before its English was kept: known to be worth practicing, so only that is missing.
    old = correction("word_choice", "Znam Anna.", "Znam Annę.")
    corrections.keep(engine.conn, "pl", "situations", [old], NOW)
    engine.conn.execute("UPDATE corrections SET worth = 1 WHERE corrected = 'Znam Annę.'")
    assert english() == ["I have a cat."]
    assert english() == ["I have a cat."]
    assert asked[1:] == [["Znam Annę."], ["Znam Annę."]]
    assert english() == ["I know Anna.", "I have a cat."]
    assert len(asked) == 3


def test_a_line_wrong_only_by_what_the_phone_wrote_counts_as_right_and_isnt_kept() -> None:
    misheard = [{"wrote": "pas", "said": "psa"}]
    feedback, _ = answering(
        {
            "lines": [
                line(1, "Mam psa.", "word_choice", misheard=misheard),
                line(3, "Mam dwa psy.", "word_choice", misheard=[{"wrote": "kot", "said": "x"}, 4]),
                line(5, "Mam dom.", "extra_word"),
            ]
        }
    )
    app, _, _ = client(give_feedback=feedback)
    body = scene("Mam pas.", "Mam dwa pies.", "Mam mam dom.")
    got = app.post("/api/situations/feedback", json=body, headers=AUTH).json()
    phone, wrong, twice = got["lines"]
    assert phone["misheard"] == misheard and phone["only_misheard"] and phone["mistake"] is None
    assert wrong["misheard"] == [] and not wrong["only_misheard"] and "correction" in wrong
    # Said twice while thinking: right, as it was said.
    assert twice["verdict"] == "right" and twice["corrected"] == "Mam mam dom."
    assert got["kept"] == 1
