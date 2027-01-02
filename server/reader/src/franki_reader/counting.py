"""Whether something was counted right in a line of the learner's (docs/read-and-listen/architecture.md, Situations,
"A lesson"): the noun, the number, then the classifier that goes with that noun.

Worked out here and not by Claude, so that the same line always gets the same answer and a right one is never called
wrong. What can't be told is said to be that: a word the phone may have misheard (`unsure`), or a line about something
else (`other`).
"""

import re
from dataclasses import dataclass
from functools import lru_cache
from typing import Literal

from franki_reader import grammar
from franki_reader.coverage import Checker
from franki_reader.grammar_thai import CLASSIFIERS, NUMBERS
from franki_reader.lexicon import deck_lexicon

# Each thing a lesson draws, with every classifier that's right for it. The app's table (src/reader/picture/counted.ts)
# has the usual one, and tests/reader/picture/counted.test.ts checks that it's among these.
NOUNS: dict[str, frozenset[str]] = {
    noun: frozenset(words.split())
    for noun, words in {
        "มะม่วง": "ลูก ผล",
        "ส้ม": "ลูก ผล",
        "แอปเปิ้ล": "ลูก ผล",
        "แตงโม": "ลูก ผล",
        "กล้วย": "ลูก ผล หวี",
        "ลูกบอล": "ลูก",
        "กระเป๋า": "ใบ",
        "หมวก": "ใบ",
        "จาน": "ใบ",
        "ชาม": "ใบ",
        "กาแฟ": "แก้ว ถ้วย",
        "ชา": "แก้ว ถ้วย",
        "น้ำ": "แก้ว ขวด",
        "นม": "แก้ว ขวด กล่อง",
        "น้ำส้ม": "แก้ว ขวด",
    }.items()
}
# Another way to write or say one of them.
ALIASES = {
    "แอปเปิล": "แอปเปิ้ล",
    "แอ๊ปเปิ้ล": "แอปเปิ้ล",
    "บอล": "ลูกบอล",
    "น้ำเปล่า": "น้ำ",
    "น้ำชา": "ชา",
    "กระเป๋าถือ": "กระเป๋า",
    "น้ำส้มคั้น": "น้ำส้ม",
}
ANYTHING = (
    "อัน"  # understood for any object, so never a mistake: the usual word is given all the same
)
# A word iOS writes down for a classifier that sounds like it.
HEARD_AS = {"ไป": "ใบ", "บาย": "ใบ", "แล้ว": "แก้ว", "ถูก": "ลูก", "รูป": "ลูก", "ตั๋ว": "ตัว"}
# An amount that isn't a count of the thing itself.
MEASURES = frozenset(
    [
        "กิโล",
        "กิโลกรัม",
        "ขีด",
        "ถุง",
        "จาน",
        "บาท",
        "ทุ่ม",
        "โมง",
        "ร้อย",
        "พัน",
        "ปี",
        "วัน",
        "คู่",
        "ชิ้น",
        "ลัง",
        "แพ็ค",
        "กล่อง",
        "นาที",
        "ชั่วโมง",
        "เดือน",
        "ครั้ง",
    ]
)
POLITE = frozenset(["ครับ", "คับ", "ค่ะ", "คะ", "ค่า", "จ้ะ", "นะ", "นะคะ", "นะครับ"])
_JOINS = frozenset(["กับ", "และ", "แล้วก็", "ก็", "หน่อย", "อีก", "ด้วย"])
_COUNTS = (NUMBERS - {"กี่", "หลาย"}) | {"ศูนย์", "เอ็ด", "ยี่"}
_NUMBER = re.compile(f"(?:{'|'.join(sorted(_COUNTS, key=len, reverse=True))})+")
_FIGURES = dict(
    zip(
        ["หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า", "สิบ"], range(1, 11), strict=True
    )
) | {"เอ็ด": 1}
# Other words a lesson's lines have, so that Thai written without spaces is split where they end.
_OTHERS = [
    "ผม",
    "ฉัน",
    "ดิฉัน",
    "มี",
    "เอา",
    "ขอ",
    "ซื้อ",
    "อยาก",
    "ได้",
    "ดื่ม",
    "กิน",
    "ใน",
    "รูป",
    "สี",
    "แดง",
    "ดำ",
    "เย็น",
    "ร้อน",
    "ใหญ่",
    "เล็ก",
    "เท่าไหร่",
    "นี้",
    "นั้น",
    "ไม่",
    "ราคา",
    "ตอน",
    "ไม่รู้",
    "ไม่ทราบ",
    "จำไม่ได้",
    "ช่วย",
    "ช่วยหน่อย",
    "บอก",
    "ที่บ้าน",
    "บ้าน",
    "อยู่",
    "เห็น",
    "อะไร",
]
LOST = ("ไม่รู้", "ไม่ทราบ", "จำไม่ได้", "ไม่แน่ใจ", "นึกไม่ออก")
HINT = ("ช่วยหน่อย", "ช่วยด้วย", "ใบ้หน่อย", "ขอคำใบ้", "บอกหน่อย")

