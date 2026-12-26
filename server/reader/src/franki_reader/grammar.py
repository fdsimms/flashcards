"""Grammar points the owner can practice or avoid (docs/read-and-listen/architecture.md, Grammar). A practiced point
is asked for 2 or 3 times in each text; an avoided one is asked to be left out. Like coverage, the
server checks the draft rather than trusting the model, and a miss goes back for revision.

The points themselves (id, language, name, note, and the Forms groups the app links them to) are
in grammar_points.json, which the app bundles too (docs/grammar.md). Each point has a finder here:
given a line's words, it returns the spans that use the point.

- Thai points are words (เคย, กำลัง, ที่สุด) or short runs of them (ก็ได้), matched on the
  checker's segmentation, in grammar_thai.py.
- Spanish's are small words (al, este, porque) and verb forms, in grammar_spanish.py. A verb form
  is found from its ending with simplemma confirming the word is a form of a verb, plus lists of
  irregular forms. This is close but not perfect: forms shared
  with another tense aren't counted (hablamos is "we speak" and "we spoke", so it counts as
  neither), and a rare irregular form can be missed.
- German, French, Russian, Greek, Polish and Norwegian are found the same way, in
  grammar_europe.py, with the small words of French's course in grammar_french.py, and German's,
  Greek's and Norwegian's points beside their tenses and cases in grammar_german.py,
  grammar_greek.py and grammar_norwegian.py.
- Case and aspect: German's and Greek's from the articles and pronouns that show a case
  (grammar_europe.py); Russian's and Polish's from a morphological analyzer, claimed only when
  every reading of a word agrees (grammar_morph.py).
- Japanese points are found from Sudachi's morphemes (the auxiliary ます, the volitional form), in
  grammar_japanese.py.
"""

import json
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal, cast, get_args

from franki_reader import (
    grammar_europe,
    grammar_french,
    grammar_german,
    grammar_greek,
    grammar_japanese,
    grammar_morph,
    grammar_norwegian,
    grammar_spanish,
    grammar_thai,
)
from franki_reader.coverage import Checker, is_word, parse_line
from franki_reader.languages import Code

Span = tuple[int, int]  # word indices, end exclusive
Finder = Callable[[list[str]], list[Span]]

PRACTICE_USES = 2  # a practiced point appears at least this many times
MAX_PRACTICE = 2  # points practiced at once, so texts stay natural
UNSET_USES = 2  # uses of points the owner hasn't marked, in all, before a draft goes back
# The range the Grammar dial moves that between (difficulty.py): 1 use up to 4.
MIN_UNSET_USES = 1
MAX_UNSET_USES = 4


@dataclass(frozen=True)
class Point:
    id: str
    language: Code
    name: str
    note: str  # what it does, in a few words, with no example in it
    example: str  # examples of it, shown apart from the note
    find: Finder
    related: tuple[str, ...] = ()  # points to compare it with, from the catalog (drills.py)
    # Read as Know it until the owner chooses (the catalog's `known`): grammar in nearly every line,
    # like Japanese's ます and past, which the cap on points not set would keep out of texts.
    known: bool = False
    # Where the point comes in its language's order of difficulty, 1 the easiest (the catalog's
    # `level`): the Grammar dial suggests the lowest one not yet learned.
    level: int = 0
    # The JLPT level the point is taught at, 5 for N5 up to 1 for N1 (the catalog's `jlpt`), or 0
    # for a language with none. The Grammar screen's "I know through N_" sets points by it.
    jlpt: int = 0
    # The point's name is the word itself (the catalog's `word_named`: all of Thai's, Greek's θα,
    # Japanese's ている): tapping the point gives its answer away, so a drill never asks which point
    # a line uses and sets its gap questions against its related word_named points (drills.py).
    word_named: bool = False
    # How it works, in the catalog's markdown-ish format (`**word**` for the language's words), for
    # a grammar lesson's request (grammar_lessons.py); the app shows its own bundled copy.
    explanation: str = ""
    # Written by Claude when the catalog ran out (written_points.py), not part of the catalog: its
    # finder comes from a spec, and the app labels it.
    written: bool = False


def words(plain: str, lexicon: Checker) -> list[str]:
    """A parsed line's words, in order, as the finders see them: Thai as segmented; a spaced
    language as the checker splits it (French l'homme as l', homme), lowercased, with a deck
    phrase's words separate here. A sentence's last word in Japanese knows that it is
    (grammar_japanese.LastWord), or 読む。猫が would read as "a cat that reads"."""
    tokens = lexicon.segment(plain)
    if lexicon.spaced:
        return [w.lower() for t in tokens if is_word(t) for w in t.split()]
    return grammar_japanese.with_ends(tokens, is_word)


def count_words(token: str, spaced: bool) -> int:
    """How many of `words`' words a rendered token covers: a deck phrase covers several."""
    return len(token.split()) if spaced else 1


