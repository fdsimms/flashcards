"""The editor's pass over a finished text (editor.py): what it's told, and which of its changes are
kept."""

from dataclasses import replace
from typing import Any

import pytest
from scripted import ENTRIES, IN_RANGE

from franki_reader import editor
from franki_reader.cast import Speaker
from franki_reader.editor import Change, EditFailed, Edits, apply, read, request_message
from franki_reader.generator import Generated, StoryContext, TextRequest, assess
from franki_reader.languages import LANGUAGES
from franki_reader.lexicon import lexicon_from

TH = lexicon_from(ENTRIES)
REQUEST = TextRequest("a food stall", stretch=(ENTRIES[3],), floor=0.95)
# The first line with its words in another order, so nothing code checks changes.
SAME_WORDS = "อยาก|กิน|ผม|*ข้าวเหนียวมะม่วง*|ครับ|ผม|อยาก|กิน|ทอน|ครับ"
LINE_1 = "ผม|อยาก|กิน|*ข้าวเหนียวมะม่วง*|ครับ|ผม|อยาก|กิน|ทอน|ครับ"


def written(draft: dict[str, Any] = IN_RANGE, request: TextRequest = REQUEST) -> Generated:
    return assess(draft, TH, request, 2)[0]


def line(n: int, text: str, english: str = "Edited.") -> Change:
    return Change("line", n, "wrong word", text, english)


def test_a_change_replaces_its_line_and_its_english_and_leaves_the_rest() -> None:
    before = written()
    change = line(1, SAME_WORDS, "I want mango sticky rice.")

    after, kept = apply(before, Edits((change,)), TH, REQUEST)

    assert kept == (change,)
    assert after.lines[0].text == SAME_WORDS and after.lines[0].speaker == "A"
    assert after.lines[0].english == "I want mango sticky rice."
    assert after.lines[1:] == before.lines[1:]
    assert after.passed and after.attempts == 2 and after.usage == before.usage
    # The writer's draft isn't touched, so the text as written is still there to fall back on.
    assert before.draft["lines"][0]["text"] == LINE_1


def test_a_right_word_the_learner_lacks_may_take_a_text_a_little_under_its_target() -> None:
    # 19 words, one unknown: 94.7%, then two unknown, 89.5%.
    before = written()
    two_unknown = line(2, "*ข้าวเหนียวมะม่วง*|ครับ!|ผม|อยาก|กิน|ครับ|ผม|อยาก|ทอน|ครับ")

    near = replace(REQUEST, floor=0.91)
    after, kept = apply(before, Edits((two_unknown,)), TH, near)
    assert kept and near.floor - editor.SLACK <= after.coverage.ratio < near.floor
    assert after.passed and not after.floor_met

    # Not further under than that, and never under the least it is given (a text heard with its
    # words hidden has one of its own).
    assert apply(before, Edits((two_unknown,)), TH, replace(near, floor=0.94)) == (before, ())
    assert apply(before, Edits((two_unknown,)), TH, near, least=0.93) == (before, ())


def test_a_text_already_under_its_target_is_not_taken_further_under() -> None:
    before = written()
    assert before.coverage.ratio < 0.96
    same = line(1, SAME_WORDS)
    worse = line(2, "*ข้าวเหนียวมะม่วง*|ครับ!|ผม|อยาก|กิน|ครับ|ผม|อยาก|ทอน|ครับ")

    after, kept = apply(before, Edits((same, worse)), TH, replace(REQUEST, floor=0.98))

    assert kept == (same,) and after.coverage.ratio == before.coverage.ratio


def test_an_edit_that_breaks_a_rule_is_left_out_and_the_others_are_kept() -> None:
    before = written()
    good = line(1, SAME_WORDS)
    # A man's line with a woman's polite word is never shown (gender.py).
    womans = line(2, "*ข้าวเหนียวมะม่วง*|ค่ะ|ผม|อยาก|กิน|ครับ|ผม|อยาก|กิน|ครับ")

    after, kept = apply(before, Edits((womans, good)), TH, REQUEST)

    assert kept == (good,)
    assert after.lines[1] == before.lines[1] and after.gender_ok


def test_an_edit_may_not_drop_the_last_use_of_a_practice_word() -> None:
    before = written()
    first = line(1, "ผม|อยาก|กิน|ครับ|ผม|อยาก|กิน|ทอน|ครับ")
    second = line(2, "ผม|อยาก|กิน|ครับ|ผม|อยาก|กิน|ครับ|ผม|อยาก|กิน|ครับ")

    after, kept = apply(before, Edits((first, second)), TH, REQUEST)

    assert kept == (first,) and after.stretch == ("ข้าวเหนียวมะม่วง",)


def test_an_edit_may_not_drop_the_last_use_of_practiced_grammar_or_bring_in_what_is_kept_out() -> (
    None
):
    without = line(1, LINE_1.replace("อยาก|", ""))
    also = line(2, "*ข้าวเหนียวมะม่วง*|ครับ!|ผม|กิน|ครับ|ผม|กิน|ครับ")
    practicing = replace(REQUEST, practice=("th.want",))

    # One use left is enough: the quota is what forced some of them in.
    _, kept = apply(written(IN_RANGE, practicing), Edits((without, also)), TH, practicing)
    assert kept == (without,)

    plain = {**IN_RANGE, "lines": [{**ln, "text": "ผม|กิน|ครับ|" * 6} for ln in IN_RANGE["lines"]]}
    avoiding = replace(REQUEST, stretch=(), avoid=("th.want",))
    wants = line(1, "ผม|อยาก|กิน|ครับ|" + "ผม|กิน|ครับ|" * 5)
    before = written(plain, avoiding)
    assert not before.faults
    assert apply(before, Edits((wants,)), TH, avoiding) == (before, ())


