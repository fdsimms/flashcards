"""Finders for Thai's grammar points (grammar.py has the rest, grammar_points.json the points).
The points follow the Thai course (src/tools/courses/thai.ts), one or more to a unit.

A finder gets a line's words as the Thai checker segments them (coverage.py). Thai points are words
(เคย, กำลัง, ที่สุด) or short runs of them (ก็ได้, ใช่ไหม), matched on that segmentation:
- The segmenter sometimes joins a word onto the next (กำลังกิน), so `_thai` counts a word starting
  with the marker too, except listed look-alikes: ต้องการ (want) isn't ต้อง (must).
- A run (`_run`) is found however the segmenter cut it: as one word, or as several in a row.
- Where the same word means something else, its neighbors decide: เป็น before a noun is "to be",
  after a verb at the end of a line it's "know how to".
These are close, not perfect: a word that only a sentence's meaning tells apart can be missed or
counted wrongly, and a text's revision only asks for a point the finder confirms.
"""

from collections.abc import Callable

Span = tuple[int, int]
Finder = Callable[[list[str]], list[Span]]


def _thai(
    marker: str,
    *not_these: str,
    not_first: bool = False,
    not_before: tuple[str, ...] = (),
    not_after: tuple[str, ...] = (),
) -> Finder:
    """The marker as a word, or a word that starts with it, except `not_these` (words that merely
    start with it). Where the same word means something else, by its neighbors: `not_first` skips
    it as a line's first word (แล้วคุณล่ะ, "and you?", isn't "already"), `not_before` and
    `not_after` skip it next to the words listed (เสียงเพราะ, "a sweet voice", isn't "because")."""

    def find(ws: list[str]) -> list[Span]:
        out = []
        for i, w in enumerate(ws):
            if not (
                w == marker or (w.startswith(marker) and not w.startswith(not_these or ("\0",)))
            ):
                continue
            if (
                (not_first and i == 0)
                or (i + 1 < len(ws) and ws[i + 1] in not_before)
                or (i > 0 and ws[i - 1] in not_after)
            ):
                continue
            out.append((i, i + 1))
        return out

    return find


def _thai_any(*finders: Finder) -> Finder:
    return lambda ws: sorted({span for f in finders for span in f(ws)})


def _word(
    *words: str,
    not_first: bool = False,
    not_before: tuple[str, ...] = (),
    not_after: tuple[str, ...] = (),
) -> Finder:
    """One of `words` exactly, as a word of its own: for a short word that starts many others (มี,
    ของ, กับ), where `_thai`'s "starts with" would find มีด (knife) and กับข้าว (side dishes)."""

    def find(ws: list[str]) -> list[Span]:
        return [
            (i, i + 1)
            for i, w in enumerate(ws)
            if w in words
            and not (not_first and i == 0)
            and not (i + 1 < len(ws) and ws[i + 1] in not_before)
            and not (i > 0 and ws[i - 1] in not_after)
        ]

    return find


def _run(*runs: str, not_after: tuple[str, ...] = ()) -> Finder:
    """Each of `runs` (ก็ได้, ใช่ไหม) wherever the line's words in a row spell it exactly, however
    the segmenter cut it: ก็ได้ as one word, or ก็ then ได้."""

    def find(ws: list[str]) -> list[Span]:
        out = []
        for i in range(len(ws)):
            if i > 0 and ws[i - 1] in not_after:
                continue
            for run in runs:
                text, j = "", i
                while j < len(ws) and len(text) < len(run):
                    text += ws[j]
                    j += 1
                if text == run:
                    out.append((i, j))
                    break
        return out

    return find


# What closes a line or a clause after a word: the polite endings, the soft ones, and question words.
_ENDINGS = frozenset(
    (
        "ครับ",
        "ค่ะ",
        "คะ",
        "นะ",
        "จ้ะ",
        "จ้า",
        "ไหม",
        "มั้ย",
        "หรือเปล่า",
        "หรือยัง",
        "แล้ว",
        "เลย",
        "ด้วย",
        "หรอ",
        "ล่ะ",
    )
)

