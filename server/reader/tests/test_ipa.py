"""IPA for the word popup: Wiktionary's tables, looked up by the word as written (ipa.py). The
expected values are what the tables hold, checked against Wiktionary's entries."""

import unicodedata

import pytest

from franki_reader import ipa
from franki_reader.coverage import Lexicon
from franki_reader.japanese import JapaneseLexicon
from franki_reader.reader import word_out
from franki_reader.spaced import SpacedLexicon


def test_a_form_has_its_own_ipa_not_its_lemmas() -> None:
    # Russian stress moves between forms, so доме isn't дом's pronunciation.
    assert ipa.ipa_of("дом", "ru") != ipa.ipa_of("доме", "ru")
    assert ipa.ipa_of("доме", "ru") is not None


def test_a_word_is_found_in_lower_case() -> None:
    assert ipa.ipa_of("Подобный", "ru") == ipa.ipa_of("подобный", "ru")


def test_the_word_is_matched_in_one_unicode_form() -> None:
    # й typed as и and a combining breve is the same word.
    decomposed = unicodedata.normalize("NFD", "подобный")
    assert decomposed != "подобный"
    assert ipa.ipa_of(decomposed, "ru") == ipa.ipa_of("подобный", "ru") is not None


@pytest.mark.parametrize("code", ["ru", "pl", "de", "es", "fr", "el", "nb", "th", "en"])
def test_every_table_is_words_and_ipa(code: str) -> None:
    words = ipa.table(code)
    assert len(words) > 5000
    assert all(w and " " not in w and v for w, v in words.items())


def test_a_language_with_no_table_has_none() -> None:
    assert ipa.table("tok") == {} and ipa.table("ja") == {}
    assert ipa.ipa_of("tomo", "tok") is None


def test_english_is_general_american() -> None:
    # Wiktionary lists a pronunciation per accent; the table keeps General American's (build_ipa.py).
    assert ipa.ipa_of("tomato", "en") == "/təˈmeɪ.toʊ/"
    assert ipa.ipa_of("can't", "en") == "/kænt/"
    # The word, not the letter's name or a weak form, and found from a sentence's capital.
    assert ipa.ipa_of("I", "en") == "/aɪ/"
    assert ipa.ipa_of("You", "en") == "/ju/"
    assert ipa.ipa_for("house", SpacedLexicon("en", [])) == ("/haʊ̯s/", ipa.SOURCE_WIKTIONARY)


def test_a_token_shows_its_ipa_and_where_it_is_from() -> None:
    lexicon = SpacedLexicon("ru", [])
    out = word_out("доме", lexicon, {}, {})
    assert out["ipa"] == ipa.ipa_of("доме", "ru") and out["ipa_source"] == "wiktionary"


def test_thai_is_looked_up_with_no_language_code_on_its_lexicon() -> None:
    out = word_out("ทอน", Lexicon([]), {}, {})
    assert out["ipa"] and out["ipa_source"] == "wiktionary"


def test_punctuation_and_phrases_show_none() -> None:
    lexicon = SpacedLexicon("es", [])
    assert ipa.ipa_for(".", lexicon) is None
    assert ipa.ipa_for("a raya", lexicon) is None


def test_japanese_is_written_from_the_reading_by_rule() -> None:
    lexicon = JapaneseLexicon.__new__(JapaneseLexicon)
    assert ipa.ipa_for("劇団", lexicon, "げきだん") == ("/ɡekidaɴ/", "rules")
    # A note listing several readings is read as the first (WaniKani's main one), not left with none.
    assert ipa.ipa_for("四日", lexicon, "よっか、よんにち") == ("/jokka/", "rules")
    # A word in kana is its own reading; a word with neither has none.
    assert ipa.ipa_for("ありがとう", lexicon) == ("/aɾiɡatoː/", "rules")


def test_a_deck_entry_gets_the_ipa_its_token_in_a_text_would() -> None:
    lexicon = SpacedLexicon("ru", [])
    assert ipa.ipa_of_entry("дом", "ru") == ipa.ipa_for("дом", lexicon)
    assert ipa.ipa_of_entry("дом", "ru") == (ipa.ipa_of("дом", "ru"), ipa.SOURCE_WIKTIONARY)


