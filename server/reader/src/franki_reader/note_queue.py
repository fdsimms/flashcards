"""The note queue: words the owner typed in the app (Quick add) for Claude to fill in the rest of, in the
background, so a note is a word to type and a minute to check instead of a form.

Claude writes each word's Meaning (unless the owner gave one), a Context sentence with the word in bold,
its English translation, the romanization of the sentence and word where the language needs one (a
Japanese word's reading in kana instead, its KanaReading), the Register, PartOfSpeech, a Notes line
(usage, compounds, a contrast with a near word), plus what each language's finished notes carry
(`EXTRAS`: genders, German plurals and verb classes, Russian aspect partners, the forms and the pattern
line of an inflecting word's KeyForms, Thai classifiers, Japanese kanji), and the Language every note carries. A word whose meaning can be seen gets its picture: one of Franki's drawings by name, or one drawn for it (`card_pictures`). Which cards the note makes beside its word-to-meaning one is judged per word (the owner's rule, 21 November 2026: production and listening practice only for a word they'd actually say or hear): GenerateReverse for a word they'd say, GenerateAudioCard for one they'd hear. The Audio field isn't written here: the app records it when the owner
saves the note, as it does for any note (src/core/recording.ts). Nothing here creates an Anki note or
grades a card. A word that has been filled in waits in `ready` until the owner opens it in the note
editor in the app, where saving is the approval.

The owner can type a word the way it sounds (in Latin letters for Russian or Thai, or misspelled), or
in an inflected form (ταξιδέψουμε): Claude gives the word it most likely stands for, in its dictionary
form (`languages.citation_form`), as its `spelling`, which the fields are written for, and the other
words it could be as `alternatives`, so the app can ask which one was meant (`Spelled`).

A word handed off from WaniKani at Guru (src/wanikani/production.ts) comes with the fields WaniKani
already gives (its meaning, reading, example sentences and recording), which win over Claude's
(`wanikani_fields`), and is also asked whether it's worth a card at all (`keep_of`): "word", "kanji"
(rarely met, but one of the clearest words for a kanji, so it gets its front card alone) or "no", which
the app shows apart for the owner to confirm or overrule. The owner didn't choose these words, which is
why only they are asked.

Generate, then verify: a word is kept only if it was asked for and its fields pass the checks below.
Anything else is marked failed with the reason, never repaired. Words go to Claude a batch at a time,
never one call per word.
"""

import json
import logging
import re
import sqlite3
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Protocol, cast

import anthropic
from anthropic.types.beta import BetaMessageParam, BetaOutputConfigParam
from franki_speech.icons import drawing_names, drawing_of, is_drawing
from franki_speech.notes import names_other_sense
from franki_speech.shared_pictures import thing_of
from franki_speech.thai_romanization import (
    THAI_SCHEME,
    from_ipa_vowels,
    is_toneless,
    letters_wrong,
    wrong_syllables,
)

from franki_reader import card_pictures, store
from franki_reader.claude_errors import CUT_OFF, CutOff, NoAnswer, answer_text, didnt_answer
from franki_reader.gateway import AnkiUnavailable, ReadPictures
from franki_reader.generator import Usage, usage_of
from franki_reader.kana_ipa import first_reading, ipa_of_reading
from franki_reader.languages import LANGUAGES, Code, Gender, citation_form
from franki_reader.speaker import says_note

log = logging.getLogger(__name__)

MAX_QUEUED = 50  # words one Quick add can queue, and the most suggested from each source (word_suggestions.py)
BATCH = 10  # words in one call to Claude
MAX_ATTEMPTS = 3  # tries a word gets before it stays failed until the owner asks again
RETRY_AFTER = timedelta(minutes=10)  # between one try of a word and the next
MODEL = "claude-sonnet-5-6"
MAX_TOKENS = 16000  # its thinking counts toward this
# Other words a romanized or misspelled entry could be, at most.
MAX_ALTERNATIVES = 3
MAX_MEANING = 80  # characters
MAX_SENTENCE = 200
MAX_REGISTER = 24

MAX_NOTES = 160
PARTS_OF_SPEECH = frozenset(
    {
        "noun",
        "verb",
        "adjective",
        "adverb",
        "pronoun",
        "preposition",
        "conjunction",
        "particle",
        "classifier",
        "numeral",
        "interjection",
        "phrase",
    }
)

# The kinds of word a sentence frame's slot takes (src/tools/frames.ts FRAME_CATEGORIES), and "none" for
# a word no frame takes. The app writes the one given as a `cat::` tag; tests/tools/frameCategories.test.ts
# keeps this list, the app's and the MCP's the same.
CATEGORIES = (
    "place",
    "thing",
    "food",
    "activity",
    "action",
    "person",
    "quality",
    "time",
    "task",
    "feeling",
    "none",
)


# How a noun behaves in English (src/tools/englishNouns.ts ENGLISH_NOUNS), which the app writes as an
# `en::` tag: a sentence frame leaves out a noun without one. The same test keeps the lists the same.
ENGLISH_NOUNS = ("count", "mass", "plural", "group", "name")

# What an adjective can be: the two kinds a frame takes an adjective for, or none.
ADJECTIVE_CATEGORIES = ("quality", "feeling", "none")

_NO = "an empty string"


@dataclass(frozen=True)
class Extra:
    """A field a language's finished notes carry beyond the common ones. `key` is the name in Claude's
    answer, `ask` what the prompt says to write, `allowed` the only values kept (None: any one line)
    and `pos` the part of speech it applies to, or several ("noun/verb"; None: every word). With a
    `label` it is one line of the field, written "label: value": KeyForms is a line for each form under
    the name of what it is, as the card's Grammar box reads it (src/core/wordGrammar.ts) and the MCP
    holds notes to (server/mcp/franki_mcp/omnilanguage.py, FORM_LABELS). Kept only when it passes; a
    word is never failed for one."""

    key: str
    field: str
    ask: str
    pos: str | None = None
    allowed: frozenset[str] | None = None
    limit: int = MAX_MEANING
    label: str | None = None


MAX_PATTERN = 120


