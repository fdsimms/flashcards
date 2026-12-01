"""A word's IPA for the reader's word popup (docs/read-and-listen/architecture.md, IPA).

The tables (data/ipa/<code>.tsv.gz, built by scripts/build_ipa.py) are Wiktionary's: a word's
pronunciation as its entry gives it, so a word is found by how it's written in the text, never
through its dictionary form. A form's pronunciation isn't its lemma's (hablé is not hablar), and
Russian stress moves between forms (дом, дома), so a form with no entry of its own shows nothing
here rather than a neighbor's IPA. Russian, Polish and Thai have entries for nearly every form;
the other languages mostly have the lemmas, so a form there is found only when it has its own
entry.

English's table is General American where an entry says which accent a pronunciation is, else
one with no accent named, else British (scripts/build_ipa.py, `pick_english`); a word Wiktionary
gives only in another accent has none here.

Where a word has more than one entry (a homograph) the table keeps the first that has IPA. Only
this looks a word up: the popup shows what it finds, and where it came from (`SOURCE_WIKTIONARY`,
or Japanese's `SOURCE_RULES`), so the app can say so. Nothing here grades or writes anything.

Thai's table has single words but few compounds or phrases (ส่วน and ใหญ่, not ส่วนใหญ่), so a Thai
word with no entry is put together from its words' entries (`thai_compound`, `SOURCE_PARTS`): a
compound is nearly always said as its parts are. Not always: a Pali or Sanskrit compound can insert a
syllable between them (ผล + ไม้ is phǒn-lá-máai), and the segmenter can read a lone consonant as a
word (ตา + ม + หา for ตามหา). So the result is kept only when it agrees with the word's romanization
syllable for syllable and tone for tone (`thai_romanization.agrees`), and a word with none is left
without.
"""

import gzip
import re
import unicodedata
from collections.abc import Mapping
from functools import cache
from pathlib import Path

from franki_speech.thai_romanization import agrees
from pythainlp.tokenize import word_tokenize
from pythainlp.util import Trie, dict_trie

from franki_reader.coverage import Checker, is_word
from franki_reader.japanese import JapaneseLexicon
from franki_reader.kana_ipa import first_reading, ipa_of_reading

_DATA = Path(__file__).parent / "data" / "ipa"

SOURCE_WIKTIONARY = "wiktionary"
# Japanese: written from the word's kana reading by rule (kana_ipa.py), approximate.
SOURCE_RULES = "rules"
# Thai: put together from its words' Wiktionary entries and checked against the romanization
# (`thai_compound`).
SOURCE_PARTS = "parts"
# Written by Claude where the table has none (ai_ipa.py): the app says so wherever it shows it.
SOURCE_AI = "ai"

# Shown in the app wherever IPA from Wiktionary is.
ATTRIBUTION = "Pronunciations from Wiktionary, under CC BY-SA 4.0."


@cache
def table(code: str) -> dict[str, str]:
    """A language's words and their IPA, or none for a language with no table (Japanese, Toki Pona)."""
    path = _DATA / f"{code}.tsv.gz"
    if not path.exists():
        return {}
    found: dict[str, str] = {}
    with gzip.open(path, "rt", encoding="utf-8") as f:
        for line in f:
            word, _, ipa = line.rstrip("\n").partition("\t")
            if word and ipa:
                found[word] = ipa
    return found


def ipa_of(word: str, code: str) -> str | None:
    """The IPA Wiktionary gives `word` in language `code`, as written or in lower case (a sentence's
    first word, a capitalized German noun in a line of capitals), else None."""
    words = table(code)
    if not words:
        return None
    word = unicodedata.normalize("NFC", word.strip())
    return words.get(word) or words.get(word.casefold())


