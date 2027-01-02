"""Coverage checker: what share of a text's words are already known from the deck.

The lexicon is the dictionary. A text is segmented with the deck's entries added to PyThaiNLP's
word list, so a deck phrase (ข้าวเหนียวมะม่วง) stays one token instead of being split into words the
deck doesn't hold on their own. The model's own `|` breaks are never used for coverage: they're
stripped and the line is segmented again here, so a known word glued to an unknown one can't pass.

Each counted token is one of:
- known: a deck entry, a number, or a token that splits cleanly into deck entries (ร้านอาหาร when
  the deck holds ร้าน and อาหาร)
- partial: not an entry itself, but a word inside a longer entry (รับ inside รับอะไรดี). Counts as
  unknown for coverage, per the brief
- unknown: anything else
Whitespace and punctuation aren't counted.

`Lexicon` is Thai's checker. The other languages share one (spaced.py); both fit `Checker`, which is all the
generator, the reader and `check` need.
"""

import re
import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass
from functools import cached_property
from typing import Literal, Protocol

from pythainlp.corpus import thai_words
from pythainlp.tokenize import word_tokenize
from pythainlp.util import dict_trie

# The lowest coverage target a rating can reach (the default starts a little above, difficulty.py).
# Lowered from 95% on 12 November 2026: at 95% to 98% every text came out too easy, with 12-line
# dialogues holding almost no word the owner hadn't studied (docs/read-and-listen/architecture.md,
# Generation and coverage).
FLOOR = 0.90
# Below the floor after every attempt, the closest attempt is still shown if it's at least this
# (the owner's decision, 26 October 2026, lowered with the floor on 12 November 2026).
MINIMUM = 0.85
# A text more than this far above the target is too easy and goes back for revision too.
CEILING_GAP = 0.04

Status = Literal["known", "partial", "unknown"]

_NUMBER = re.compile(r"^[0-9๐-๙]+([.,][0-9๐-๙]+)*$")
# A token with no letters or digits at all: spaces, punctuation, ๆ and ฯ.
_NOT_A_WORD = re.compile(r"^[\W_ๆฯ]+$")


# Whitespace with a Thai character on each side.
# Thai has no commas or periods: a space is where a clause or sentence ends, and the voice pauses
# there (franki_speech's ssml). So in Thai a space the model writes on its own is kept, while one
# beside a `|`, which already marks the word boundary, is noise and dropped.
_BESIDE_BAR = re.compile(r"\s*\|\s*")
# A connective that opens a clause is written against what it joins (แล้วเดินมา), so a space right
# after one, with a space or the line start before it, is the model's slip, and the voice would pause
# there. One ending a clause (ไปแล้ว ผม...) has no space before it and is left alone.
_CONNECTIVE_GAP = re.compile(r"(?:(?<=\s)|^)(แล้ว|และ|แต่|หรือ|เพราะ|ถ้า|ก็|จึง)\s+(?=\S)")
# In a spaced language, the space a `|` became before closing punctuation or after opening.
_SPACE_BEFORE_CLOSING = re.compile(r" +(?=[.,;:!?)\]»…])")
_SPACE_AFTER_OPENING = re.compile(r"(?<=[¿¡(\[«]) +")
# Any run of whitespace but the non-breaking spaces French writes beside its marks (typography.py).
_SPACES = re.compile(r"(?:(?<!«)[\u00a0\u202f](?![!?;:»])|[^\S\u00a0\u202f])+")


@dataclass(frozen=True)
class Token:
    text: str
    status: Status