def _pattern(pos: str, example: str) -> Extra:
    """KeyForms' first line: what kind of word it is and what to watch for, in a sentence or two."""
    return Extra(
        "pattern",
        "KeyForms",
        f"for a {' or '.join(pos.split('/'))}, what kind of word it is and what changes when it is "
        f"inflected, in one or two short English sentences ({example}); else " + _NO,
        pos,
        limit=MAX_PATTERN,
        label="pattern",
    )


def _form(key: str, label: str, ask: str, pos: str) -> Extra:
    """One labeled form in KeyForms."""
    return Extra(key, "KeyForms", ask + "; else " + _NO, pos, label=label)


_LATIN_GENDER = frozenset({"m", "f", "n"})
# What each language's owner-written notes fill in, read off the deck (16 November 2026). English has nothing
# beyond the common fields, and Spanish Forms are filled in by fill_forms, not here. A noun's Gender (Spanish,
# Norwegian, German, French, Greek) is what the card draws its article from (el / la, en / ei / et, der / die / das, le / la, ο / η / το),
# so the Entry is the bare noun (the app drops the article it gives when a queued word is turned into a note).
EXTRAS: dict[Code, tuple[Extra, ...]] = {
    "th": (
        Extra(
            "classifier",
            "Classifier",
            "for a noun, its everyday classifier word in Thai script (e.g. ผืน for ผ้า); else " + _NO,
            "noun",
            limit=MAX_REGISTER,
        ),
    ),
    "de": (
        Extra(
            "gender", "Gender", 'for a noun, "m", "f" or "n"; else ' + _NO, "noun", _LATIN_GENDER, 1
        ),
        Extra(
            "plural",
            "Plural",
            "for a noun, the plural without its article (Einstellungen); else " + _NO,
            "noun",
        ),
        Extra(
            "genitive",
            "Genitive",
            "for a noun, the genitive singular with its article (der Einstellung, des Tisches); else "
            + _NO,
            "noun",
        ),
        Extra(
            "verb_class",
            "VerbClass",
            '"strong", "weak" or "mixed" for a verb; else ' + _NO,
            "verb",
            frozenset({"strong", "weak", "mixed"}),
        ),
        Extra(
            "auxiliary",
            "Auxiliary",
            '"haben" or "sein" for a verb; else ' + _NO,
            "verb",
            frozenset({"haben", "sein"}),
        ),
        _pattern("verb", "Strong verb. The prefix ab splits off."),
        _form(
            "form_past",
            "past",
            "for a verb, the first person singular preterite, with a separable prefix after it (warf ab)",
            "verb",
        ),
        _form(
            "form_perfect",
            "perfect",
            "for a verb, the third person singular perfect (hat abgeworfen, ist losgefahren)",
            "verb",
        ),
    ),
    "es": (
        Extra(
            "gender",
            "Gender",
            'for a noun, "m" or "f"; else ' + _NO,
            "noun",
            frozenset({"m", "f"}),
            1,
        ),
    ),
    "nb": (
        Extra(
            "gender", "Gender", 'for a noun, "m", "f" or "n"; else ' + _NO, "noun", _LATIN_GENDER, 1
        ),
    ),
    "fr": (
        Extra(
            "gender",
            "Gender",
            'for a noun, "m" or "f"; else ' + _NO,
            "noun",
            frozenset({"m", "f"}),
            1,
        ),
    ),
    "ru": (
        Extra(
            "gender", "Gender", 'for a noun, "m", "f" or "n"; else ' + _NO, "noun", _LATIN_GENDER, 1
        ),
        Extra(
            "aspect_partner",
            "AspectPartner",
            "for a verb, its partner of the other aspect, as one word (добиться for добиваться); else "
            + _NO,
            "verb",
        ),
        _pattern("noun/verb", "Masculine. The stress moves to the ending."),
        _form("form_genitive", "genitive", "for a noun, its genitive singular (стола)", "noun"),
        _form("form_plural", "plural", "for a noun, its nominative plural (столы)", "noun"),
        _form(
            "form_i",
            "I",
            "for a verb, the first person singular of the present (imperfective) or future "
            "(perfective) (добиваюсь)",
            "verb",
        ),
        _form(
            "form_you",
            "you",
            "for a verb, the second person singular of the same tense (добиваешься)",
            "verb",
        ),
    ),
    "pl": (
        Extra(
            "gender",
            "Gender",
            'for a noun, "m", "f" or "n"; "pl" for a noun that has only a plural (spodnie), "mpl" '
            "for a plural of men (ludzie); else " + _NO,
            "noun",
            _LATIN_GENDER | {"pl", "mpl"},
            3,
        ),
        Extra(
            "aspect_partner",
            "AspectPartner",
            "for a verb, its partner of the other aspect, as one word (wyjść for wychodzić); else "
            + _NO,
            "verb",
        ),
        _pattern("noun/verb", "Masculine inanimate. Genitive in -u. The e drops out."),
        _form("form_genitive", "genitive", "for a noun, its genitive singular (mężczyzny)", "noun"),
        _form("form_plural", "plural", "for a noun, its nominative plural (mężczyźni)", "noun"),
        _form(
            "form_i",
            "I",
            "for a verb, the first person singular of the present, or of the future for a perfective "
            "verb (mam)",
            "verb",
        ),
        _form(
            "form_you",
            "you",
            "for a verb, the second person singular of the same tense (masz)",
            "verb",
        ),
    ),
    "el": (
        Extra(
            "gender", "Gender", 'for a noun, "m", "f" or "n"; else ' + _NO, "noun", _LATIN_GENDER, 1
        ),
        Extra(
            "verb_class",
            "VerbClass",
            '"active" for a verb in -ω or -ώ, "deponent" for one in -ομαι or -μαι; else ' + _NO,
            "verb",
            frozenset({"active", "deponent"}),
        ),
        _pattern("verb", "Verb in -ώ, like αγαπώ. The aorist takes -ησα."),
        _form(
            "form_past", "past", "for a verb, the first person singular aorist (αντιπάθησα)", "verb"
        ),
    ),
    "ja": (
        Extra(
            "hanzi",
            "Hanzi",
            "for a word with kanji, each kanji with its readings in katakana in parentheses and its meaning, "
            "separated by semicolons (服(フク)clothing; 装(ソウ)adorn/dress); else " + _NO,
            limit=MAX_SENTENCE,
        ),
    ),
}

