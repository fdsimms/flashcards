"""Whether something was counted right (counting.py). A right line must never come out as a mistake."""

import pytest

from franki_reader.counting import NOUNS, groups, words_of

RIGHT = """มะม่วงสามลูกครับ
มะม่วง 3 ลูก
มะม่วง3ลูกครับ
ผมมีกาแฟสองแก้ว
กาแฟเย็นสองแก้วครับ
กาแฟสองถ้วยครับ
กระเป๋าสีดำสองใบกับหมวกหนึ่งใบ
กระเป๋าสองใบและแอปเปิ้ลสองลูกครับ
ขอกาแฟแก้วหนึ่งครับ
ขอน้ำสองขวด
ขอสองแก้วครับ
เอาอีกสองลูก
มะม่วงสามลูกห้าสิบบาท
กล้วยหนึ่งหวี
ส้มสิบสองลูกครับ
หมวกใหญ่สองใบ
จานสองใบครับ
แอปเปิลสองลูก
มีกาแฟสองแก้วแล้วก็น้ำหนึ่งขวด
มีมะม่วงอยู่สามลูก
เพื่อนสองคนซื้อส้มสามลูก"""
# Said of an amount, which has nothing to do with the word that counts the thing.
NEITHER = """มะม่วงสองกิโลเท่าไหร่ครับ
ส้มหนึ่งถุง
หมวกใบนี้ร้อยบาท
ผมกินข้าวตอนสองทุ่ม
มีหมวกกี่ใบครับ
มะม่วงสองจาน"""
OFF = """order|ดื่มสองกาแฟครับ
order|มีสามมะม่วงครับ
order|เอาสองหมวก
order|มีสองจาน
missing|กาแฟสองครับ
missing|มะม่วงสาม
missing|มีกระเป๋าสองกับแอปเปิ้ลสองลูก
wrong|มะม่วงสามใบครับ
wrong|กระเป๋าสองลูก
wrong|กระเป๋าสีดำสองตัวครับ
wrong|หมวก2ลูก
wrong|กระเป๋าสองใบกับแอปเปิ้ลสองใบ
wrong|กาแฟสองคน
an|มะม่วงสามอันครับ
an|กระเป๋าสองอัน
unsure|กาแฟสองแล้วครับ
unsure|กาแฟสองเก้าครับ
unsure|กระเป๋าสองไปครับ
unsure|มะม่วงสามถูกครับ"""


@pytest.mark.parametrize("line", RIGHT.splitlines())
def test_a_right_line_is_never_a_mistake(line: str) -> None:
    found = groups(words_of(line))
    assert found and {g.how for g in found} == {"right"}


@pytest.mark.parametrize("line", NEITHER.splitlines())
def test_an_amount_says_nothing_of_the_counting_word(line: str) -> None:
    assert all(g.how == "right" or g.word == "จาน" for g in groups(words_of(line)))


@pytest.mark.parametrize("case", OFF.splitlines())
def test_what_is_off_is_told_apart(case: str) -> None:
    how, line = case.split("|")
    assert [g.how for g in groups(words_of(line)) if g.how != "right"] == [how]


def test_how_many_there_are() -> None:
    assert [g.number for g in groups(words_of("มะม่วงสามลูกกับส้ม 12 ลูก"))] == [3, 12]
    assert [g.number for g in groups(words_of("ส้มสิบสองลูกกับหมวกสิบใบ"))] == [12, 10]


def test_everything_a_lesson_draws_can_be_counted_right_at_every_number() -> None:
    """Some of these are one word in the dictionary (สามแก้ว), which hid the number."""
    not_right = []
    for noun, words in NOUNS.items():
        for word in words:
            for number, said in enumerate(
                ["หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า", "สิบ"], 1
            ):
                for line in (f"{noun}{said}{word}ครับ", f"มี{noun}{said}{word}กับหมวกสองใบค่ะ"):
                    first = [(g.noun, g.number, g.word, g.how) for g in groups(words_of(line))][:1]
                    if first != [(noun, number, word, "right")]:
                        not_right.append(line)
    assert not_right == []


def test_a_wrong_classifier_is_wrong_at_every_number() -> None:
    missed = []
    for noun, words in NOUNS.items():
        for word in {"ลูก", "ใบ", "แก้ว", "ตัว", "คน"} - words:
            for said in ["สอง", "สาม", "สี่", "ห้า"]:
                line = f"{noun}{said}{word}ครับ"
                if [g.how for g in groups(words_of(line))] != ["wrong"]:
                    missed.append(line)
    assert missed == []