@dataclass(frozen=True)
class Coverage:
    tokens: tuple[Token, ...]
    stretch_words: tuple[str, ...]
    # The names the model marked, each once, in order. They aren't tokens: a name is not a word the
    # learner is expected to know, so it counts neither for nor against the text.
    names: tuple[str, ...] = ()

    @property
    def counted(self) -> int:
        return len(self.tokens)

    @property
    def known(self) -> int:
        return sum(1 for t in self.tokens if t.status == "known")

    @property
    def ratio(self) -> float:
        return self.known / self.counted if self.counted else 0.0

    def words(self, status: Status) -> list[str]:
        """Distinct words with this status, in the order they first appear."""
        return list(dict.fromkeys(t.text for t in self.tokens if t.status == status))

    def meets(self, floor: float = FLOOR) -> bool:
        return self.ratio >= floor


class Checker(Protocol):
    """What a language's coverage checker provides."""

    known: frozenset[str]  # the deck entries counted as known
    spaced: bool  # whether the language puts spaces between words

    def segment(self, text: str) -> list[str]: ...

    def status(self, token: str) -> Status: ...

    def known_pieces(self, token: str) -> list[str] | None: ...

    def entry_of(self, token: str) -> str | None:
        """The deck entry this token is a form of (hablé for hablar), or None."""
        ...


# Dictionary entries newmm reads in place of "a letter, then this particle" (กว่า for ก + ว่า, and the
# rare words นคะ, มสิ, วจะ, มมาก). The key's first letter belongs to the word before it.
_GLUED = {
    "กว่า": "ว่า",
    "นคะ": "คะ",
    "ภคะ": "คะ",
    "มสิ": "สิ",
    "อสิ": "สิ",
    "วจะ": "จะ",
    "มมาก": "มาก",
}

# Dictionary words newmm reads in place of two words a text keeps putting side by side: a man's
# polite ครับ ending one sentence and ผม ("I") starting the next is ครับผม ("yes, sir") to newmm, an
# unknown word. Always read as the two words, which is harmless where it does mean "yes, sir".
_TWO_WORDS = {"ครับผม": ("ครับ", "ผม")}

# The consonants that are words written alone (ณ "at", ธ "you" to royalty).
_LETTER_WORDS = frozenset("ณธ")


def _stray_letter(token: str) -> bool:
    """A consonant cut off on its own, which newmm leaves behind a word it half recognized (เรม, a
    name, as เร + ม)."""
    return (
        len(token) == 1 and "ก" <= token <= "ฮ" and token not in "ฤฦ" and token not in _LETTER_WORDS
    )


