"""How common a word is: its place in the language's list of most common words
(data/<code>_common.txt, 10,000 long, most common first), for the reader's word popup.

Every language but Thai lists word families, so a form is looked up by its dictionary form
(hablé finds hablar); Thai's list is of words as its corpora segment them, blending written Thai with subtitles so
casual words rank where they're said (scripts/build_common.py). This only ranks a word.
What counts as known is decided elsewhere, and Thai still counts only its deck.
"""

from dataclasses import dataclass
from functools import cache

from pythainlp.tokenize import word_tokenize

from franki_reader.coverage import Checker, is_word
from franki_reader.japanese import JapaneseLexicon, is_phrase, lemma_key
from franki_reader.japanese import common_words as japanese_words
from franki_reader.languages import LANGUAGES
from franki_reader.spaced import SpacedLexicon, common_words, fold, lemma

THAI = "th"


@cache
def _ranks(words: tuple[str, ...]) -> dict[str, int]:
    ranks: dict[str, int] = {}
    for place, word in enumerate(words, start=1):
        ranks.setdefault(word, place)
    return ranks


@cache
def _thai() -> dict[str, int]:
    from franki_reader.spaced import _DATA  # the one place the lists are read from

    lines = (_DATA / "th_common.txt").read_text(encoding="utf-8").splitlines()
    return _ranks(tuple(w for w in lines if w and not w.startswith("#")))


def has_frequency_list(lexicon: Checker) -> bool:
    """Whether the language has a list to rank against. Toki Pona's is a short list of particles
    that all count, so a word's place in it means nothing."""
    code = getattr(lexicon, "code", None)
    return not (code in LANGUAGES and LANGUAGES[code].common_fixed)


def rank_of(word: str, lexicon: Checker, *, nouns_are_one_word: bool = False) -> int | None:
    """The word's place in its language's list (1 is the most common), or None when it's past the
    end of the list, isn't a word, or is a phrase. For Japanese, `nouns_are_one_word` files a run of
    nouns (一月) as one word rather than a phrase (`japanese.is_phrase`)."""
    if not is_word(word):
        return None
    if isinstance(lexicon, JapaneseLexicon):
        if is_phrase(word, nouns_are_one_word=nouns_are_one_word):
            return None  # 気を失う would otherwise rank as 気
        ranks = _ranks(japanese_words())
        keys = [lemma_key(lexicon.lemma_of(word) or word), lemma_key(word)]
    else:
        code: str = getattr(lexicon, "code", THAI)
        if code == THAI:
            ranks, keys = _thai(), [word.strip()]
        elif " " in word.strip():
            return None
        else:
            ranks = _ranks(common_words(code))
            keys = [lemma(word, code), fold(word, code)]
    found = [ranks[k] for k in keys if k in ranks]
    return min(found) if found else None


@dataclass(frozen=True)
class EntryPlace:
    """Where a deck entry stands: its place in the list, and whether it's a phrase (an entry of
    several words, which no list of single words ranks)."""

    rank: int | None
    phrase: bool = False


def _spaced_rank(word: str, code: str) -> int | None:
    ranks = _ranks(common_words(code))
    found = [ranks[k] for k in (lemma(word, code), fold(word, code)) if k in ranks]
    return min(found) if found else None


def entry_place(entry: str, lexicon: Checker) -> EntryPlace:
    """The place of a deck entry as the deck writes it, for ordering and tiering cards. A spaced
    language's entry is ranked without its article or marker (ten mężczyzna, as mężczyzna; bać się,
    as bać) and by its best alternative (der/die Mitwirkende); one left with several words is a
    phrase. Thai's entry is a phrase when it isn't on the list and the default dictionary cuts it
    into several words, and Japanese's when it isn't on the list and the lexicon files it as a
    phrase (`japanese.is_phrase`: 約束を破る, but not a run of nouns, which is one word: 一月).
    Unlike `rank_of`, this reads a whole entry."""
    if isinstance(lexicon, SpacedLexicon):
        keys = lexicon.entry_keys(entry)
        found = [
            r for k in keys if len(k) == 1 and (r := _spaced_rank(k[0], lexicon.code)) is not None
        ]
        if found:
            return EntryPlace(min(found))
        return EntryPlace(None, phrase=any(len(k) > 1 for k in keys))
    rank = rank_of(entry, lexicon, nouns_are_one_word=True)
    if rank is not None:
        return EntryPlace(rank)
    if isinstance(lexicon, JapaneseLexicon):
        return EntryPlace(None, phrase=is_phrase(entry, nouns_are_one_word=True))
    pieces = [p for p in word_tokenize(entry.strip(), engine="newmm") if is_word(p)]
    return EntryPlace(None, phrase=len(pieces) > 1)