# Languages whose Context sentence and word get a romanization (the Omnilanguage fields
# ContextRomanized and Transliteration): the ones not written in Latin letters.
ROMANIZED: frozenset[Code] = frozenset({"th", "ru", "el"})
# Kana, and the long-vowel mark: what a Japanese reading is written in.
_KANA = re.compile(r"^[\u3041-\u309f\u30a0-\u30ffー・ ]+$")

_SYSTEM = """\
You fill in flashcard notes for an English-speaking learner of {language}. For each word or phrase you \
are given, you write the fields below. Be accurate: a wrong gloss or an unnatural sentence is worse \
than a plain one.{thai}"""

# The learner reads the Context sentence as theirs, so a Thai one is written as they would say it (the
# same rule as a lesson's phrases, lesson_writer.thai_problems).
THAI_MAN = (
    ' The learner is a man: if the sentence says "I", write ผม, and end a polite sentence with ครับ, '
    "never ฉัน, ดิฉัน, ค่ะ or คะ."
)
THAI_WOMAN = (
    ' The learner is a woman: if the sentence says "I", write ดิฉัน or ฉัน, and end a statement with '
    "ค่ะ and a question with คะ, never ผม or ครับ."
)

# The deck's scheme, worded for this request's keys instead of the note's field names.
_THAI_SCHEME = THAI_SCHEME.replace("ContextRomanized", "romanization").replace(
    "Transliteration", "transliteration"
)

_REQUEST = """\
For each entry below, give:
- entry: the entry exactly as listed
- spelling: the word as it's written in {language}, in its own alphabet or script. The learner may type \
a word the way it sounds: in Latin letters, romanized loosely, or misspelled. Then give the word it most \
likely stands for (the one that matches the learner's meaning, when there is one). Write it in \
{citation}. An entry that is a form of a word is given as that word, and a phrase stays a phrase. \
Otherwise the entry exactly as listed
- alternatives: when the entry is romanized or misspelled and could stand for more than one word, the \
other words it could be, most likely first, at most three, each with its spelling and its most common \
meaning in English. An empty list otherwise, and always when the entry came with a meaning from the \
learner
- meaning: the spelling's most common meaning in English, in as few words as will do (a verb as "to \
go"). If the entry came with a meaning from the learner, repeat it unchanged, unless the entry is a \
form of the spelling and that meaning is worded for the form (shouts for a form meaning "he shouts"): \
then give the same sense worded for the spelling (to shout)
- context: one natural {language} sentence of 5 to 12 words using the spelling, with the word as it is \
spelled in the sentence in <b></b> tags (both parts of a split verb), and no other markup. When the \
entry names a technique or style of language (anaphora, a pun, tmesis, prolix), the sentence uses that \
technique itself instead of defining it or saying where it's found: "We want <b>anaphora</b>, we want \
rhythm, we want applause."
- translation: the sentence in natural English
- romanization: {romanization}
- transliteration: {transliteration}
- register: one lowercase word: "neutral" for plain everyday language, else "formal", "informal", \
"slang", "vulgar", "literary", "dated" or "technical"
- part_of_speech: one of noun, verb, adjective, adverb, pronoun, preposition, conjunction, particle, \
classifier, numeral, interjection, phrase
- category: only for a noun, a verb or an adjective, which sentence the entry can go in, as one word: \
"place" (somewhere to go or be from: a shop, a station, a beach, a city, a country), "thing" (an object to ask for, find or buy, \
or a part of the body), \
"food" (food or drink), "activity" (a hobby or a way to have fun: swimming, music, a party), \
"action" (an everyday verb, one a person can be doing or be asked to do: wait, open, read, write, \
speak, listen, play), "person" (someone you can miss, visit or worry about: a mother, a friend, a \
doctor), "quality" (an adjective that can describe a thing: hot, \
expensive, red), "time" (a unit of time: a year, a week, an hour, a time as in "last time"; a day: Monday, \
tomorrow, tonight; a part of the day or the year: morning, summer), \
"task" (a verb for something you do and finish: eat, pay, order, arrive, check in), "feeling" (an \
adjective for how a person feels: tired, happy, hungry, nervous). "none" when no \
sentence of that kind takes it (an abstract noun, a rare verb, \
a person's name) and for every other part of speech
- english_noun: only for a noun, how the first sense of your English meaning behaves in an English \
sentence: "count" (a doctor, two mangoes), "mass" (some rice, never "a rice"), "plural" (only ever \
plural: socks, pants, siblings), "group" (one of them is several people: a family, a team) or "name" \
(takes no article: Bangkok, Monday, yesterday). An empty string for every other part of speech
- notes: one short line of what helps remember or use the entry: how it differs from a near word, a \
common compound or collocation with its meaning, a usage restriction. Never another meaning of the entry \
(no "also means", "also: to ..." or "literally: ..."): leave other meanings out. An empty string \
when there is nothing worth saying; never filler
- say: "yes" if the learner would plausibly say or write this themselves, in everyday conversation, \
travel or their own messages; "no" if it is a word to recognize only: literary, technical, dated or \
rare, or met on signs, menus, forms and in the news
- picture: a picture of what the entry means in general, whatever your sentence is about. The name of one \
of the drawings listed at the end when it shows exactly that: a thing (horse), an action (to-run) or a \
quality (tall). It has to be the thing itself. A related thing, a place where it happens, a tool for it or \
a symbol of it is wrong (a stadium is not a running track, a ruler is not a mile, trees are not a park), \
and so is a name that is the same English word for something else. "draw" when no name is exactly it, and \
someone who has never seen the word could name what it means at a glance from one small drawing. An empty \
string for an idea, and for anything one small drawing can't show
- hear: "yes" if they would plausibly hear it said to them or around them in everyday speech; "no" if \
it is met almost only in writing
{extras}{aspect}{keep}
Leave any field not described for {language} as an empty string. Plain text apart from the <b> tags: \
no `|`, no asterisks, no em dashes. The drawings: {drawings}
Entries:
{entries}"""