def ipa_for(
    word: str,
    lexicon: Checker,
    reading: str | None = None,
    ai: Mapping[str, str] | None = None,
) -> tuple[str, str] | None:
    """The IPA for a token and its source, or None when there's none to show: punctuation, a phrase
    (a deck phrase is one token with spaces), a language with no table, or a word with no entry.

    Japanese is read from `reading` (the kana the popup shows: the deck's, the first where a note lists
    several, よっか、よんにち), else Sudachi's, or from
    the word itself when it's written in kana. For Thai, `reading` is the word's romanization, which a
    compound's IPA is checked against (`thai_compound`). `ai` is what Claude wrote for words the table
    has none for (by lower-case word), tried only after the table and, in Thai, the parts."""
    if not is_word(word) or " " in word.strip():
        return None
    if isinstance(lexicon, JapaneseLexicon):
        found = ipa_of_reading(first_reading(reading or "") or lexicon.reading_of(word) or word)
        return (found, SOURCE_RULES) if found else None
    code: str = getattr(lexicon, "code", "th")  # Thai's lexicon has none, as in frequency.rank_of
    return _from_table(word, code, ai, reading or "")


def _from_table(
    word: str, code: str, ai: Mapping[str, str] | None, romanization: str = ""
) -> tuple[str, str] | None:
    if found := ipa_of(word, code):
        return found, SOURCE_WIKTIONARY
    if code == "th" and (composed := thai_compound(word, romanization)):
        return composed, SOURCE_PARTS
    written = (ai or {}).get(word.strip().casefold())
    return (written, SOURCE_AI) if written else None


def ipa_of_entry(
    entry: str, code: str, reading: str = "", ai: Mapping[str, str] | None = None
) -> tuple[str, str] | None:
    """The IPA and its source for a deck note's Entry, which has no text around it to be a token of:
    what `ipa_for` gives the same word in a text, so a card and the reader never disagree. `reading`
    is the note's KanaReading for Japanese (else Sudachi's) and its Transliteration for Thai. Thai's
    phrases are put together too (ไม่ว่า...ก็, a prefix written นัก-), since its words have no spaces
    to tell a phrase by. The MCP's fill_pronunciation asks for this."""
    if code == "th":
        bare = entry.strip(" -")  # a prefix (นัก-) is said as the word
        if found := ipa_of(bare, code):
            return found, SOURCE_WIKTIONARY
        if composed := thai_compound(bare, reading):
            return composed, SOURCE_PARTS
    if not is_word(entry) or " " in entry.strip():
        return None
    if code == "ja":
        return ipa_for(entry, JapaneseLexicon(()), reading or None, ai)
    return _from_table(entry, code, ai, reading)


# Thai's repetition mark: the word before it said again (เฉยๆ is chə̌əi-chə̌əi).
_REPEAT = "ๆ"
# What splits a Thai entry into words said apart: a space, or the gap of a pattern (ไม่ว่า...ก็).
_GAP = re.compile(r"\s+|\.{2,}|…")


@cache
def _thai_words() -> Trie:
    """The segmenter's dictionary for putting a compound together: the words Thai's table has IPA
    for, so every part it finds has an entry to read."""
    return dict_trie(table("th").keys())


def thai_compound(entry: str, romanization: str) -> str | None:
    """A Thai compound or phrase's IPA put together from its words' Wiktionary entries, syllables
    joined by dots as Wiktionary writes them and the words of a pattern by a space, or None: when a
    part has no entry, when a part is a lone letter (a consonant read as its name), or when the result
    doesn't agree with `romanization` syllable for syllable and tone for tone (and so with no
    romanization at all). A prefix's hyphen (นัก-) is left off."""
    words = table("th")
    if not words or not romanization.strip():
        return None
    said: list[str] = []
    for chunk in _GAP.split(unicodedata.normalize("NFC", entry).strip(" -")):
        if not chunk:
            continue
        parts: list[str] = []
        for token in word_tokenize(chunk, custom_dict=_thai_words(), engine="newmm"):
            if token == _REPEAT and parts:
                parts.append(parts[-1])
                continue
            found = words.get(token, "").strip("/") if len(token) > 1 else ""
            if not found:
                return None
            parts.append(found)
        said.append(".".join(parts))
    if not said:
        return None
    composed = "/" + " ".join(said) + "/"
    return composed if agrees(romanization, composed) else None