def test_a_deck_entry_with_no_ipa_to_show_gets_none() -> None:
    assert ipa.ipa_of_entry("дом и сад", "ru") is None  # a phrase
    assert ipa.ipa_of_entry("zzzzzz", "ru") is None  # not in the table
    assert ipa.ipa_of_entry("tomo", "tok") is None  # a language with no table


def test_a_deck_entry_falls_back_to_the_ipa_claude_wrote() -> None:
    assert ipa.ipa_of_entry("zzzzzz", "ru", ai={"zzzzzz": "/zz/"}) == ("/zz/", ipa.SOURCE_AI)


def test_a_japanese_entry_is_written_from_its_reading() -> None:
    found = ipa.ipa_of_entry("大人", "ja", "おとな")
    assert found is not None and found[1] == ipa.SOURCE_RULES
    # Sudachi reads it the same.
    assert ipa.ipa_of_entry("大人", "ja", "おとな") == ipa.ipa_of_entry("大人", "ja")


def test_a_thai_compound_is_put_together_from_its_words_entries() -> None:
    # The table has ส่วน and ใหญ่ but not ส่วนใหญ่.
    assert ipa.ipa_of("ส่วนใหญ่", "th") is None
    assert ipa.ipa_of_entry("ส่วนใหญ่", "th", "sùan-yài") == ("/sua̯n˨˩.jaj˨˩/", ipa.SOURCE_PARTS)
    # A phrase's words, spaced or not, and the repetition mark.
    assert ipa.thai_compound("คนส่วนใหญ่", "khon sùan-yài") == "/kʰon˧.sua̯n˨˩.jaj˨˩/"
    assert ipa.thai_compound("เฉยๆ", "chə̌əi-chə̌əi") == "/t͡ɕʰɤːj˩˩˦.t͡ɕʰɤːj˩˩˦/"


def test_a_thai_pattern_and_a_prefix_are_put_together_as_the_note_writes_them() -> None:
    assert ipa.ipa_of_entry("ไม่ว่า...ก็", "th", "mâi wâa gâaw") == (
        "/maj˥˩.waː˥˩ kɔʔ˥˩/",
        ipa.SOURCE_PARTS,
    )
    # A prefix is the word's own entry.
    assert ipa.ipa_of_entry("นัก-", "th", "nák-") == (ipa.ipa_of("นัก", "th"), ipa.SOURCE_WIKTIONARY)


def test_a_thai_compound_that_disagrees_with_its_romanization_gets_none() -> None:
    # ตามหา read as ตา + ม + หา: a syllable too many.
    assert ipa.thai_compound("ตามหา", "dtaam-hǎa") is None
    assert ipa.thai_compound("ส่วนใหญ่", "sùan-yai") is None  # a tone differs
    # With no romanization there is nothing to check it against.
    assert ipa.thai_compound("ส่วนใหญ่", "") is None
    assert ipa.ipa_of_entry("ส่วนใหญ่", "th") is None
    # A part with no entry of its own.
    assert ipa.thai_compound("ฟิตเนส", "fít-nét") is None


def test_a_thai_compound_in_a_text_is_checked_against_its_romanization() -> None:
    out = word_out("ส่วนใหญ่", Lexicon(["ส่วนใหญ่"]), {}, {"ส่วนใหญ่": "sùan-yài"})
    assert out["ipa"] == "/sua̯n˨˩.jaj˨˩/" and out["ipa_source"] == ipa.SOURCE_PARTS
    # Claude's IPA comes after the parts, and only where they don't agree.
    ai = {"ส่วนใหญ่": "/suan.jaj/"}
    assert ipa.ipa_for("ส่วนใหญ่", Lexicon([]), "sùan-yài", ai)[1] == ipa.SOURCE_PARTS  # type: ignore[index]
    assert ipa.ipa_for("ส่วนใหญ่", Lexicon([]), None, ai) == ("/suan.jaj/", ipa.SOURCE_AI)