_NUMBERS = frozenset(
    [
        "หนึ่ง",
        "สอง",
        "สาม",
        "สี่",
        "ห้า",
        "หก",
        "เจ็ด",
        "แปด",
        "เก้า",
        "สิบ",
        "ยี่สิบ",
        "ร้อย",
        "พัน",
        "หมื่น",
        "แสน",
        "ล้าน",
        "กี่",
        "หลาย",
    ]
)

# The common classifiers (the app's THAI_COUNTING_WORDS, src/core/thaiCounting.ts, and a few more).
_CLASSIFIERS = frozenset(
    [
        "ตัว",
        "คน",
        "เล่ม",
        "คัน",
        "ใบ",
        "ลูก",
        "หลัง",
        "ขวด",
        "แก้ว",
        "แห่ง",
        "อัน",
        "ชิ้น",
        "ที่",
        "เรื่อง",
        "ครั้ง",
        "ชุด",
        "คู่",
        "ดอก",
        "ต้น",
        "จาน",
        "ชาม",
        "ห่อ",
        "ถุง",
        "กล่อง",
        "เม็ด",
        "แผ่น",
        "เครื่อง",
        "ห้อง",
        "ฉบับ",
        "หัว",
        "แท่ง",
        "ซอง",
        "กระป๋อง",
        "ถ้วย",
    ]
)


def _is_number(w: str) -> bool:
    return w in _NUMBERS or w.isdigit()


def _counted(ws: list[str]) -> list[Span]:
    """A number and a classifier after it (สองแก้ว, 3 คน), as two words or one."""
    out = []
    for i, w in enumerate(ws):
        if _is_number(w) and i + 1 < len(ws) and ws[i + 1] in _CLASSIFIERS:
            out.append((i, i + 2))
        elif any(w.startswith(n) and w[len(n) :] in _CLASSIFIERS for n in _NUMBERS):
            out.append((i, i + 1))
    return out


def _where(*places: str) -> Finder:
    """อยู่ with one of `places` after it, saying where: อยู่บน, อยู่ใน, อยู่ที่."""

    def find(ws: list[str]) -> list[Span]:
        return [
            (i, i + 2)
            for i, w in enumerate(ws)
            if w == "อยู่" and i + 1 < len(ws) and ws[i + 1] in places
        ]

    return find


# Verbs that ไป or มา after them turns into a direction: เอามา (bring), กลับไป (go back).
_MOVING = frozenset(
    [
        "เอา",
        "พา",
        "กลับ",
        "เดิน",
        "วิ่ง",
        "ขับ",
        "บิน",
        "ขึ้น",
        "ลง",
        "เข้า",
        "ออก",
        "ส่ง",
        "ถือ",
        "ย้าย",
        "ข้าม",
        "ผ่าน",
        "หยิบ",
        "ซื้อ",
        "โทร",
    ]
)


def _direction(ws: list[str]) -> list[Span]:
    """ไป or มา after a verb of moving or carrying, or after its object (เอาน้ำมา)."""
    return [
        (i, i + 1)
        for i, w in enumerate(ws)
        if w in ("ไป", "มา")
        and ((i > 0 and ws[i - 1] in _MOVING) or (i > 1 and ws[i - 2] in ("เอา", "พา", "ส่ง")))
    ]


def _be(ws: list[str]) -> list[Span]:
    """คือ, and เป็น before what someone is (เป็นครู). เป็น closing a line after a verb is "know
    how to" (`_know_how`)."""
    return [
        (i, i + 1)
        for i, w in enumerate(ws)
        if w == "คือ" or (w == "เป็น" and i + 1 < len(ws) and ws[i + 1] not in _ENDINGS)
    ]


def _know_how(ws: list[str]) -> list[Span]:
    """เป็น after a verb, closing the line or before an ending (ว่ายน้ำเป็นไหม)."""
    return [
        (i, i + 1)
        for i, w in enumerate(ws)
        if w == "เป็น" and i > 0 and (i + 1 == len(ws) or ws[i + 1] in _ENDINGS)
    ]


def _got_to(ws: list[str]) -> list[Span]:
    """ได้ before a verb (ได้ไป, ไม่ได้ซื้อ). ได้ after a verb, closing a line or before an ending,
    is "can"; ก็ได้ is "that's fine"."""
    return [
        (i, i + 1)
        for i, w in enumerate(ws)
        if w == "ได้"
        and i + 1 < len(ws)
        and ws[i + 1] not in _ENDINGS
        and not (i > 0 and ws[i - 1] == "ก็")
    ]


