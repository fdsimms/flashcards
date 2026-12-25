"""How a line's punctuation and a title's spaces are put right (typography.py)."""

import pytest

from franki_reader.cast import quote_spans
from franki_reader.coverage import Lexicon, parse_line
from franki_reader.languages import LANGUAGES
from franki_reader.typography import (
    QUOTATION_MARKS,
    close_up_title,
    comma_after_quote,
    dash_after_quote,
    full_width_marks,
    period_after_quote,
    with_that,
    written,
)


def test_a_period_goes_after_a_closing_quotation_mark_in_russian_spanish_and_polish() -> None:
    assert period_after_quote("Он|сказал: «Иду|*домой*.»", "ru") == "Он|сказал: «Иду|*домой*»."
    assert period_after_quote("Dijo: «Voy|a|casa.»", "es") == "Dijo: «Voy|a|casa»."
    assert period_after_quote("Dijo: “Voy|a|casa.”", "es") == "Dijo: “Voy|a|casa”."
    assert period_after_quote("„Idźcie|za|mną.”", "pl") == "„Idźcie|za|mną”."
    # A question, an exclamation and an ellipsis belong to the quotation.
    for kept in ("«Ты|где?»", "«Иди!»", "«Ну...»", "«Ну…»"):
        assert period_after_quote(kept, "ru") == kept
    # Other languages are left as written.
    assert period_after_quote("Sie|sagte: »Ich|gehe.«", "de") == "Sie|sagte: »Ich|gehe.«"
    assert period_after_quote("Elle|dit: «Je|pars.»", "fr") == "Elle|dit: «Je|pars.»"


def test_a_comma_goes_after_a_closing_quotation_mark_in_every_language_but_english() -> None:
    assert comma_after_quote("«Jeg|er|her,»|sier|~Mia~.", "nb") == "«Jeg|er|her»,|sier|~Mia~."
    assert comma_after_quote("„Ich|komme,“|sagt|sie.", "de") == "„Ich|komme“,|sagt|sie."
    assert comma_after_quote("“Yes,”|she|said.", "en") == "“Yes,”|she|said."
    # A comma between two words, or before an opening mark, isn't touched.
    assert comma_after_quote("Er|sagt,|„Ja“.", "de") == "Er|sagt,|„Ja“."


@pytest.mark.parametrize(
    ("language", "line", "right"),
    [
        ("ru", "«Мы|остаёмся,»|говорит|~Аня~.", "«Мы|остаёмся»,|—|говорит|~Аня~."),
        ("ru", "«Где|ты?»|спрашивает|она.", "«Где|ты?»|—|спрашивает|она."),
        ("ru", "~Аня~|пришла. «Иду,»|говорит|она.", "~Аня~|пришла. «Иду»,|—|говорит|она."),
        ("ru", "«Человек,» — отвечает|он.", "«Человек», — отвечает|он."),
        ("pl", "„Tam,”|mówi|~Bit~.", "„Tam”|–|mówi|~Bit~."),
        ("pl", "„Gdzie|on|jest?”|pyta|~Tomek~.", "„Gdzie|on|jest?”|–|pyta|~Tomek~."),
        # No dash inside a sentence, before a new one, or where nobody is named.
        ("ru", "Он|сказал|«да»|и|ушёл.", "Он|сказал|«да»|и|ушёл."),
        ("ru", "«Иди!» ~Аня~|ушла.", "«Иди!» ~Аня~|ушла."),
        ("ru", "Он|говорит: «Иди|сюда».", "Он|говорит: «Иди|сюда»."),
        ("ru", "«Метро»|закрыто.", "«Метро»|закрыто."),
    ],
)
def test_russian_and_polish_have_a_dash_before_who_said_it(
    language: str, line: str, right: str
) -> None:
    assert written(line, language) == right  # type: ignore[arg-type]
    # Already right, it stays as it is.
    assert written(right, language) == right  # type: ignore[arg-type]


def test_no_dash_is_added_in_other_languages() -> None:
    assert dash_after_quote("«Jeg|er|her»,|sier|hun.", "nb") == "«Jeg|er|her»,|sier|hun."