def find_in_lines(
    lines: list[str], lexicon: Checker, point_ids: tuple[str, ...]
) -> dict[str, list[str]]:
    """For each point, what it matched across the lines (model lines with `|` and asterisks), as
    the words of each match joined: {"es.pluperfect": ["había comido", "habían visto"]}."""
    found: dict[str, list[str]] = {pid: [] for pid in point_ids}
    for line in lines:
        plain, _ = parse_line(line, lexicon.spaced)
        ws = words(plain, lexicon)
        joiner = " " if lexicon.spaced else ""
        for pid in point_ids:
            found[pid] += [joiner.join(ws[a:b]) for a, b in POINTS[pid].find(ws)]
    return found


def points_in(line: str, lexicon: Checker, language: Code) -> list[Point]:
    """The language's points a model line (`|` and asterisks) uses, in the catalog's order, for
    Explain's "Grammar in this line" (docs/grammar.md, step 3)."""
    found = find_in_lines([line], lexicon, tuple(p.id for p in points_for(language)))
    return [POINTS[pid] for pid, matches in found.items() if matches]


def marks(plain: str, lexicon: Checker, point_ids: tuple[str, ...]) -> dict[int, str]:
    """Which words of a line (by index in `words`) belong to which point, for the reader."""
    out: dict[int, str] = {}
    ws = words(plain, lexicon)
    for pid in point_ids:
        if pid not in POINTS:
            continue  # a point a text was written with that has since been removed
        for a, b in POINTS[pid].find(ws):
            for i in range(a, b):
                out.setdefault(i, pid)
    return out


# ==== The points ====

# Each point's finder, by id. Its name, note and the rest are in grammar_points.json.

_FINDERS: dict[str, Finder] = {}

# Spanish (grammar_spanish.py).
_FINDERS.update(grammar_spanish.FINDERS)
# Thai (grammar_thai.py).
_FINDERS.update(grammar_thai.FINDERS)
# German, French, Russian, Greek, Polish and Norwegian (grammar_europe.py).
_FINDERS.update(grammar_europe.FINDERS)
# The rest of French's (grammar_french.py): the small words its course teaches.
_FINDERS.update(grammar_french.FINDERS)
# German's small words, verbs that split, commands and the rest (grammar_german.py).
_FINDERS.update(grammar_german.FINDERS)
# Greek's, beside its cases, να and the perfects (grammar_greek.py).
_FINDERS.update(grammar_greek.FINDERS)
# Norwegian's small words, word order, endings and the rest (grammar_norwegian.py).
_FINDERS.update(grammar_norwegian.FINDERS)
_FINDERS.update(grammar_japanese.FINDERS)
# Case and aspect in Russian and Polish, from a morphological analyzer (grammar_morph.py).
_FINDERS.update(grammar_morph.FINDERS)

CATALOG = Path(__file__).with_name("grammar_points.json")


def _load(catalog: Path, finders: dict[str, Finder]) -> tuple[Point, ...]:
    """The catalog's points, in its order, each with its finder. A point without a finder, a finder
    without a point, or a language Read & Listen doesn't have stops the server at startup rather
    than leaving a point that can be chosen and then never found."""
    entries = json.loads(catalog.read_text(encoding="utf-8"))["points"]
    ids = [e["id"] for e in entries]
    problems = [f"{pid} is listed twice" for pid in sorted({i for i in ids if ids.count(i) > 1})]
    problems += [f"{pid} has no finder" for pid in ids if pid not in finders]
    problems += [
        f"{pid} has a finder but isn't in the catalog" for pid in finders if pid not in ids
    ]
    problems += [f"{e['id']} has no level" for e in entries if not isinstance(e.get("level"), int)]
    problems += [
        f"{e['id']} has a JLPT level that isn't 1 to 5"
        for e in entries
        if "jlpt" in e and (not isinstance(e["jlpt"], int) or not 1 <= e["jlpt"] <= 5)
    ]
    problems += [
        f"{e['id']} has a word_named that isn't true or false"
        for e in entries
        if "word_named" in e and not isinstance(e["word_named"], bool)
    ]
    problems += [
        f"{e['id']} is in {e['language']}, which isn't a language here"
        for e in entries
        if e["language"] not in get_args(Code)
    ]
    if problems:
        raise ValueError(f"{catalog.name}: " + "; ".join(problems))
    return tuple(
        Point(
            e["id"],
            cast(Code, e["language"]),
            e["name"],
            e["note"],
            e["example"],
            finders[e["id"]],
            tuple(e.get("related", ())),
            bool(e.get("known", False)),
            int(e["level"]),
            int(e.get("jlpt", 0)),
            e.get("word_named", False),
            str(e.get("explanation", "")),
        )
        for e in entries
    )


_ALL: list[Point] = list(_load(CATALOG, _FINDERS))