# Asked only when a batch has words from WaniKani, which the learner didn't choose: whether each is worth
# a card (the owner's rule, 1 December 2026: a rare word can still earn its place as an aid for its kanji).
_KEEP_ASK = """\
- keep: only for an entry marked "from WaniKani", whether it is worth a flashcard: "word" if the learner \
would plausibly meet it in conversation, reading, shows or games; "kanji" if it is rarely met but is one \
of the clearest or most common words for one of its kanji, so it helps remember that kanji's meaning or \
reading; "no" if neither: a transparent combination of words they already know from its parts (一億円, \
三月), or a word so rare it helps with no kanji either. An empty string for an entry not from WaniKani
- keep_reason: for an entry from WaniKani, one short plain sentence saying why; an empty string otherwise
"""
KEEPS = ("word", "kanji", "no")

# The languages whose verbs come in aspect pairs (aspect.py has the same list for Add to deck's lookup).
ASPECT_LANGUAGES: tuple[Code, ...] = ("ru", "pl")
ASPECTS = ("perfective", "imperfective")
# Not a field: the note is tagged with it (the deck tags each verb), so it is kept apart from `EXTRAS`.
_ASPECT_ASK = '- aspect: for a verb, "perfective" or "imperfective"; an empty string for anything that is not a verb\n'

# Every language's extra keys, in one schema: a key that doesn't apply to a language is left out of its
# prompt, and an answer that holds it anyway is ignored.
_EXTRA_KEYS = tuple(dict.fromkeys(x.key for extras in EXTRAS.values() for x in extras))

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "notes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "entry": {"type": "string"},
                    "spelling": {"type": "string"},
                    "alternatives": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "spelling": {"type": "string"},
                                "meaning": {"type": "string"},
                            },
                            "required": ["spelling", "meaning"],
                            "additionalProperties": False,
                        },
                    },
                    "meaning": {"type": "string"},
                    "context": {"type": "string"},
                    "translation": {"type": "string"},
                    "romanization": {"type": "string"},
                    "transliteration": {"type": "string"},
                    "register": {"type": "string"},
                    "part_of_speech": {"type": "string"},
                    "notes": {"type": "string"},
                    "picture": {"type": "string"},
                    "category": {"type": "string", "enum": list(CATEGORIES)},
                    "english_noun": {"type": "string", "enum": [*ENGLISH_NOUNS, ""]},
                    "say": {"type": "string", "enum": ["yes", "no"]},
                    "hear": {"type": "string", "enum": ["yes", "no"]},
                    "aspect": {"type": "string", "enum": [*ASPECTS, ""]},
                    "keep": {"type": "string", "enum": [*KEEPS, ""]},
                    "keep_reason": {"type": "string"},
                    **{key: {"type": "string"} for key in _EXTRA_KEYS},
                },
                "required": [
                    "entry",
                    "spelling",
                    "alternatives",
                    "meaning",
                    "context",
                    "translation",
                    "romanization",
                    "transliteration",
                    "register",
                    "part_of_speech",
                    "notes",
                    "picture",
                    "category",
                    "english_noun",
                    "say",
                    "hear",
                    "aspect",
                    "keep",
                    "keep_reason",
                    *_EXTRA_KEYS,
                ],
                "additionalProperties": False,
            },
        }
    },
    "required": ["notes"],
    "additionalProperties": False,
}


class FillFailed(Exception):
    """Claude couldn't write the fields; logged, and tried again later. `usage` is what the failed
    call was billed for, when Claude answered at all."""

    def __init__(self, message: str, usage: Usage | None = None) -> None:
        super().__init__(message)
        self.usage = usage or Usage()


class WriteNotes(Protocol):
    """Writes the fields for (entry, the owner's meaning or "") pairs in a language, and what that cost.
    `learner` is whose words the sentences are written as (speaker.py), None when not known; `wanikani` is the
    entries handed off from WaniKani, which are also asked whether they're worth a card."""

    def __call__(
        self,
        language: Code,
        asked: list[tuple[str, str]],
        learner: Gender | None,
        wanikani: frozenset[str] = frozenset(),
    ) -> Awaitable[tuple[list[Any], Usage]]: ...


def request_message(
    language: Code, asked: list[tuple[str, str]], wanikani: frozenset[str] = frozenset()
) -> str:
    name = LANGUAGES[language].name
    romanized = language in ROMANIZED
    if language == "th":
        # The deck's own scheme, tones included, which a note is checked against (thai_romanization).
        transliteration = (
            "the spelling alone in Latin letters, in the same scheme, with its tone marks"
        )
    elif romanized:
        transliteration = "the spelling alone in Latin letters, the same system"
    elif language == "ja":
        # The owner's Japanese notes keep a reading in kana, not a romanization.
        transliteration = (
            "the spelling's reading in hiragana (a word written in katakana as it's written), with "
            "no kanji, Latin letters or spaces"
        )
    else:
        transliteration = "an empty string"
    return _REQUEST.format(
        language=name,
        citation=citation_form(language),
        romanization=(
            "the sentence in the scheme below, with its tone marks on every syllable that has one\n"
            f"{_THAI_SCHEME}"
            if language == "th"
            else f"the sentence in Latin letters, the way a {name} textbook romanizes it"
            if romanized
            else "an empty string"
        ),
        extras="".join(f"- {x.key}: {x.ask}\n" for x in EXTRAS.get(language, ())),
        aspect=_ASPECT_ASK if language in ASPECT_LANGUAGES else "",
        keep=_KEEP_ASK if any(entry in wanikani for entry, _ in asked) else "",
        transliteration=transliteration,
        drawings=", ".join(drawing_names()),
        entries="\n".join(
            f"{i}. {entry}"
            + (f" (the learner's meaning: {meaning})" if meaning else "")
            + (" (from WaniKani)" if entry in wanikani else "")
            for i, (entry, meaning) in enumerate(asked, 1)
        ),
    )