class Lexicon:
    """Thai: the deck's entries are the dictionary, and only they count as known."""

    spaced = False

    def __init__(self, known: Iterable[str], withheld: Iterable[str] = ()) -> None:
        # `withheld`: deck entries counted as unknown even when they split into known ones.
        self.withheld = frozenset(w.strip() for w in withheld if w.strip())
        self.known = frozenset(w.strip() for w in known if w.strip()) - self.withheld

    @cached_property
    def partial(self) -> frozenset[str]:
        """Words that appear only inside a longer entry. Found by segmenting each entry with the
        default dictionary, not by substring, so ครับ never yields รับ."""
        pieces = {p for entry in self.known for p in word_tokenize(entry, engine="newmm")}
        return frozenset(
            p for p in pieces if p not in self.known and _counts(p) and not _is_number(p)
        )

    @cached_property
    def _segmenter(self):  # type: ignore[no-untyped-def]
        return dict_trie(set(thai_words()) | self.known | self.partial)

    @cached_property
    def _known_only(self):  # type: ignore[no-untyped-def]
        return dict_trie(self.known)

    def segment(self, text: str) -> list[str]:
        tokens = list(word_tokenize(text, custom_dict=self._segmenter, engine="newmm"))
        return self._join_stray_letters(self._fix_ties(tokens))

    def _join_stray_letters(self, tokens: list[str]) -> list[str]:
        """Put a stray consonant back on the Thai word it was written against. After a space or
        punctuation it stays alone, as a letter being talked about does (ตัว ก)."""
        out: list[str] = []
        for token in tokens:
            if _stray_letter(token) and out and _is_thai(out[-1][-1]):
                out[-1] += token
            else:
                out.append(token)
        return out

    def _fix_ties(self, tokens: list[str]) -> list[str]:
        """newmm prefers the fewest words and breaks a tie toward the shorter first word, so
        บอกว่า (said that) comes out as บอ + กว่า and ไหนคะ as ไห + นคะ. Both splits are two words.
        When a token in _GLUED is the first letter of a word glued to a common particle, and the
        word before it plus that letter is itself a word, take that reading. A genuine X + กว่า
        with Xก also a word (ปีกว่า, just over a year) loses, which is the rarer case."""
        out: list[str] = []
        for token in [piece for t in tokens for piece in _TWO_WORDS.get(t, (t,))]:
            particle = _GLUED.get(token)
            if particle and out and out[-1] + token[0] in self._segmenter:
                out[-1] += token[0]
                out.append(particle)
            else:
                out.append(token)
        return self._prefer_known_boundary(out)

    def _prefer_known_boundary(self, tokens: list[str]) -> list[str]:
        """Two words can also be cut at another place with the same word count (สองวง is สอ + งวง
        to newmm, trunk being a word). When the cut it chose isn't two deck entries and another cut
        of the same letters is, take that one."""
        out: list[str] = []
        for token in tokens:
            if out:
                joined = out[-1] + token
                if not (out[-1] in self.known and token in self.known):
                    for i in range(1, len(joined)):
                        a, b = joined[:i], joined[i:]
                        if a in self.known and b in self.known:
                            out[-1], token = a, b
                            break
            out.append(token)
        return out

    def status(self, token: str) -> Status:
        if token in self.withheld:
            return "unknown"
        if token in self.known or _is_number(token):
            return "known"
        # A clean split into deck entries is known even when a longer entry also holds the word:
        # ร้านอาหาร is ร้าน + อาหาร, whether or not ร้านอาหารไทย is in the deck too. Partial is for
        # a word found only inside a phrase (รับ inside รับอะไรดี).
        if self._splits_into_known(token):
            return "known"
        if token in self.partial:
            return "partial"
        return "unknown"

    def known_pieces(self, token: str) -> list[str] | None:
        """The deck entries a known compound splits into (ร้านอาหาร into ร้าน, อาหาร), or None if it
        doesn't split cleanly into two or more."""
        pieces = list(word_tokenize(token, custom_dict=self._known_only, engine="newmm"))
        if len(pieces) > 1 and all(p in self.known or _is_number(p) for p in pieces):
            return pieces
        return None

    def _splits_into_known(self, token: str) -> bool:
        return self.known_pieces(token) is not None

    @cached_property
    def _dictionary(self) -> frozenset[str]:
        return frozenset(thai_words()) | self.known

    def parts(self, token: str) -> list[str] | None:
        """The words a compound is made of (ความคิด into ความ, คิด), for a card's headword: split by
        the general dictionary together with the deck's entries, and never into the token itself,
        which `word_tokenize` returns whole because it is a word. Fewest parts first, then the
        most that are deck entries, then the shorter first part (as newmm breaks a tie). None for a
        word that doesn't split into two or more words of two letters or more."""
        n = len(token)
        if n < 4 or n > _MAX_COMPOUND or not all(_is_thai(ch) for ch in token):
            return None
        best: dict[int, tuple[int, int, list[str]] | None] = {n: (0, 0, [])}

        def solve(start: int) -> tuple[int, int, list[str]] | None:
            if start in best:
                return best[start]
            found: tuple[int, int, list[str]] | None = None
            for end in range(start + 2, n + 1):
                piece = token[start:end]
                if piece == token or piece not in self._dictionary:
                    continue
                rest = solve(end)
                if rest is None:
                    continue
                key = (rest[0] + 1, rest[1] - (piece in self.known))
                if found is None or key < found[:2]:
                    found = (key[0], key[1], [piece, *rest[2]])
            best[start] = found
            return found

        split = solve(0)
        return split[2] if split and len(split[2]) > 1 else None

    def entry_of(self, token: str) -> str | None:
        return token if token in self.known else None