@pytest.mark.parametrize(
    ("line", "right"),
    [
        ("แม่|ตอบ “ได้|สิ”", "แม่|ตอบ|ว่า “ได้|สิ”"),
        ("~พลอย~|หัวเราะ แล้ว|ถาม|แม่ “ไป|ไหม”", "~พลอย~|หัวเราะ แล้ว|ถาม|แม่|ว่า “ไป|ไหม”"),
        (
            "~เจมส์~|ถาม “ดีใจ|ไหม” ~พลอย~|ตอบ “ดีใจ”",
            "~เจมส์~|ถาม|ว่า “ดีใจ|ไหม” ~พลอย~|ตอบ|ว่า “ดีใจ”",
        ),
        ("แม่|ถาม|ว่า “ไป|ไหม”", "แม่|ถาม|ว่า “ไป|ไหม”"),
        # No verb of saying, or one that isn't what opens the quotation.
        ("แม่|ยิ้ม “ไป|นอน”", "แม่|ยิ้ม “ไป|นอน”"),
        ("แม่|พูด|แล้ว “ไป|นอน”", "แม่|พูด|แล้ว “ไป|นอน”"),
        ("แม่|ตอบ ยิ้ม “ไป|นอน”", "แม่|ตอบ ยิ้ม “ไป|นอน”"),
        ("แม่|ไม่|ตอบ “ไป|นอน”", "แม่|ไม่|ตอบ “ไป|นอน”"),
        # After a quotation of its own, the verb is that one's: the next is somebody else's answer.
        ("“ทำไม|คะ” ~พลอย~|ถาม “เขา|กลัว” ป้า|ตอบ", "“ทำไม|คะ” ~พลอย~|ถาม “เขา|กลัว” ป้า|ตอบ"),
        ("“ไป|ไหม” แม่|ยิ้ม แล้ว|ถาม “หิว|ไหม”", "“ไป|ไหม” แม่|ยิ้ม แล้ว|ถาม|ว่า “หิว|ไหม”"),
        ("“ไป|นอน”", "“ไป|นอน”"),
    ],
)
def test_a_thai_verb_of_saying_takes_that_before_a_quotation(line: str, right: str) -> None:
    assert with_that(line) == right


def test_thai_quotations_are_in_curly_marks() -> None:
    assert written("แม่|ยิ้ม «ไป|นอน»", "th") == "แม่|ยิ้ม “ไป|นอน”"
    assert written("Она|говорит: «Иди».", "ru") == "Она|говорит: «Иди»."


def test_every_language_is_asked_for_marks_the_voices_can_find() -> None:
    assert set(QUOTATION_MARKS) == set(LANGUAGES)
    for marks in QUOTATION_MARKS.values():
        opening, closing = marks.split()
        assert quote_spans(f"{opening}a{closing}") == [(0, 3)]


def test_japanese_exclamation_and_question_marks_are_written_full_width() -> None:
    assert full_width_marks("「もう|何|も|する|な!大きい|音|が|出る|よ」", "ja") == (
        "「もう|何|も|する|な！大きい|音|が|出る|よ」"
    )
    assert full_width_marks("だれ|です|か?", "ja") == "だれ|です|か？"
    # Other languages keep their own marks.
    assert full_width_marks("Wer|bist|du?", "de") == "Wer|bist|du?"
    assert full_width_marks("Иди!", "ru") == "Иди!"


@pytest.mark.parametrize(
    ("line", "right"),
    [
        ("«Il|répond|à|~Mia~!»|dit|~Hugo~.", "«§Il|répond|à|~Mia~_!§»|dit|~Hugo~."),
        ("«Je|pars,»|dit|~Mia~.", "«§Je|pars§»,|dit|~Mia~."),
        ("Elle|dit:|«|Où|est|*le|chat*|?|»", "Elle|dit§:|«§Où|est|*le|chat*_?§»"),
        ("Quoi ?!|Il|dort ;|il|est|10:30.", "Quoi_?!|Il|dort_;|il|est|10:30."),
        ("Qui?|Moi…", "Qui_?|Moi…"),
    ],
)
def test_french_has_a_non_breaking_space_inside_its_quotation_marks_and_before_high_marks(
    line: str, right: str
) -> None:
    # § is a non-breaking space and _ a narrow one.
    right = right.replace("§", "\u00a0").replace("_", "\u202f")
    assert written(line, "fr") == right
    assert written(right, "fr") == right
    # They stay in the line as it's read, and a word is found the same beside them.
    plain, _ = parse_line(right, spaced=True)
    assert plain == right.replace("|", " ").replace("*", "").replace("~", "")
    assert len(quote_spans(plain)) == right.count("«")


def test_other_languages_have_no_space_before_a_mark() -> None:
    assert written("«Jeg|er|her!»|sier|hun.", "nb") == "«Jeg|er|her!»|sier|hun."
    # One pasted between two words, or before a comma, is an ordinary space.
    assert parse_line("Ich\u00a0bin|hier\u00a0, ja", spaced=True)[0] == "Ich bin hier, ja"


def test_a_thai_title_has_no_space_between_its_words() -> None:
    segment = Lexicon(["ที่", "แม่"]).segment
    assert close_up_title("แกง ที่ แม่ ชอบ", "th", segment) == "แกงที่แม่ชอบ"
    assert close_up_title("เผ็ด มาก", "th", segment) == "เผ็ดมาก"
    # Between two clauses, and beside a number, the space belongs there.
    for right in ("ไม่กลับแล้ว ไปไหนดี", "ข้าวเหนียวมะม่วงของมาลี ตอนที่ 2", "งานที่โรงเรียน"):
        assert close_up_title(right, "th", segment) == right
    assert close_up_title("La casa roja", "es", segment) == "La casa roja"