def _plain(value: object, limit: int, *, markup: bool = False) -> str | None:
    """One line of text with nothing in it a field can't hold, or None. `markup` allows <b> and </b>."""
    if not isinstance(value, str):
        return None
    value = " ".join(value.split())
    if len(value) > limit or any(c in value for c in "—|*~"):
        return None
    text = value.replace("<b>", "").replace("</b>", "") if markup else value
    return None if "<" in text or ">" in text else value


def _bolded(context: str, words: list[str], language: Code) -> str:
    """`context` with its first whole occurrence of one of `words` in bold, when Claude wrote the
    sentence with no tags at all; unchanged when none of them appears (an inflected form is for Claude
    to bold, not for code to guess). A language written with spaces matches whole words only, so "kot"
    isn't found inside "kotek"; Thai and Japanese have no spaces to match against."""
    for word in dict.fromkeys(w for w in words if w):
        pattern = (
            rf"(?<!\w){re.escape(word)}(?!\w)" if LANGUAGES[language].spaced else re.escape(word)
        )
        if found := re.search(pattern, context):
            return f"{context[: found.start()]}<b>{found.group()}</b>{context[found.end() :]}"
    return context


def meaning_for(raw: dict[str, Any], entry: str, own: str) -> str | None:
    """The note's Meaning: the owner's own when they gave one, else Claude's. A word queued in an
    inflected form is the exception: its note is written for the dictionary form (`spelling`), and
    the meaning that came with it is the form's (Add to deck in a text sends the gloss there,
    "shouts" for φωνάζει), so Claude's wording for the dictionary form wins when it gave one. A word
    typed in Latin letters for one that has none (byt for быть) was typed by the owner with the
    meaning they meant, so theirs stays."""
    written = _plain(raw.get("meaning"), MAX_MEANING)
    spelling = _plain(raw.get("spelling"), MAX_MEANING) or entry
    if spelling != entry and spelling.isascii() == entry.isascii():
        return written or own or None
    return own or written


def check(
    raw: object, asked: dict[str, str], language: Code, wanikani: frozenset[str] = frozenset()
) -> tuple[str, dict[str, str]] | None:
    """One word Claude filled, as (entry, fields by Anki field name), or None unless it was asked for
    and its fields are usable. The owner's own meaning is kept (`meaning_for`); a field that doesn't apply (a
    romanization in Latin-letter languages) is left out rather than written empty. A word from
    WaniKani (`wanikani`) also needs its verdict (`keep_of`)."""
    return checked(raw, asked, language, wanikani)[0]


def checked(
    raw: object, asked: dict[str, str], language: Code, wanikani: frozenset[str] = frozenset()
) -> tuple[tuple[str, dict[str, str]] | None, str]:
    """`check`'s answer and, when it is None, which check failed in words the owner can read."""
    if not isinstance(raw, dict):
        return None, "it wasn't a note"
    entry = raw.get("entry")
    if not isinstance(entry, str) or entry not in asked:
        return None, "it named a different word"
    if entry in wanikani and not keep_of(raw)[0]:
        return None, "it didn't say whether the word is worth a card"
    meaning = meaning_for(raw, entry, asked[entry])
    if not meaning:
        return None, "the meaning was missing or too long"
    context = _plain(raw.get("context"), MAX_SENTENCE, markup=True)
    if not context:
        return None, "the example sentence was missing, too long or had stray markup"
    translation = _plain(raw.get("translation"), MAX_SENTENCE)
    if not translation:
        return None, "the translation was missing, too long or had markup in it"
    # The entry is shown in bold, balanced, once or more (a split verb has two).
    if "<b>" not in context and "</b>" not in context:
        context = _bolded(
            context, [_plain(raw.get("spelling"), MAX_MEANING) or "", entry], language
        )
    opens, closes = context.count("<b>"), context.count("</b>")
    if opens == 0 or opens != closes:
        return None, "the word wasn't in bold in the example sentence"
    fields = {"Meaning": meaning, "Context": context}
    # An English note's sentence has nothing to be translated into (the deck's house style).
    if language != "en":
        fields["ContextTranslation"] = translation
    if language in ROMANIZED:
        # Claude often bolds the word in the romanization as it did in the sentence: the tags aren't
        # part of it, so they're taken off rather than failing the word for them.
        romanization = _plain(_unbolded(raw.get("romanization")), MAX_SENTENCE)
        transliteration = _plain(_unbolded(raw.get("transliteration")), MAX_MEANING)
        if not romanization or not transliteration:
            return None, "the romanization was missing or had stray characters"
        if language == "th":
            romanization = from_ipa_vowels(romanization)
            transliteration = from_ipa_vowels(transliteration)
            # The deck's scheme and tone marks: a draft without them is refused, not saved for the
            # owner to find later (the MCP's lint holds saved notes to the same rules).
            if letters_wrong(romanization) or letters_wrong(transliteration):
                bad = wrong_syllables(romanization) + wrong_syllables(transliteration)
                shown = ", ".join(f'"{b}"' for b in list(dict.fromkeys(bad))[:3])
                return None, f"the romanization wasn't in the deck's scheme ({shown})"
            if is_toneless(romanization):
                return None, "the romanization had no tone marks"
        fields["ContextRomanized"] = romanization
        fields["Transliteration"] = transliteration
    elif language == "ja":
        reading = _plain(raw.get("transliteration"), MAX_MEANING)
        if not reading or not _KANA.match(reading):
            return None, "the reading wasn't in kana"
        fields[LANGUAGES[language].translit_field] = reading
    # The owner's notes spell a plain word's register "neutral", not an empty field.
    fields["Register"] = (_plain(raw.get("register"), MAX_REGISTER) or "neutral").casefold()
    fields["Language"] = LANGUAGES[language].name.casefold()
    # Production and listening cards only for a word the learner would say or hear. With no answer,
    # the reverse card is made as before, and no audio card.
    if raw.get("say") != "no":
        fields["GenerateReverse"] = "y"
    if raw.get("hear") == "yes":
        fields["GenerateAudioCard"] = "y"
    # A picture: one of Franki's drawings by its name, else the one drawn for it (`claude_notes`).
    if picture := picture_of(raw):
        fields["Icon"] = picture
    # What follows is a nice-to-have: one that doesn't pass is left out, never repaired or a reason to
    # fail the word.
    part = _plain(raw.get("part_of_speech"), MAX_REGISTER)
    if part and part.casefold() in PARTS_OF_SPEECH:
        fields["PartOfSpeech"] = part.casefold()
    # A second meaning is left out with the line it's in (franki_speech.notes).
    if (note := _plain(raw.get("notes"), MAX_NOTES)) and not names_other_sense(note, entry):
        fields["Notes"] = note
    lines: dict[str, list[str]] = {}
    for extra in EXTRAS.get(language, ()):
        if extra.pos is not None and fields.get("PartOfSpeech") not in extra.pos.split("/"):
            continue
        value = _plain(raw.get(extra.key), extra.limit)
        if not value or (extra.allowed is not None and value.casefold() not in extra.allowed):
            continue
        if extra.label:
            lines.setdefault(extra.field, []).append(f"{extra.label}: {value}")
        else:
            fields[extra.field] = value.casefold() if extra.allowed else value
    for name, labeled in lines.items():
        fields[name] = "<br>".join(labeled)
    return (entry, fields), ""