def _join(text: str, spaced: bool) -> str:
    text = text.replace("*", "").replace("~", "")
    if not spaced:
        return _CONNECTIVE_GAP.sub(r"\1", " ".join(_BESIDE_BAR.sub("", text).split()))
    text = _SPACES.sub(" ", text.replace("|", " ")).strip()
    return _SPACE_AFTER_OPENING.sub("", _SPACE_BEFORE_CLOSING.sub("", text))


def parse_line(line: str, spaced: bool = False) -> tuple[str, list[str]]:
    """A model line (`ฉัน|ต้องการ|*น้ำ*`) as plain text plus its stretch words. Thai is written
    without spaces between words, so `|` is dropped, and a space only marks a clause break
    (`สวัสดี|ครับ ไป|ไหน`): kept as one space, unless it's beside a `|`. In a spaced language
    (`¿Qué|quieres|*tomar*?`) each `|` stands for a space, and punctuation stays on its word.
    A name is wrapped in tildes (`~มะลิ~|เป็น|สาว`); the tildes are dropped here (`segment_line`
    reads them)."""
    stretch = [_join(s, spaced).strip() for s in re.findall(r"\*([^*]+)\*", line)]
    return _join(line, spaced), [s for s in stretch if s]


_NAME = re.compile(r"~([^~]+)~")


def _name_key(name: str, spaced: bool) -> str:
    return name.casefold() if spaced else name


def text_names(lines: Iterable[str], spaced: bool) -> frozenset[str]:
    """The names a text's model lines mark anywhere, as `segment_line` takes them."""
    return frozenset(_name_key(n, spaced) for line in lines for n in line_names(line, spaced))


def _edge(char: str) -> bool:
    """Punctuation or a space at a word's edge («, », ", a comma), which a name never ends in."""
    return unicodedata.category(char)[0] in "PZ"


def _mark_unmarked(line: str, names: frozenset[str], lexicon: Checker) -> str:
    """`line` with each word the model wrote unmarked but spelled exactly like a name the text
    marks elsewhere wrapped in tildes, unless the deck has it as a word the learner knows (มะลิ,
    jasmine, beside a girl named มะลิ). The model forgets the tildes most often on a name inside a
    quotation (แม่ถาม «เจมส์หิวไหมคะ»), which then showed as an unknown word."""
    if not names:
        return line
    out: list[str] = []
    for token in re.split(r"([| ])", line):
        start, end = 0, len(token)
        while start < end and _edge(token[start]):
            start += 1
        while end > start and _edge(token[end - 1]):
            end -= 1
        word = token[start:end]
        if (
            word
            and "~" not in token
            and "*" not in token
            and _name_key(word, lexicon.spaced) in names
            and lexicon.status(word) != "known"
        ):
            token = f"{token[:start]}~{word}~{token[end:]}"
        out.append(token)
    return "".join(out)


def segment_line(line: str, lexicon: Checker, names: frozenset[str]) -> list[tuple[str, bool]]:
    """A model line's pieces as `lexicon.segment` splits its plain text, each with whether the
    model marked it as part of a name. The text is segmented in stretches cut at each name's edges,
    so the segmenter can't join a name to the word beside it when the two happen to spell a
    dictionary word (ข้าง + ต้น, "beside Ton", is not ข้างต้น, "aforementioned"). `names` is
    every name the whole text marks (`text_names`): a word the model left unmarked but wrote on its
    own and spelled exactly like one of them counts as that name too, unless the deck has it as a
    known word (`_mark_unmarked`). The pieces of one name (สม, ชาย) come back as a single piece."""
    line = _mark_unmarked(line, names, lexicon)
    plain, _ = parse_line(line, lexicon.spaced)
    spans: list[tuple[int, int]] = []
    unstarred = line.replace("*", "")
    for m in _NAME.finditer(unstarred):
        name = _join(m.group(1), lexicon.spaced).strip()
        if not name:
            continue
        before = len(_join(unstarred[: m.start()], lexicon.spaced))
        at = plain.find(name, max(0, before - 1))
        if at >= 0 and all(at >= e for _, e in spans):
            spans.append((at, at + len(name)))
    return _cut_at(plain, spans, lexicon)


