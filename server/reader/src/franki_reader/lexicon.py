"""The daily lexicon snapshot: every note's entry, meaning, transliteration and tier in one language's deck. Every
language's deck uses the Omnilanguage note type, so Entry and Meaning are read the same way.

The deck is read by `ReadDeck`: the real one is `AnkiDeck.read` (collection.py), which reads the
reader's own copy of the collection, kept in step with the sync server; tests pass fakes. Cards are
joined to notes by note id, so a card whose note isn't in the language's query (Thai's Consonant
Classes subdeck) is ignored.
"""

import html
import re
from collections.abc import Awaitable, Callable, Iterable
from dataclasses import dataclass
from functools import lru_cache
from typing import Literal

from franki_reader.coverage import Checker, Lexicon
from franki_reader.japanese import JapaneseLexicon
from franki_reader.languages import LANGUAGES, Code, Language
from franki_reader.spaced import SpacedLexicon
from franki_reader.tiers import Tier, note_tier

THAI_NOTES_QUERY = LANGUAGES["th"].notes_query

_TAG = re.compile(r"<[^>]+>")


@dataclass(frozen=True)
class Entry:
    note_id: int
    text: str
    meaning: str
    tier: Tier
    # A card of this note was due on the snapshot's study day and not yet answered that day: it's
    # never a practice word while that holds (stretch.py).
    due: bool = False
    # The note's pronunciation (Language.translit_field: Thai's Transliteration, Japanese's
    # KanaReading), empty when it has none
    translit: str = ""
    # How many study days after the snapshot's its first studied card comes due (0 or less: due
    # that day already), for a snapshot read on an earlier day; None with no studied card.
    due_in: int | None = None
    # A card of this note was answered on the snapshot's study day (Anki's rated:1).
    reviewed: bool = False
    # FSRS stability in days of the note's most fragile studied card (days until its recall drops
    # to 90%); None when no studied card has a memory state (not on FSRS, or a snapshot from before
    # this was read). stretch.py puts the most fragile words first.
    stability: float | None = None
    # The note's Register field as one of the reader's four (casual, neutral, formal, slang), or ""
    # when the note has none or says something outside them (normalize_register).
    register: str = ""
    # The note is tagged `leech`, a word the learner keeps forgetting. Only a word with a card still
    # being studied is ever a practice word, so one whose cards are all suspended is never offered
    # (stretch.py, `leech_slot`).
    leech: bool = False


# How the deck's Register field (free text; "neutral" when plain) maps onto the reader's four.
# Anything else ("vulgar", "literary", "dated") has no chip rather than a wrong one.
_REGISTER_ALIASES = {
    "neutral": "neutral",
    "formal": "formal",
    "informal": "casual",
    "casual": "casual",
    "colloquial": "casual",
    "slang": "slang",
}


def normalize_register(raw: str) -> str:
    """A note's Register field as one of the reader's four registers, or "" when it isn't one."""
    return _REGISTER_ALIASES.get(clean(raw).casefold(), "")


@dataclass(frozen=True)
class NoteRow:
    """A note as stored: its Entry, Meaning and pronunciation (Language.translit_field) as HTML."""

    note_id: int
    entry: str
    meaning: str
    translit: str = ""
    register: str = ""
    # Tagged `leech` (Anki's tag, matched without regard to case).
    leech: bool = False


# How far a grammar point's card has come in Review (collection.read_grammar_cards): not started yet,
# being learned, or settled (a review a week or more out, the app's `isSettled`).
GrammarCardStage = Literal["new", "learning", "settled"]


@dataclass(frozen=True)
class CardRow:
    """A card's Anki type (0 new, 1 learning, 2 review, 3 relearning), interval in days, whether
    it's due today (Anki's is:due), and whether it's suspended (queue -1)."""

    note_id: int
    type: int
    ivl: int
    due: bool = False
    # A suspended card doesn't count toward its note's tier (`note_tier`): the owner's presets
    # suspend leeches, the words they keep failing, which shouldn't count as known or be stretched on.
    suspended: bool = False
    # Answered today, on any device (Anki's rated:1, by the collection's "Next day starts at").
    rated: bool = False
    # Study days from today until it's due (`days_until_due`), None for a new or suspended card.
    due_in: int | None = None
    # FSRS stability in days, None for a card with no memory state.
    stability: float | None = None
    # The card's template position in the note type (Anki's `ord`): 0 Front, 1 Reverse, 2 Audio.
    # None when not known, which counts as a recognition card.
    ord: int | None = None


# Reads one language's deck. Raises AnkiUnavailable (gateway.py) when it can't, so the caller keeps
# the last snapshot.
ReadDeck = Callable[[Language], Awaitable[list[Entry]]]


# A card's `due` above this is a Unix time (a learning step within the day), as Anki tells them apart;
# below it, a day number (a review, or a learning step that crossed into a later day).
_TIMESTAMP = 1_000_000_000
DAY_SECONDS = 86400