def test_a_change_to_a_part_the_text_does_not_have_is_ignored() -> None:
    before = written()
    missing = (Change("choice", 1, "", "x", "x"), Change("recap", 1, "", "x", "x"))
    changes = (line(0, "x"), line(3, "x"), *missing)
    assert apply(before, Edits(changes), TH, REQUEST) == (before, ())


STORY = replace(
    REQUEST,
    form="story",
    story=StoryContext(
        2, title="The stall", cast="Noi sells rice.", speakers=(Speaker("Noi", "female"),)
    ),
)
EPISODE = {
    **IN_RANGE,
    "title": "ร้านข้าว",
    "title_english": "The rice stall",
    "lines": [
        {
            "speaker": "N",
            "text": LINE_1,
            "english": "One.",
            "paragraph": True,
            "register": "neutral",
            "quotes": [],
        },
        {
            "speaker": "N",
            "text": "“ฉัน|อยาก|กิน” ฉัน|อยาก|กิน|ฉัน|อยาก|กิน",
            "english": "Two.",
            "paragraph": False,
            "register": "neutral",
            "quotes": ["Noi"],
        },
    ],
    "choices": [
        {"text": "", "english": "Nothing."},
        {"text": "ฉัน|กิน", "english": "Noi eats."},
        {"text": "ฉัน|อยาก|กิน", "english": "Noi waits."},
    ],
    "recap_line": {"text": "ฉัน|กิน", "english": "Noi ate."},
    "recap": "Noi ate.",
}


def test_choices_the_recap_and_the_title_are_edited_too() -> None:
    before = written(EPISODE, STORY)
    changes = (
        # Numbered as the reader sees them: the draft's half-empty one was never shown.
        Change("choice", 1, "", "ฉัน|อยาก|กิน|ครับ", "Noi wants to eat."),
        Change("recap", 1, "", "ฉัน|อยาก|กิน", "Noi wanted to eat."),
        Change("title", 1, "", "ร้าน ข้าวเหนียว", "The sticky rice stall"),
    )

    after, kept = apply(before, Edits(changes), TH, STORY)

    assert kept == changes
    assert [c.english for c in after.choices] == ["Noi wants to eat.", "Noi waits."]
    assert (after.recap_line, after.recap_english) == ("ฉัน|อยาก|กิน", "Noi wanted to eat.")
    assert after.title == "ร้านข้าวเหนียว" and after.title_english == "The sticky rice stall"
    assert after.recap == before.recap


def test_an_edit_may_not_change_how_many_quotations_a_line_has() -> None:
    before = written(EPISODE, STORY)
    assert not before.faults
    # Each quotation has a character's voice, given in order (cast.py).
    silent = line(2, "ฉัน|อยาก|กิน ฉัน|อยาก|กิน|ฉัน|อยาก|กิน")
    assert apply(before, Edits((silent,)), TH, STORY) == (before, ())


def test_a_word_the_editor_brings_in_is_glossed() -> None:
    before = written()
    change = line(1, LINE_1.replace("ทอน", "เงิน"))
    gloss = {"word": "*เงิน*", "english": "money", "translit": "ngoen"}

    after, _ = apply(before, Edits((change,), (gloss,)), TH, REQUEST)

    assert after.glosses["เงิน"] == "money" and after.translits["เงิน"] == "ngoen"
    assert "เงิน" not in after.missing_glosses


def test_the_editor_is_told_who_speaks_what_is_practiced_and_every_part_by_number() -> None:
    asked = request_message(written(EPISODE, STORY), STORY)

    assert "Episode 2 of an ongoing story" in asked and "Noi (female, adult)" in asked
    assert "Practice words: ข้าวเหนียวมะม่วง (mango sticky rice)" in asked
    assert "2. (quotations by Noi) “ฉัน|อยาก|กิน”" in asked
    assert "1. ฉัน|กิน\n   Noi eats.\n2. ฉัน|อยาก|กิน" in asked
    assert "Recap:\n1. ฉัน|กิน\n   Noi ate." in asked and "Title:\n1. ร้านข้าว" in asked

    request = replace(REQUEST, practice=("th.want",), avoid=("th.particles",))
    asked = request_message(written(IN_RANGE, request), request)
    assert "between A (Vendor, male), B (Customer, male)" in asked and "1. (A) ผม|" in asked
    assert "Grammar being practiced: " in asked and "Grammar to keep out: " in asked


@pytest.mark.parametrize("language", LANGUAGES)
def test_the_editor_is_told_how_each_language_marks_up_a_line(language: Any) -> None:
    prompt = editor.system_prompt(language)
    assert f"You are a native {LANGUAGES[language].name} editor" in prompt
    assert "| between" in prompt and "{" not in prompt
    assert ("translit" in prompt) == (language == "th")


def test_an_answer_is_read_field_by_field() -> None:
    good = {"part": "line", "n": 2, "problem": "x", "text": "ฉัน|กิน", "english": "I eat."}
    answer = {
        "changes": [good, {**good, "text": " "}, {**good, "part": "speaker"}, {**good, "n": "2"}],
        "glosses": [{"word": "กิน", "english": "eat"}, {"word": "ทอน"}],
    }
    assert read(answer) == Edits(
        (Change("line", 2, "x", "ฉัน|กิน", "I eat."),), ({"word": "กิน", "english": "eat"},)
    )
    assert read({"changes": [], "glosses": []}) == Edits()
    wrong: tuple[object, ...] = ([], {"changes": None, "glosses": []}, {"changes": []})
    for bad in wrong:
        with pytest.raises(EditFailed):
            read(bad)