def segment_names(text: str, lexicon: Checker, names: Iterable[str]) -> list[tuple[str, bool]]:
    """Plain text's pieces as `lexicon.segment` splits it, each with whether it's one of `names`, which are
    written here as they are in it. One the pieces already line up with is taken only there, so ฟ้า is a
    name in คุณฟ้า and not in ไฟฟ้า; one they don't is cut out wherever it's written."""
    edges = {0}
    for piece in lexicon.segment(text):
        edges.add(max(edges) + len(piece))
    spans: list[tuple[int, int]] = []
    for name in sorted({n for n in names if n}, key=len, reverse=True):
        found = [(m.start(), m.end()) for m in re.finditer(re.escape(name), text)]
        for start, end in [f for f in found if edges.issuperset(f)] or found:
            if all(end <= s or start >= e for s, e in spans):
                spans.append((start, end))
    return _cut_at(text, sorted(spans), lexicon)


def _cut_at(plain: str, spans: list[tuple[int, int]], lexicon: Checker) -> list[tuple[str, bool]]:
    """`plain` in pieces, each with whether it's a name, which `spans` says the places of, in order."""
    pieces: list[str] = []
    pos = 0
    for start, end in [*spans, (len(plain), len(plain))]:
        pieces += lexicon.segment(plain[pos:start]) if start > pos else []
        pieces += lexicon.segment(plain[start:end]) if end > start else []
        pos = end
    if "".join(pieces) != plain:  # a segmenter that drops text: no names, as before
        pieces, spans = lexicon.segment(plain), []
    out: list[tuple[str, bool]] = []
    last: int | None = None  # the span the previous piece was in, so a name stays one piece
    pos = 0
    for piece in pieces:
        end = pos + len(piece)
        span = next((i for i, (s, e) in enumerate(spans) if s <= pos and end <= e), None)
        if span is not None and span == last:
            out[-1] = (out[-1][0] + piece, True)
        else:
            out.append((piece, span is not None))
        last = span
        pos = end
    return out


def line_names(line: str, spaced: bool) -> list[str]:
    """The names a model line marks, as plain text."""
    names = (_join(m, spaced).strip() for m in _NAME.findall(line.replace("*", "")))
    return [n for n in names if n]


def check(lines: Iterable[str], lexicon: Checker) -> Coverage:
    lines = list(lines)
    names_here = text_names(lines, lexicon.spaced)
    tokens: list[Token] = []
    stretch: list[str] = []
    names: list[str] = []
    for line in lines:
        _, line_stretch = parse_line(line, lexicon.spaced)
        stretch.extend(line_stretch)
        names.extend(line_names(line, lexicon.spaced))
        tokens.extend(
            Token(piece, lexicon.status(piece))
            for piece, is_name in segment_line(line, lexicon, names_here)
            if _counts(piece) and not is_name
        )
    return Coverage(
        tokens=tuple(tokens),
        stretch_words=tuple(dict.fromkeys(stretch)),
        names=tuple(dict.fromkeys(names)),
    )


def is_word(token: str) -> bool:
    """False for spaces and punctuation, which are shown but never counted or tapped."""
    return _counts(token)


def _counts(token: str) -> bool:
    return bool(token.strip()) and not _NOT_A_WORD.match(token)


def _is_number(token: str) -> bool:
    return bool(_NUMBER.match(token))


# Longest headword `Lexicon.parts` splits: a longer string is a phrase, not a compound.
_MAX_COMPOUND = 24


def _is_thai(ch: str) -> bool:
    return "\u0e01" <= ch <= "\u0e4e"