def days_until_due(card_type: int, queue: int, due: int, today: int, day_cutoff: int) -> int | None:
    """How many study days from today a card comes due (0 today, negative overdue), from its Anki
    columns: `due` (the original deck's, for a card in a filtered deck), the collection's day number
    `today` and `day_cutoff` (when the next study day starts, Unix seconds). None for a new card and a
    suspended one, which never come due. A buried card comes due as it would unburied."""
    if card_type == 0 or queue == -1:
        return None
    if due > _TIMESTAMP:
        return 0 if due < day_cutoff else (due - day_cutoff) // DAY_SECONDS + 1
    return due - today


# The cards that train what reading and listening use: Front (read it, know the meaning) and Audio
# (hear it, know the meaning). Reverse is English to the word, a production card, and has little to
# say about whether the word is recognized in a text.
RECOGNITION_ORDS = (0, 2)
_STUDIED_TYPES = (1, 2, 3)


def _recognition_cards(cards: list[CardRow]) -> list[CardRow]:
    """The cards a note's tier and stability are read from: its Front and Audio cards that have been
    studied, or, when it has none (only Reverse has been), all of its cards, so a word studied only
    from English still counts as studied."""
    recognition = [
        c
        for c in cards
        if c.type in _STUDIED_TYPES and (c.ord is None or c.ord in RECOGNITION_ORDS)
    ]
    return recognition or cards


def build_entries(notes: Iterable[NoteRow], cards: Iterable[CardRow]) -> list[Entry]:
    cards_by_note: dict[int, list[CardRow]] = {}
    due_notes: set[int] = set()  # a card due today and not answered yet today
    reviewed_notes: set[int] = set()
    due_in: dict[int, int] = {}  # the soonest any studied card comes due
    stability: dict[int, float] = {}  # the lowest of any studied card's
    for card in cards:
        if not card.suspended:
            cards_by_note.setdefault(card.note_id, []).append(card)
            if card.due_in is not None:
                soonest = due_in.get(card.note_id)
                due_in[card.note_id] = card.due_in if soonest is None else min(soonest, card.due_in)
        if card.due and not card.rated:
            due_notes.add(card.note_id)
        if card.rated:
            reviewed_notes.add(card.note_id)

    for note_id, note_cards in cards_by_note.items():
        # Stability is read from the cards the tier is: the most fragile recognition card.
        found = [
            c.stability
            for c in _recognition_cards(note_cards)
            if c.stability is not None and c.type in _STUDIED_TYPES
        ]
        if found:
            stability[note_id] = min(found)

    entries = []
    for note in notes:
        text = clean(note.entry)
        if not text:
            continue
        entries.append(
            Entry(
                note_id=note.note_id,
                text=text,
                meaning=clean(note.meaning),
                tier=note_tier(
                    [
                        (c.type, c.ivl)
                        for c in _recognition_cards(cards_by_note.get(note.note_id, []))
                    ]
                ),
                due=note.note_id in due_notes,
                translit=clean(note.translit),
                due_in=due_in.get(note.note_id),
                reviewed=note.note_id in reviewed_notes,
                stability=stability.get(note.note_id),
                register=normalize_register(note.register),
                leech=note.leech,
            )
        )
    return entries


def lexicon_from(
    entries: list[Entry],
    language: Code = "th",
    common: int | None = None,
    extra: Iterable[str] = (),
    withheld: Iterable[str] = (),
) -> Checker:
    """Mature and young both count as known for coverage; unreviewed notes don't. `common` is how
    many of the language's most common words count too (the setting), its default if None. `extra`
    is words known from outside the deck, which aren't deck words (Japanese's from WaniKani).
    `withheld` is deck entries that count as unknown even so, in every form, common or not: words
    due today and not reviewed yet, while a text is written (engine.py)."""
    held = frozenset(withheld)
    known = frozenset(e.text for e in entries if e.tier != "unreviewed") - held
    count = LANGUAGES[language].common if common is None else common
    return _lexicon(language, known, count, frozenset(extra), held)


def deck_lexicon(language: Code, words: Iterable[str], extra: Iterable[str] = ()) -> Checker:
    """A checker that counts every one of `words` as known, studied or not, and no common words:
    for asking whether a word is in the deck at all (word_suggestions.py), not whether it's known.
    `extra` is as for `lexicon_from` (Japanese's WaniKani words)."""
    return _lexicon(language, frozenset(w for w in words if w), 0, frozenset(extra))


@lru_cache(maxsize=8)
def _lexicon(
    language: Code,
    known: frozenset[str],
    common: int,
    extra: frozenset[str],
    withheld: frozenset[str] = frozenset(),
) -> Checker:
    # Building one costs about a second (the segmenter's dictionary), so the same set of known
    # words reuses it: once per snapshot in production (and once more for writing, when words are
    # withheld), once per test module in tests.
    if language == "ja":
        return JapaneseLexicon(known, common, extra, withheld)
    if LANGUAGES[language].spaced:
        return SpacedLexicon(language, known, common, withheld)
    return Lexicon(known, withheld)


def clean(value: str) -> str:
    return " ".join(html.unescape(_TAG.sub(" ", value)).split())
