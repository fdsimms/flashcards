"""The common-word lists hold words of their language: wordfreq counts the web, so its lists also hold
English, single letters and Roman numerals, which `stray` (scripts/build_common.py) leaves out."""

import pytest

from franki_reader.languages import LANGUAGES
from franki_reader.level import shares
from franki_reader.spaced import common_lemmas

BUILT_BY_WORDFREQ = ["es", "de", "fr", "pl", "nb", "ru", "el"]

# The words of each language that look like the strays: they have to stay.
REAL = {
    "es": ["y", "a", "o", "no", "email"],
    "de": ["in", "an", "so", "am", "was", "computer"],
    "fr": ["à", "y", "on", "or", "but", "email"],
    "pl": ["w", "z", "i", "o", "a", "u", "on", "to", "my", "do", "most", "video"],
    "nb": ["i", "å", "for", "to", "over", "like", "time", "team"],
    "ru": ["в", "и", "с", "я", "к", "у"],
    "el": ["ο", "ή"],
}


@pytest.mark.parametrize("code", BUILT_BY_WORDFREQ)
def test_english_and_web_leftovers_are_out(code: str) -> None:
    listed = set(common_lemmas(code))
    left = {"the", "of", "you", "with", "http", "https", "www", "ii", "iii"} & listed
    assert not left


@pytest.mark.parametrize("code", ["ru", "el"])
def test_a_language_with_its_own_alphabet_has_no_latin_words(code: str) -> None:
    assert [w for w in common_lemmas(code) if any("a" <= ch <= "z" for ch in w)] == []


@pytest.mark.parametrize("code", BUILT_BY_WORDFREQ)
def test_the_only_single_letters_are_words(code: str) -> None:
    letters = [w for w in common_lemmas(code) if len(w) == 1]
    assert len(letters) <= 11
    assert "b" not in letters and "x" not in letters


@pytest.mark.parametrize("code", BUILT_BY_WORDFREQ)
def test_the_language_keeps_its_own_short_words(code: str) -> None:
    assert [w for w in REAL[code] if w not in common_lemmas(code)] == []


@pytest.mark.parametrize("code", sorted(LANGUAGES))
def test_every_list_has_its_shares_line_for_line(code: str) -> None:
    per_million = shares(code)
    if per_million is not None:
        assert len(per_million) == len(common_lemmas(code))