# Words after which ที่ is "at" (a place) or "that" after a feeling, not a relative clause.
_NOT_RELATIVE_AFTER = frozenset(
    [
        "อยู่",
        "ไป",
        "มา",
        "ทำงาน",
        "เรียน",
        "กิน",
        "นอน",
        "เจอ",
        "พัก",
        "ถึง",
        "จอด",
        "รอ",
        "เกิด",
        "ตอน",
        "ขอบคุณ",
        "ดีใจ",
        "เสียใจ",
        "ยินดี",
    ]
)
_NOT_RELATIVE_BEFORE = frozenset(("สุด", "แล้ว", "นี่", "นั่น", "โน่น", "ไหน", *_NUMBERS))


def _relative(ws: list[str]) -> list[Span]:
    """ที่ after a noun, joining what's said about it (ร้านที่ชอบ)."""
    return [
        (i, i + 1)
        for i, w in enumerate(ws)
        if w == "ที่"
        and i > 0
        and ws[i - 1] not in _NOT_RELATIVE_AFTER
        and not (i + 1 < len(ws) and ws[i + 1] in _NOT_RELATIVE_BEFORE)
    ]


# Verbs of thinking and saying that take ว่า for "that".
_SAYING = frozenset(
    [
        "คิด",
        "บอก",
        "รู้",
        "หวัง",
        "รู้สึก",
        "ได้ยิน",
        "เชื่อ",
        "แน่ใจ",
        "เข้าใจ",
        "สงสัย",
        "กลัว",
        "ลืม",
        "จำ",
        "เห็น",
    ]
)


def _that(ws: list[str]) -> list[Span]:
    """ว่า after a verb of thinking or saying (คิดว่า), or before จะ (ว่าจะ, "planning to")."""
    return [
        (i, i + 1)
        for i, w in enumerate(ws)
        if w == "ว่า"
        and ((i > 0 and ws[i - 1] in _SAYING) or (i + 1 < len(ws) and ws[i + 1] == "จะ"))
    ]


# What a length of time is counted in.
_TIME_UNITS = frozenset(["วัน", "ปี", "เดือน", "อาทิตย์", "สัปดาห์", "ชั่วโมง", "นาที", "นาน"])


def _for_so_far(ws: list[str]) -> list[Span]:
    """มา, a length of time, then แล้ว: มาสองวันแล้ว, มานานแล้ว."""
    out = []
    for i, w in enumerate(ws):
        if w != "มา":
            continue
        for j in range(i + 1, min(i + 5, len(ws))):
            if ws[j] == "แล้ว":
                between = ws[i + 1 : j]
                if any(b in _TIME_UNITS or b.endswith(tuple(_TIME_UNITS)) for b in between):
                    out.append((i, j + 1))
                break
    return out


def _doubled(ws: list[str]) -> list[Span]:
    """A word said twice with ๆ (ช้าๆ), whether ๆ comes as a word of its own or on the end of one."""
    out = []
    for i, w in enumerate(ws):
        if w == "ๆ" and i > 0:
            out.append((i - 1, i + 1))
        elif len(w) > 1 and w.endswith("ๆ"):
            out.append((i, i + 1))
    return out