POINTS: dict[str, Point] = {p.id: p for p in _ALL}


# ==== Points Claude wrote ====


@dataclass(frozen=True)
class FinderSpec:
    """A finder described as data, for a point Claude wrote (written_points.py): the point's marker
    words or phrases, and the neighbors that rule a match out, the shape `_thai` gives every Thai
    point here. `not_these`: words that merely start with a marker (Thai). `not_before` and
    `not_after`: a word right after or before the marker that means it's another sense.
    `not_first`: never the line's first word."""

    markers: tuple[str, ...]
    not_these: tuple[str, ...] = ()
    not_before: tuple[str, ...] = ()
    not_after: tuple[str, ...] = ()
    not_first: bool = False


# Languages whose points can be found from marker words alone; Japanese's finders need Sudachi's
# morphemes, so Claude doesn't write points for it.
SPEC_LANGUAGES: frozenset[Code] = frozenset({"th", "es", "de", "fr", "ru", "el", "pl", "nb", "en"})


def finder_from_spec(language: Code, spec: FinderSpec) -> Finder:
    """The finder a spec describes. Thai uses `grammar_thai._thai`, as the catalog's Thai points do; a spaced
    language matches each marker's words in a row, lowercased as `words` gives them."""
    if language == "th":
        thai = [
            grammar_thai._thai(
                m,
                *spec.not_these,
                not_first=spec.not_first,
                not_before=spec.not_before,
                not_after=spec.not_after,
            )
            for m in spec.markers
        ]
        return lambda ws: sorted({span for f in thai for span in f(ws)})
    phrases = [tuple(m.lower().split()) for m in spec.markers if m.split()]
    before = {w.lower() for w in spec.not_before}
    after = {w.lower() for w in spec.not_after}

    def find(ws: list[str]) -> list[Span]:
        out: set[Span] = set()
        for phrase in phrases:
            n = len(phrase)
            for i in range(len(ws) - n + 1):
                if tuple(ws[i : i + n]) != phrase:
                    continue
                if (
                    (spec.not_first and i == 0)
                    or (i + n < len(ws) and ws[i + n] in before)
                    or (i > 0 and ws[i - 1] in after)
                ):
                    continue
                out.add((i, i + n))
        return sorted(out)

    return find


def written_point(point_id: str, language: Code, data: Mapping[str, Any]) -> Point:
    """A point Claude wrote, from what store.written_points keeps."""
    spec = data["spec"]
    return Point(
        point_id,
        language,
        str(data["name"]),
        str(data["note"]),
        str(data["example"]),
        finder_from_spec(
            language,
            FinderSpec(
                tuple(spec.get("markers", ())),
                tuple(spec.get("not_these", ())),
                tuple(spec.get("not_before", ())),
                tuple(spec.get("not_after", ())),
                bool(spec.get("not_first", False)),
            ),
        ),
        tuple(data.get("related", ())),
        False,
        int(data["level"]),
        0,
        bool(data.get("word_named", False)),
        str(data.get("explanation", "")),
        True,
    )


def register(point: Point) -> None:
    """Adds a point Claude wrote beside the catalog's (or replaces one with its id), so it can be
    chosen, found, drilled and rotated like any other until the server stops."""
    POINTS[point.id] = point
    _ALL[:] = [p for p in _ALL if p.id != point.id] + [point]


def unregister(point_id: str) -> None:
    """Takes a point Claude wrote back out (a test's cleanup); the catalog's are never removed."""
    POINTS.pop(point_id, None)
    _ALL[:] = [p for p in _ALL if p.id != point_id]


def points_for(language: Code) -> list[Point]:
    return [p for p in _ALL if p.language == language]


def level_choices(
    language: Code, through: int, choices: Mapping[str, str]
) -> dict[str, Literal["avoid", "normal"]]:
    """The choices "I know Japanese grammar through N_" sets (`through` is 5 for N5 up to 1 for N1):
    each point of the language with a JLPT level at or below it (a level number at or above
    `through`) becomes Know it unless it's practiced, and each above it becomes Don't know it,
    practiced or not, since practicing grammar you've said you don't know contradicts itself. A
    point with no level is left alone."""
    out: dict[str, Literal["avoid", "normal"]] = {}
    for p in points_for(language):
        if not p.jlpt:
            continue
        if p.jlpt < through:
            out[p.id] = "avoid"
        elif choices.get(p.id) != "practice":
            out[p.id] = "normal"
    return out


def next_to_learn(language: Code, choices: Mapping[str, str]) -> Point | None:
    """The language's easiest point the owner isn't practicing or doesn't already know: one not set
    or set to Don't know it. What the Grammar dial suggests to practice."""
    left = [p for p in points_for(language) if choices.get(p.id, "unset") in ("unset", "avoid")]
    return min(left, key=lambda p: p.level, default=None)