def picture_of(raw: dict[str, Any]) -> str | None:
    """A word's picture in one answer, as its note keeps it: Franki's drawing of the name given, else the one
    Claude drew for it, or None."""
    name, drawn = raw.get("picture"), raw.get("drawing")
    if isinstance(name, str) and (ours := drawing_of(name)):
        return ours
    return drawn.strip() if isinstance(drawn, str) and is_drawing(drawn.strip()) else None


def wants_drawing(raw: object) -> bool:
    """Whether a word in an answer is one to draw: it said so, or named a drawing there isn't, which says as
    much. Not a WaniKani word that isn't worth a card."""
    if not isinstance(raw, dict) or not isinstance(name := raw.get("picture"), str):
        return False
    return bool(name.strip()) and drawing_of(name) is None and keep_of(raw)[0] != "no"


def word_to_draw(raw: dict[str, Any]) -> card_pictures.Word:
    spelling = _plain(raw.get("spelling"), MAX_MEANING) or _plain(raw.get("entry"), MAX_MEANING)
    return card_pictures.Word(
        _plain(raw.get("meaning"), MAX_MEANING) or spelling or "",
        spelling or "",
        _plain(raw.get("part_of_speech"), MAX_REGISTER) or "",
    )


async def take_pictures(
    language: Code, asked: dict[str, str], words: list[dict[str, Any]], read: ReadPictures
) -> list[dict[str, Any]]:
    """Gives each of `words` the picture a card for the same thing already has, in any language, and
    returns the rest, which are to draw. The app gives a word that picture anyway once it's ready
    (src/reader/sharedPictures.ts), so one drawn for it would be paid for and never seen. With the
    cards out of reach they're all drawn, as they were before this looked."""
    try:
        pictures = await read()
    except AnkiUnavailable as e:
        log.warning("Couldn't look for pictures on the cards (%s), so new ones are drawn", e)
        return words
    left = []
    for raw in words:
        entry = _plain(raw.get("entry"), MAX_MEANING) or ""
        thing = thing_of(
            {
                "Entry": _plain(raw.get("spelling"), MAX_MEANING) or entry,
                "Meaning": meaning_for(raw, entry, asked.get(entry, "")) or "",
                "Language": LANGUAGES[language].name,
                "PartOfSpeech": _plain(raw.get("part_of_speech"), MAX_REGISTER) or "",
            }
        )
        if there := pictures.get(thing):
            raw["drawing"] = there[0].icon
        else:
            left.append(raw)
    return left


def _unbolded(value: object) -> object:
    """`value` without <b> and </b> when it's text, else as it is."""
    return value.replace("<b>", "").replace("</b>", "") if isinstance(value, str) else value


def _draft_text(value: object, limit: int) -> str:
    """Claude's romanization as it was written, for the owner to judge: on one line, without the bold
    tags it may have copied from the sentence, and cut to what a field holds."""
    return " ".join(value.split())[:limit] if isinstance(value := _unbolded(value), str) else ""


def romanization_draft(
    raw: object, asked: dict[str, str], language: Code, wanikani: frozenset[str] = frozenset()
) -> tuple[str, dict[str, str]] | None:
    """The note a word would be had its romanization passed, or None: for a word `checked` refused
    only because of its romanization (missing, stray characters, outside the deck's scheme, no tones),
    which the owner can then use as it is, fix in the editor, or have asked again. Every other check
    still holds, so a word refused for anything else gets no draft. Its romanization fields are
    Claude's text as written (`_draft_text`), empty when it gave none."""
    if language not in ROMANIZED or not isinstance(raw, dict):
        return None
    # The same answer with a romanization that passes: whatever still fails isn't the romanization's doing.
    got, _ = checked(
        {**raw, "romanization": "x", "transliteration": "x"}, asked, language, wanikani
    )
    if got is None:
        return None
    entry, fields = got
    fields["ContextRomanized"] = _draft_text(raw.get("romanization"), MAX_SENTENCE)
    fields["Transliteration"] = _draft_text(raw.get("transliteration"), MAX_MEANING)
    if language == "th":
        for name in ("ContextRomanized", "Transliteration"):
            fields[name] = from_ipa_vowels(fields[name])
    return entry, fields


def category_of(raw: dict[str, Any]) -> str:
    """The category in one checked answer: one of `CATEGORIES`, for a noun, a verb or an adjective only. Anything else is
    left empty, never repaired, so the note is tagged only by something Claude said and the lists agree."""
    part = (_plain(raw.get("part_of_speech"), MAX_REGISTER) or "").casefold()
    value = (_plain(raw.get("category"), MAX_REGISTER) or "").casefold()
    if value not in CATEGORIES:
        return ""
    if part == "adjective":
        return value if value in ADJECTIVE_CATEGORIES else ""
    if part in ("noun", "verb"):
        return "" if value in ("quality", "feeling") else value
    return ""


def english_noun_of(raw: dict[str, Any]) -> str:
    """How a noun behaves in English in one checked answer: one of `ENGLISH_NOUNS`, for a noun only, else empty."""
    part = (_plain(raw.get("part_of_speech"), MAX_REGISTER) or "").casefold()
    value = (_plain(raw.get("english_noun"), MAX_REGISTER) or "").casefold()
    return value if part == "noun" and value in ENGLISH_NOUNS else ""