# Languages that write a compound as one word, and the linking letters that can join its parts (Hand-schuh,
# Arbeit-s-platz, Sonne-n-schein; barn-e-hage, arbeid-s-plass).
COMPOUND_LINKS: dict[str, tuple[str, ...]] = {
    "de": ("", "s", "es", "n", "en", "er", "e", "ns"),
    "nb": ("", "s", "e"),
}
# What a head can have lost alone (Schul-buch from Schule, Wohn-zimmer from wohnen, Kjøle-skap from kjøle).
COMPOUND_ENDINGS: dict[str, tuple[str, ...]] = {"de": ("", "e", "en", "n"), "nb": ("", "e")}
# Prefixes and particles, which make a new word rather than a compound (verstehen, Beispiel, Unterricht,
# forstå): a head among them is no part.
NOT_A_HEAD: dict[str, frozenset[str]] = {
    "de": frozenset({
        "ab", "an", "auf", "aus", "be", "bei", "da", "dar", "durch", "ein", "ent", "er",
        "fort", "ge", "gegen", "her", "hin", "hinter", "in", "miss", "mit", "nach", "neben",
        "ob", "um", "un", "unter", "ver", "vor", "weg", "wider", "zer", "zu", "zurück",
        "zusammen", "über",
    }),
    "nb": frozenset({
        "an", "av", "be", "bort", "etter", "for", "fra", "frem", "gjennom", "inn", "med",
        "mot", "ned", "om", "opp", "over", "på", "til", "u", "under", "ut",
    }),
}  # fmt: skip
# The shortest a part can be (Tür, Uhr, Eis): shorter pieces split too many plain words.
MIN_PART = 3
# How many parts a compound is split into at most (Haus-tür-schlüssel).
MAX_PARTS = 3


@dataclass(frozen=True)
class Part:
    """One part of a compound as it's written there, without a linking letter (schul in Schulbuch, zimmer),
    and the place in the list of the word it stands for. Not the list's own word: the list files some nouns
    under a verb (Haus under hausen, Schule under schulen), which would misname the part."""

    word: str
    rank: int


def _listed(word: str, code: str) -> int | None:
    """The place of a compound's last part: as written (Haus, not the verb hausen it lemmatizes to), else its
    dictionary form's (schuhe, as schuh)."""
    ranks = _ranks(common_words(code))
    found = [ranks[k] for k in (fold(word, code), lemma(word, code)) if k in ranks]
    return found[0] if found else None


def _head(head: str, code: str) -> Part | None:
    """A compound's first part: without a linking letter, with an ending it lost alone (Schul-, Wohn-), at
    its most common reading. Never a prefix or particle."""
    if head in NOT_A_HEAD[code]:
        return None
    ranks = _ranks(common_words(code))
    found = [
        Part(stem, ranks[word])
        for link in COMPOUND_LINKS[code]
        if head.endswith(link)
        and len(stem := head[: len(head) - len(link)]) >= MIN_PART
        and stem not in NOT_A_HEAD[code]
        for ending in COMPOUND_ENDINGS[code]
        if (word := stem + ending) in ranks
    ]
    return min(found, key=lambda p: p.rank) if found else None


def _parts(word: str, code: str, room: int) -> list[Part] | None:
    """`word` as `room` parts at most, each on the list: the split whose rarest part is most common, then the
    one with fewer parts, then the one with the longer last part."""
    best: tuple[tuple[int, int, int], list[Part]] | None = None
    for cut in range(MIN_PART, len(word) - MIN_PART + 1):
        head, tail = word[:cut], word[cut:]
        if not (first := _head(head, code)):
            continue
        rank = _listed(tail, code)
        rest = [Part(tail, rank)] if rank is not None else None
        if rest is None and room > 2 and len(tail) >= 2 * MIN_PART:
            rest = _parts(tail, code, room - 1)
        if rest is None:
            continue
        split = [first, *rest]
        score = (max(p.rank for p in split), len(split), -len(tail))
        if best is None or score < best[0]:
            best = (score, split)
    return best[1] if best else None


def compound_parts(word: str, code: str) -> list[Part] | None:
    """The parts of a compound rarer than each of them (handschuh: hand, schuh), each on the language's list,
    or None: when the language doesn't write compounds as one word, the word is a phrase, no split puts every
    part on the list, or the word is as common as one of its parts (Freundin isn't freu + din, and a common
    word is worth its own note whatever it's made of). Says nothing about meaning: Handschuh splits as cleanly
    as Haustür, though a glove isn't a hand shoe."""
    if code not in COMPOUND_LINKS or not is_word(word) or " " in word.strip() or "-" in word:
        return None
    folded = fold(word.strip(), code)
    if len(folded) < 2 * MIN_PART:
        return None
    parts = _parts(folded, code, MAX_PARTS)
    own = _spaced_rank(folded, code)
    if not parts or (own is not None and own <= max(p.rank for p in parts)):
        return None
    return parts