How = Literal["right", "order", "missing", "wrong", "an", "unsure"]


@dataclass(frozen=True)
class Group:
    """Something counted in a line. `noun` is empty when the line names none that's known here."""

    noun: str
    number: int  # 0 for one that isn't a small whole number
    word: str  # what's where the classifier goes
    how: How
    at: int  # where in the line's words `word` is


@lru_cache(maxsize=1)
def _checker() -> Checker:
    words = {*NOUNS, *ALIASES, *CLASSIFIERS, *_COUNTS, *HEARD_AS, *MEASURES, *POLITE, *_JOINS}
    return deck_lexicon("th", sorted(words | set(_OTHERS)))


def words_of(line: str) -> list[str]:
    return [part for w in grammar.words(line, _checker()) if w.strip() for part in _split(w)]


def _split(word: str) -> list[str]:
    """A number and what's before or after it, which the dictionary has some of as one word (สามแก้ว, น้ำหนึ่ง)."""
    number = _NUMBER.search(word)
    if not number or is_number(word):
        return [word]
    before, after = word[: number.start()], word[number.end() :]
    known = (not before or noun_of(before)) and (
        not after or after in CLASSIFIERS or after in HEARD_AS
    )
    return [part for part in (before, number[0], after) if part] if known else [word]


def is_number(word: str) -> bool:
    """A number in figures or words, several run together included (สิบสอง)."""
    return word.isdigit() or bool(_NUMBER.fullmatch(word))


def _number(words: list[str]) -> int:
    said = "".join(words)
    if said.isdigit():
        return int(said)
    teens = re.fullmatch("สิบ(.+)", said)
    return 10 + _FIGURES.get(teens[1], 0) if teens else _FIGURES.get(said, 0)


def noun_of(word: str) -> str:
    """Which of the things it names, however it's written; empty for any other word."""
    return word if word in NOUNS else ALIASES.get(word, "")


def groups(words: list[str]) -> list[Group]:
    """Everything counted in a line's words, in order."""
    out: list[Group] = []
    i = 0
    while i < len(words):
        if not is_number(words[i]):
            i += 1
            continue
        end = i
        while end < len(words) and is_number(words[end]):
            end += 1
        after = words[end] if end < len(words) else ""
        # What's counted is the nearest known noun before the number, with nothing else counted in between.
        noun, k = "", i - 1
        while k >= 0 and not noun and not is_number(words[k]) and words[k] not in POLITE | _JOINS:
            noun = noun_of(words[k])
            k -= 1
        if found := _group(words, i, end, noun, after):
            out.append(found)
            if found.how == "order":
                end += 1
        i = end
    return out


def _group(words: list[str], start: int, end: int, noun: str, after: str) -> Group | None:
    number = _number(words[start:end])
    before = words[start - 1] if start else ""
    fits = NOUNS.get(noun, frozenset())

    def found(how: How, word: str = after, at: int = end) -> Group:
        return Group(noun, number, word, how, at)

    if after in fits:
        return found("right")
    if noun and before in fits and words[start] == "หนึ่ง":
        return found("right", before, start - 1)  # กาแฟแก้วหนึ่ง, "a coffee"
    if words[end - 1] == "เก้า" and end - start == 2 and "แก้ว" in fits:
        return found("unsure", "เก้า", end - 1)  # สองเก้า is no number, and sounds like สองแก้ว
    if not noun and noun_of(after) in MEASURES:
        # "Two plates", said of plates as English would, or an amount of food: a lesson knows which it drew.
        return Group(noun_of(after), number, after, "order", end)
    if after in MEASURES:
        # Thai also counts these things by the kilo or the bag, which says nothing of the word being learned.
        return None
    if not noun:
        if (next_noun := noun_of(after)) and after not in CLASSIFIERS:
            return Group(next_noun, number, after, "order", end)
        if after == ANYTHING:
            return found("an")
        if after in CLASSIFIERS:
            return found("right")
        return found("unsure") if after in HEARD_AS else None
    if after == ANYTHING:
        return found("an")
    if HEARD_AS.get(after) in fits:
        return found("unsure")
    if after in CLASSIFIERS:
        return found("wrong")
    if not after or after in POLITE | _JOINS:
        return found("missing", "")
    return found("unsure")