def aspect_of(raw: dict[str, Any]) -> str:
    """The aspect in one checked answer, "perfective" or "imperfective", for a verb only; anything else is
    left empty, never repaired, so a note is tagged only by something Claude said."""
    part = (_plain(raw.get("part_of_speech"), MAX_REGISTER) or "").casefold()
    value = (_plain(raw.get("aspect"), MAX_REGISTER) or "").casefold()
    return value if part == "verb" and value in ASPECTS else ""


def keep_of(raw: dict[str, Any]) -> tuple[str, str]:
    """A WaniKani word's verdict in one answer, one of `KEEPS`, and its reason (empty when it gave none or
    one that doesn't pass); ("", "") when there's no verdict, which fails a WaniKani word (`checked`)."""
    value = (_plain(raw.get("keep"), MAX_REGISTER) or "").casefold()
    if value not in KEEPS:
        return "", ""
    return value, _plain(raw.get("keep_reason"), MAX_NOTES) or ""


@dataclass(frozen=True)
class Spelled:
    """What a typed entry stands for: its spelling when that isn't the entry as typed (a word typed in
    Latin letters, romanized, misspelled or inflected), else empty, and the other words it could be, as
    {"spelling", "meaning"}. The app shows both when the note opens, and asks which word was meant."""

    spelling: str
    alternatives: list[dict[str, str]]
    # Which sentence-frame slot a noun or verb fits (`CATEGORIES`), else empty.
    category: str = ""
    # A Russian or Polish verb's aspect, which tags the note, else empty.
    aspect: str = ""
    # How a noun behaves in English (`ENGLISH_NOUNS`), else empty.
    english_noun: str = ""


def spelled(raw: dict[str, Any], entry: str, language: Code) -> Spelled:
    """The spelling and alternatives in one checked answer. One that doesn't pass is left out rather
    than failing the word: the entry as typed is still a word to check in the editor."""
    spelling = _plain(raw.get("spelling"), MAX_MEANING) or entry
    seen = {spelling, entry}
    alternatives: list[dict[str, str]] = []
    others = raw.get("alternatives")
    for other in others if isinstance(others, list) else []:
        if not isinstance(other, dict):
            continue
        word = _plain(other.get("spelling"), MAX_MEANING)
        meaning = _plain(other.get("meaning"), MAX_MEANING)
        if not word or not meaning or word in seen:
            continue
        seen.add(word)
        alternatives.append({"spelling": word, "meaning": meaning})
        if len(alternatives) == MAX_ALTERNATIVES:
            break
    aspect = aspect_of(raw) if language in ASPECT_LANGUAGES else ""
    return Spelled(
        "" if spelling == entry else spelling,
        alternatives,
        category_of(raw),
        aspect,
        english_noun_of(raw),
    )


def due(note: store.QueuedNote, now: datetime) -> bool:
    """Whether a word should be sent to Claude now: waiting, or failed with tries left and the wait
    since the last one over."""
    if note.state == "waiting":
        return True
    return retrying(note) and (note.tried_at is None or now - note.tried_at >= RETRY_AFTER)


def fields_now(note: store.QueuedNote) -> dict[str, str]:
    """A word's fields as the app gets them. One filled in before January 2027 may hold an emoji or a line
    icon as its picture, which no card shows anymore: it's left out, not saved to the note unseen."""
    return {k: v for k, v in note.fields.items() if k != "Icon" or is_drawing(v)}


def retrying(note: store.QueuedNote) -> bool:
    """Whether a failed word will be tried again without the owner asking: it has tries left, and
    isn't waiting on the owner's say about its draft."""
    return note.state == "failed" and note.draft is None and note.attempts < MAX_ATTEMPTS


def pending(conn: sqlite3.Connection, now: datetime) -> list[store.QueuedNote]:
    return [n for n in store.queued_notes(conn) if due(n, now)]