FINDERS: dict[str, Finder] = {
    # The polite endings as well as the soft ones: a lesson's lines are read in a woman's voice, so
    # without ค่ะ and คะ here every kept example was an นะ one (ครับ is for texts in a man's voice).
    "th.particles": _word("ครับ", "ค่ะ", "คะ", "นะ", "นะคะ", "นะครับ", "น่ะ"),
    "th.to_be": _be,
    "th.yes_no": _thai_any(
        _thai("ไหม", not_after=("ใช่",)), _thai("มั้ย", not_after=("ใช่",)), _thai("หรือเปล่า")
    ),
    "th.have": _word("มี"),
    # ของ is also "things": ซื้อของ, go shopping.
    "th.possessive": _word("ของ", not_after=("ซื้อ", "เก็บ", "ขาย", "ส่ง")),
    "th.with": _word("กับ"),
    "th.want": _thai("อยาก"),
    # Not the ไม่ of ยังไม่, ไม่ค่อย, ไม่เคย, ไม่ต้อง or ไม่ได้, which are points of their own.
    "th.negation": _thai_any(
        _word(
            "ไม่",
            not_after=("ยัง",),
            not_before=("ค่อย", "เคย", "ต้อง", "ได้", "ไหว", "ใช่"),
        ),
        _run("ไม่ใช่"),
    ),
    "th.either": _run("ก็ได้"),
    "th.classifiers": _counted,
    "th.ongoing": _thai(
        "กำลัง",
        "กำลังใจ",
        "กำลังกาย",
        "กำลังซื้อ",
        "กำลังคน",
        "กำลังสอง",
        "กำลังไฟ",
        "กำลังงาน",
        "กำลังจะ",
        not_before=("จะ",),
    ),
    "th.location": _where("ใน", "บน", "ใต้", "ที่", "ตรง", "ระหว่าง", "ไหน"),
    # The second line is words of their own to the segmenter: อยู่หลังบ้าน comes as อยู่ and หลังบ้าน.
    "th.beside": _where(
        *("ข้าง", "หน้า", "หลัง"),
        *("ข้างบ้าน", "หน้าบ้าน", "หลังบ้าน", "ข้างๆ", "ข้างหน้า", "ข้างหลัง"),
    ),
    # Not จะ after กำลัง: กำลังจะ is "about to".
    "th.future": _thai("จะ", not_after=("กำลัง",)),
    # Not ทำไม (why), which comes first, where the lesson says the others come at the end.
    "th.question_words": _word(
        "อะไร", "ที่ไหน", "ไหน", "เมื่อไหร่", "ใคร", "ยังไง", "อย่างไร", "กี่", "เท่าไหร่"
    ),
    "th.go_come": _direction,
    "th.tag_question": _run("ใช่ไหม", "ใช่มั้ย", "ใช่หรือเปล่า", "ใช่ป่ะ"),
    # Not แล้วแต่ ("it depends") or แล้วก็ ("and then"), nor แล้ว opening a line ("and you?").
    "th.already": _thai("แล้ว", "แล้วแต่", "แล้วก็", "แล้วกัน", not_first=True),
    "th.about_to": _run("กำลังจะ"),
    "th.know_how": _know_how,
    "th.since": _run("ตั้งแต่"),
    "th.together": _word("กัน", "กันเถอะ", not_first=True),
    "th.not_very": _run("ไม่ค่อย"),
    # Not ที่นี่ (here) or ตอนนี้ (now).
    "th.this_that": _word("นี้", "นั้น", "โน้น", "นี่", "นั่น", "โน่น", not_after=("ที่", "ตอน", "เดี๋ยว")),
    "th.too": _run("เกินไป"),
    "th.so": _word("จัง", "จังเลย"),
    "th.not_yet": _run("ยังไม่"),
    "th.must": _thai("ต้อง", "ต้องการ", "ต้องห้าม", "ต้องตา", "ต้องใจ", "ต้องโทษ", "ต้องหา"),
    "th.first": _thai("ก่อน"),
    # Not the ให้ of ขอให้ (a wish) or ทำให้ (makes), which are points of their own.
    "th.give": _word("ให้", not_after=("ขอ", "ทำ")),
    "th.try": _thai("ลอง"),
    "th.ever": _thai("เคย"),
    "th.got_to": _got_to,
    "th.duration": _for_so_far,
    "th.manage": _word("ไหว"),
    "th.relative": _relative,
    "th.make_feel": _run("ทำให้"),
    # กว่าจะ is "by the time", not a comparison.
    "th.comparison": _thai("กว่า", "กว่าจะ", not_before=("จะ",)),
    "th.superlative": _thai("ที่สุด"),
    "th.if": _thai("ถ้า"),
    "th.think_that": _that,
    "th.wish": _run("ขอให้"),
    "th.repeat": _doubled,
    "th.finish": _thai("เสร็จ"),
    # เพราะ also means "sweet-sounding": เสียงเพราะ, เพราะมาก.
    "th.because": _thai("เพราะ", not_after=("เสียง", "เพลง"), not_before=("มาก", "จัง", "จริง")),
    "th.passive": _word("โดน"),
    # Not ตอนนี้ (now).
    "th.when": _thai("ตอน", "ตอนนี้", not_before=("นี้",)),
}