async def fill_pending(
    conn: sqlite3.Connection, write: WriteNotes, now: Callable[[], datetime]
) -> int:
    """Has Claude fill in every word that's due, a language and a batch at a time, and stores what
    came of each. Returns how many words were filled. A failed call fails its batch's words, which wait
    out `RETRY_AFTER` and are tried again until `MAX_ATTEMPTS`; what it cost, when Claude answered, is
    shared among them like a good batch's."""
    filled = 0
    tried: set[int] = set()
    while True:
        # Words that failed a moment ago wait out RETRY_AFTER, so this ends once each has had a turn.
        todo = [n for n in pending(conn, now()) if n.id not in tried]
        if not todo:
            return filled
        language = todo[0].language
        # A word queued for a woman's forms isn't written in the same call as a man's.
        learner = todo[0].learner
        batch = [n for n in todo if n.language == language and n.learner == learner][:BATCH]
        tried.update(n.id for n in batch)
        # The same word queued twice is asked for once; its entry is the key Claude's answer comes back by.
        asked: dict[str, str] = {}
        for n in batch:
            asked.setdefault(n.entry, n.meaning)
        wanikani = frozenset(n.entry for n in batch if n.wanikani is not None)
        try:
            raw, used = await write(language, list(asked.items()), learner, wanikani)
        except FillFailed as e:
            log.warning("Couldn't fill in %s notes: %s", language, e)
            failed_cost = e.usage.cost_usd() / len(batch)
            for n in batch:
                store.save_queue_result(conn, n.id, language, None, str(e), now(), failed_cost)
            continue
        results: dict[str, tuple[dict[str, str], Spelled, tuple[str, str]]] = {}
        # Words refused only for their romanization: the note as it would have been (`romanization_draft`).
        drafts: dict[str, tuple[dict[str, str], Spelled, tuple[str, str]]] = {}
        why: dict[str, str] = {}
        for x in raw:
            r, reason = checked(x, asked, language, wanikani)
            if r is not None:
                verdict = keep_of(x) if r[0] in wanikani else ("", "")
                results[r[0]] = (r[1], spelled(x, r[0], language), verdict)
            elif isinstance(x, dict) and isinstance(x.get("entry"), str):
                why[x["entry"]] = reason
                log.warning("Rejected %s note %r: %s", language, x["entry"], reason)
                if (d := romanization_draft(x, asked, language, wanikani)) is not None:
                    verdict = keep_of(x) if d[0] in wanikani else ("", "")
                    drafts[d[0]] = (d[1], spelled(x, d[0], language), verdict)
        cost = used.cost_usd() / len(batch)
        for n in batch:
            result = results.get(n.entry)
            draft = None if result is not None else drafts.get(n.entry)
            if result is None and draft is None:
                store.save_queue_result(
                    conn,
                    n.id,
                    language,
                    None,
                    _rejected(why.get(n.entry)),
                    now(),
                    cost,
                )
                continue
            fields, found, (keep, keep_reason) = result or draft or ({}, Spelled("", []), ("", ""))
            # The owner's meaning for this copy of the word, when two were queued with different ones.
            # A word written in another form (`spelling`) keeps the meaning written for that form.
            if not found.spelling or found.spelling.isascii() != n.entry.isascii():
                fields = {**fields, "Meaning": n.meaning or fields["Meaning"]}
            if n.wanikani is not None:
                fields = wanikani_fields(fields, n.wanikani.given, keep, n.entry)
            else:
                keep, keep_reason = "", ""
            # A word added from a text keeps the line it was heard in, as the app wrote it.
            if n.heard is not None:
                fields["Source"] = n.heard.source
            # A meaning of the owner's says which word they meant, so there's nothing to choose.
            others = [] if n.meaning else found.alternatives
            if draft is not None:
                store.save_queue_result(
                    conn,
                    n.id,
                    language,
                    None,
                    _rejected(why.get(n.entry)),
                    now(),
                    cost,
                    draft={
                        "fields": fields,
                        "spelling": found.spelling,
                        "alternatives": others,
                        "category": found.category,
                        "aspect": found.aspect,
                        "english_noun": found.english_noun,
                        "keep": keep,
                        "keep_reason": keep_reason,
                    },
                )
                continue
            store.save_queue_result(
                conn,
                n.id,
                language,
                fields,
                "",
                now(),
                cost,
                found.spelling,
                others,
                found.category,
                found.aspect,
                keep,
                keep_reason,
                english_noun=found.english_noun,
            )
            filled += 1


def wanikani_fields(
    fields: dict[str, str], given: dict[str, str], keep: str, entry: str = ""
) -> dict[str, str]:
    """A WaniKani word's fields: what WaniKani gives (its meaning, reading, example sentences, recording)
    over what Claude wrote, and the cards the verdict allows. A word kept only for its kanji, or one not
    worth keeping that the owner keeps anyway, gets its front card alone: it's there to be recognized.

    Its IPA is written here, by rule from WaniKani's main reading (`wanikani_ipa`), so it says what the
    recording says: left to the MCP's fill, a reading it can't read became Sudachi's guess, which for
    a counter-day (四日: よっか, guessed よんにち) is a different word."""
    merged = {**fields, **{k: v for k, v in given.items() if v}}
    if keep != "word":
        merged.pop("GenerateReverse", None)
        merged.pop("GenerateAudioCard", None)
    if ipa := wanikani_ipa(merged.get("KanaReading", ""), entry):
        merged["Pronunciation"] = ipa
    return merged


def wanikani_ipa(kana_reading: str, entry: str) -> str | None:
    """The IPA for a WaniKani word: from the first of its readings (the app puts WaniKani's main one first,
    the rest after a 、), or from the word itself when it is kana and has no reading of its own."""
    return ipa_of_reading(first_reading(kana_reading) or entry)


def _rejected(reason: str | None) -> str:
    if reason is None:
        return "Claude's answer didn't include this word. Try again."
    return f"Claude's answer didn't pass the checks: {reason}. Try again."


def claude_notes(
    client: anthropic.AsyncAnthropic, read_pictures: ReadPictures | None = None
) -> WriteNotes:
    """Writes the fields, and then draws a picture for each word that should have one and isn't among
    Franki's drawings (`card_pictures`), since drawing takes instructions of its own. A word takes the
    one on a card for the same thing first (`take_pictures`), when there's a collection to read."""
    draw = card_pictures.claude_pictures(client)
    output_config: BetaOutputConfigParam = {
        "effort": "medium",
        "format": {"type": "json_schema", "schema": SCHEMA},
    }

    async def write(
        language: Code,
        asked: list[tuple[str, str]],
        learner: Gender | None,
        wanikani: frozenset[str] = frozenset(),
    ) -> tuple[list[Any], Usage]:
        messages = [{"role": "user", "content": request_message(language, asked, wanikani)}]
        try:
            response = await client.beta.messages.create(
                model=MODEL,
                max_tokens=MAX_TOKENS,
                system=_SYSTEM.format(
                    language=LANGUAGES[language].name,
                    thai=says_note(language, learner, THAI_MAN, THAI_WOMAN),
                ),
                messages=cast(list[BetaMessageParam], messages),
                output_config=output_config,
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
        except anthropic.APIError as e:
            raise FillFailed(didnt_answer(e, ".")) from e
        used = usage_of(response)
        try:
            text = answer_text(response)
        except CutOff as e:
            raise FillFailed(CUT_OFF, used) from e
        except NoAnswer as e:
            raise FillFailed(f"Claude didn't write these ({e.reason}).", used) from e
        try:
            notes = json.loads(text).get("notes")
        except (json.JSONDecodeError, AttributeError) as e:
            raise FillFailed("Claude's answer wasn't valid JSON.", used) from e
        notes = notes if isinstance(notes, list) else []
        to_draw = [n for n in notes if wants_drawing(n)]
        if to_draw and read_pictures is not None:
            to_draw = await take_pictures(language, dict(asked), to_draw, read_pictures)
        drawn, cost = await draw(language, [word_to_draw(n) for n in to_draw])
        for note, drawing in zip(to_draw, drawn, strict=True):
            note["drawing"] = drawing
        if cost is not None:
            used = used + cost
        return notes, used

    return write
