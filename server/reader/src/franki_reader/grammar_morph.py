"""Case and aspect in Russian and Polish (docs/grammar.md, "Case and aspect"), found with a
morphological analyzer rather than from endings: pymorphy3 for Russian, Morfeusz for Polish. Added
on 28 November 2026 at the owner's request, so Sentences can name these points too.

An analyzer lists every reading a word can have, out of context. A word is claimed only when every
reading agrees, so a false "you used the genitive" can't happen from the analysis alone:

- Case: every reading is a noun, adjective, pronoun, numeral or participle, and all are in the same
  case (книгу is accusative; собакой instrumental), or a preposition just before it allows only one
  of them (о сестре: prepositional, not dative; w szkole: locative). книги (genitive or nominative
  plural), mam (mama's genitive plural, or "I have") and an indeclinable кофе are left alone. The
  nominative and vocative aren't points.
- Aspect: every reading is a form of a verb, of one aspect, and not of быть / być (an auxiliary
  more than a choice). Imperfective counts only where the speaker chose it: a present tense (and a
  present participle or adverbial participle) is imperfective in every verb, so it isn't marked.
  A two-aspect verb (использовать) has readings of both and is left alone.

Each analyzer is loaded the first time a line in its language is checked (about 27 MB for Russian,
47 MB for Polish), so a server that never checks one doesn't pay for it. Morfeusz has no ARM Linux
build: where it isn't installed, Polish case and aspect find nothing, rather than stop the server.
The Polish forms the course teaches early (the present, the imperative, the vocative, the plural,
numbers, the comparative and superlative) are read from the same analysis, near the end, and so
are Russian's (this is, the present, the plural, numbers, there is no, this and that).

`FINDERS` is each point's finder by id, joined to the catalog by grammar.py, as grammar_europe.py's.
"""

from collections.abc import Callable
from functools import cache
from typing import Any

Span = tuple[int, int]
Finder = Callable[[list[str]], list[Span]]


def _each(test: Callable[[str], bool]) -> Finder:
    return lambda ws: [(i, i + 1) for i, w in enumerate(ws) if test(w)]


# ==== Russian ====


@cache
def _ru_analyzer() -> Any:
    import pymorphy3  # type: ignore[import-untyped]  # loaded on the first Russian line

    return pymorphy3.MorphAnalyzer()


_RU_NOMINAL = frozenset({"NOUN", "ADJF", "NPRO", "NUMR", "PRTF"})
_RU_VERBAL = frozenset({"VERB", "INFN", "PRTF", "PRTS", "GRND"})
# pymorphy's second genitive (чаю), second locative (в лесу) and second accusative count as theirs.
_RU_CASES = {
    "nomn": "nominative",
    "voct": "vocative",
    "gent": "genitive",
    "gen1": "genitive",
    "gen2": "genitive",
    "datv": "dative",
    "accs": "accusative",
    "acc2": "accusative",
    "ablt": "instrumental",
    "loct": "prepositional",
    "loc1": "prepositional",
    "loc2": "prepositional",
}


@cache
def ru_cases(word: str) -> frozenset[str] | None:
    """Every case the word's readings are in, or None when a reading isn't a declined word."""
    cases = set()
    for p in _ru_analyzer().parse(word):
        if not p.is_known or p.tag.POS not in _RU_NOMINAL or "Fixd" in p.tag:
            return None
        case = _RU_CASES.get(str(p.tag.case))
        if case is None:
            return None
        cases.add(case)
    return frozenset(cases) or None


@cache
def ru_modifier(word: str) -> bool:
    """An adjective or participle in every reading (моём, большом), which can stand between a
    preposition and its noun."""
    parses = _ru_analyzer().parse(word)
    return bool(parses) and all(p.is_known and p.tag.POS in ("ADJF", "PRTF") for p in parses)


@cache
def ru_aspect(word: str) -> str | None:
    """ "perfective" or "imperfective" when every reading is a verb form of that aspect, the
    imperfective only outside the present tense; else None."""
    parses = _ru_analyzer().parse(word)
    aspects = set()
    for p in parses:
        if not p.is_known or p.tag.POS not in _RU_VERBAL or p.normal_form == "быть":
            return None
        if p.tag.aspect not in ("perf", "impf"):
            return None
        if p.tag.aspect == "impf" and p.tag.tense == "pres":
            return None
        aspects.add("perfective" if p.tag.aspect == "perf" else "imperfective")
    return aspects.pop() if len(aspects) == 1 else None


# ==== Polish ====


@cache
def _pl_analyzer() -> Any:
    try:
        import morfeusz2  # type: ignore[import-not-found,import-untyped,unused-ignore]  # not on ARM Linux
    except ImportError:
        return None
    return morfeusz2.Morfeusz()


_PL_NOMINAL = frozenset(
    {"subst", "depr", "adj", "ppron12", "ppron3", "siebie", "num", "numcol", "pact", "ppas"}
)
_PL_CASES = {
    "nom": "nominative",
    "voc": "vocative",
    "gen": "genitive",
    "dat": "dative",
    "acc": "accusative",
    "inst": "instrumental",
    "loc": "locative",
}
# Verb forms that carry an aspect. Not ger (czytanie, a noun) or the aglt of przeczytał-em.
_PL_VERBAL = frozenset(
    {"fin", "bedzie", "praet", "impt", "imps", "inf", "pcon", "pant", "pact", "ppas", "winien"}
)
# Imperfective in every verb that has them: the present (fin of an imperfective verb), its
# participle and its adverbial participle.
_PL_PRESENT = frozenset({"fin", "pact", "pcon"})
# Pieces Morfeusz splits off a word that say nothing about its case or aspect: the person ending
# of przeczytał-em and the by of zrobił-by-m.
_PL_CLITICS = frozenset({"aglt"})


def _pl_readings(word: str) -> list[tuple[str, list[str]]] | None:
    """Each reading of the word as (lemma, tag fields), the clitics left out; None when Morfeusz
    isn't installed or doesn't know the word."""
    analyzer = _pl_analyzer()
    if analyzer is None:
        return None
    out: list[tuple[str, list[str]]] = []
    for start, _end, (_orth, lemma, tag, *_rest) in analyzer.analyse(word):
        fields = str(tag).split(":")
        if fields[0] == "ign":
            return None
        if fields[0] in _PL_CLITICS or (start > 0 and str(lemma).split(":")[0] == "by"):
            continue
        out.append((str(lemma).split(":")[0], fields))
    return out or None


@cache
def pl_cases(word: str) -> frozenset[str] | None:
    """Every case the word's readings are in, or None when a reading isn't a declined word."""
    readings = _pl_readings(word)
    if readings is None:
        return None
    cases: set[str] = set()
    for _lemma, fields in readings:
        if fields[0] not in _PL_NOMINAL:
            return None
        found = [c for f in fields[1:] for c in f.split(".") if c in _PL_CASES]
        if not found:
            return None
        cases.update(_PL_CASES[c] for c in found)
    return frozenset(cases) or None


@cache
def pl_modifier(word: str) -> bool:
    """An adjective or participle in every reading (moim, dużym), which can stand between a
    preposition and its noun."""
    readings = _pl_readings(word)
    return readings is not None and all(f[0] in ("adj", "pact", "ppas") for _l, f in readings)


@cache
def pl_aspect(word: str) -> str | None:
    """ "perfective" or "imperfective" when every reading is a verb form of that aspect, the
    imperfective only outside the present tense; else None."""
    readings = _pl_readings(word)
    if readings is None:
        return None
    aspects = set()
    for lemma, fields in readings:
        if fields[0] not in _PL_VERBAL or lemma == "być":
            return None
        found = {a for f in fields[1:] for a in f.split(".") if a in ("perf", "imperf")}
        if len(found) != 1:
            return None
        if found == {"imperf"} and fields[0] in _PL_PRESENT:
            return None
        aspects.add("perfective" if found == {"perf"} else "imperfective")
    return aspects.pop() if len(aspects) == 1 else None


# ==== The points ====

_GEN, _DAT, _ACC, _INS, _LOC = "genitive", "dative", "accusative", "instrumental", "locative"
_PREP = "prepositional"

# The cases each preposition can take, so a word after one that could be several (сестре, dative
# or prepositional; szkole, dative or locative) is read as the one the preposition allows.
_RU_AFTER: dict[str, frozenset[str]] = {
    **dict.fromkeys(("о", "об", "обо", "в", "во", "на"), frozenset({_ACC, _PREP})),
    "при": frozenset({_PREP}),
    **dict.fromkeys(("к", "ко"), frozenset({_DAT})),
    "по": frozenset({_DAT, _ACC, _PREP}),
    **dict.fromkeys(
        ("у", "без", "для", "из", "изо", "от", "ото", "до", "около", "после", "кроме"),
        frozenset({_GEN}),
    ),
    **dict.fromkeys(("с", "со"), frozenset({_GEN, _INS, _ACC})),
    **dict.fromkeys(("за", "под", "подо"), frozenset({_ACC, _INS})),
    **dict.fromkeys(("над", "надо", "перед", "передо"), frozenset({_INS})),
    "между": frozenset({_INS, _GEN}),
    **dict.fromkeys(("через", "про", "сквозь"), frozenset({_ACC})),
}
_PL_AFTER: dict[str, frozenset[str]] = {
    **dict.fromkeys(("o", "w", "we", "na"), frozenset({_ACC, _LOC})),
    "przy": frozenset({_LOC}),
    "po": frozenset({_LOC, _ACC, _DAT}),
    **dict.fromkeys(
        ("do", "od", "ode", "bez", "beze", "dla", "u", "obok", "koło", "podczas", "zamiast"),
        frozenset({_GEN}),
    ),
    **dict.fromkeys(("z", "ze"), frozenset({_GEN, _INS, _ACC})),
    **dict.fromkeys(("ku", "dzięki", "przeciw", "przeciwko"), frozenset({_DAT})),
    "za": frozenset({_ACC, _INS, _GEN}),
    **dict.fromkeys(
        ("pod", "nad", "przed", "między", "pode", "nade", "przede"), frozenset({_ACC, _INS})
    ),
    **dict.fromkeys(("przez", "przeze"), frozenset({_ACC})),
}


def _case_of(
    ws: list[str],
    i: int,
    cases_of: Callable[[str], frozenset[str] | None],
    modifier: Callable[[str], bool],
    after: dict[str, frozenset[str]],
) -> str | None:
    """The word's case: the one its readings share, or, after a preposition (right before it, or
    before one adjective, as in в моём доме), the one of them the preposition allows. A line's
    punctuation is gone by now, so only an adjective may come between: a noun there may end a
    sentence (в парке. Дом...)."""
    cases = cases_of(ws[i])
    if cases is None:
        return None
    if i >= 1 and ws[i - 1] in after:
        cases = cases & after[ws[i - 1]]
    elif i >= 2 and ws[i - 2] in after and modifier(ws[i - 1]):
        cases = cases & after[ws[i - 2]]
    return next(iter(cases)) if len(cases) == 1 else None


def _case(
    cases_of: Callable[[str], frozenset[str] | None],
    modifier: Callable[[str], bool],
    after: dict[str, frozenset[str]],
    case: str,
) -> Finder:
    return lambda ws: [
        (i, i + 1) for i in range(len(ws)) if _case_of(ws, i, cases_of, modifier, after) == case
    ]


def _negated_genitive(
    cases_of: Callable[[str], frozenset[str] | None],
    modifier: Callable[[str], bool],
    after: dict[str, frozenset[str]],
) -> Finder:
    """nie, its verb, and the word after the verb that can be in the genitive, or the one after an
    adjective there (nie mam czasu, nie piję zimnej wody): the object a negated verb puts in the
    genitive. Not a word whose case a preposition chooses (nie idę do sklepu)."""

    def find(ws: list[str]) -> list[Span]:
        out: list[Span] = []
        for i, w in enumerate(ws):
            if w != "nie" or i + 2 >= len(ws) or ws[i + 2] in after:
                continue
            # Past an adjective to its noun, so the span takes the whole phrase.
            j = i + 3 if i + 3 < len(ws) and modifier(ws[i + 2]) else i + 2
            if _GEN in (cases_of(ws[j]) or ()):
                out.append((i, j + 1))
        return out

    return find


def _aspect(of: Callable[[str], str | None], aspect: str) -> Finder:
    return _each(lambda w: of(w) == aspect)


# ==== Polish forms (added 5 December 2026 with the goal-led Polish course) ====
# Each claims a word only when every reading agrees, as the cases do; the exceptions below say where
# the words around it settle what its readings leave open.

# mieć's present: mam is also mama's genitive plural, and macie mata's locative, but "I have" is the
# reading a learner meets first by far.
_PL_MIEC = frozenset({"mam", "masz", "ma", "mamy", "macie", "mają"})


@cache
def pl_present(word: str) -> bool:
    """A present tense in every reading: an imperfective verb's fin (robię, mieszkasz). A
    perfective one's fin is a future (zrobię), so it isn't one."""
    if word in _PL_MIEC:
        return True
    readings = _pl_readings(word)
    return readings is not None and all(f[0] == "fin" and "imperf" in f[1:] for _l, f in readings)


def _pl_reading_kinds(word: str) -> set[str] | None:
    readings = _pl_readings(word)
    return None if readings is None else {f[0] for _l, f in readings}


# Where a command starts its clause: the line's start, after nie (Nie mów!) or proszę.
_PL_BEFORE_COMMAND = frozenset({"nie", "proszę"})


def _pl_imperative(ws: list[str]) -> list[Span]:
    """Every reading an imperative (idź, dodaj), or an imperative and a noun where the word opens
    its clause: pokrój is also a noun (a cut), mów mowa's genitive plural."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        kinds = _pl_reading_kinds(w)
        if kinds is None or "impt" not in kinds:
            continue
        opens = i == 0 or ws[i - 1] in _PL_BEFORE_COMMAND
        if kinds == {"impt"} or (opens and kinds <= {"impt", "subst"}):
            out.append((i, i + 1))
    return out


@cache
def pl_vocative(word: str) -> bool:
    """Every reading a vocative (mamo, Kasiu): panie, also pani's plural, is left alone."""
    readings = _pl_readings(word)
    return readings is not None and all(
        f[0] in _PL_NOMINAL and len(f) > 2 and f[2].split(".") == ["voc"] for _l, f in readings
    )


def _pl_plural_reading(fields: list[str]) -> bool:
    return fields[0] in ("subst", "depr") and len(fields) > 1 and fields[1] == "pl"


# Words that leave only a plural after them: a noun that could be singular (książki, a genitive
# too) is plural after these (To są książki, te okna, dwa koty).
_PL_BEFORE_PLURAL = frozenset(
    {"są", "te", "tamte", "wszystkie", "dwa", "dwie", "trzy", "cztery", "oba", "obie"}
)


def _pl_plural(ws: list[str]) -> list[Span]:
    """A noun whose every reading is plural (domy, dzieci), or one with a plural reading after a
    word that allows only a plural."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        readings = _pl_readings(w)
        if readings is None or any(f[0] not in _PL_NOMINAL for _l, f in readings):
            continue
        plural = [_pl_plural_reading(f) for _l, f in readings]
        if all(plural) or (any(plural) and i > 0 and ws[i - 1] in _PL_BEFORE_PLURAL):
            out.append((i, i + 1))
    return out


_PL_NUMERALS = frozenset(
    w
    for line in (
        "dwa dwie dwóch dwom dwóm dwoma trzy trzech trzem trzema cztery czterech czterem czterema",
        "pięć pięciu sześć sześciu siedem siedmiu osiem ośmiu dziewięć dziewięciu dziesięć",
        "dziesięciu jedenaście dwanaście trzynaście czternaście piętnaście szesnaście",
        "siedemnaście osiemnaście dziewiętnaście dwadzieścia trzydzieści czterdzieści",
        "pięćdziesiąt sto dwieście tysiąc",
    )
    for w in line.split()
)


def _pl_noun(word: str) -> bool:
    readings = _pl_readings(word)
    return readings is not None and any(f[0] in ("subst", "depr") for _l, f in readings)


def _pl_numbers(ws: list[str]) -> list[Span]:
    """A number and the noun it counts, an adjective allowed between (dwa jabłka, pięć dużych
    jajek): the number decides the noun's case and number."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        if w not in _PL_NUMERALS or i + 1 >= len(ws):
            continue
        j = i + 2 if i + 2 < len(ws) and pl_modifier(ws[i + 1]) else i + 1
        if _pl_noun(ws[j]):
            out.append((i, j + 1))
    return out


def _pl_degree(degree: str, words: frozenset[str]) -> Finder:
    """An adjective or adverb whose every reading is of that degree (wyższy, lepiej; najlepszy),
    or a word that makes one (bardziej, niż; najbardziej)."""

    def test(word: str) -> bool:
        if word in words:
            return True
        readings = _pl_readings(word)
        return readings is not None and all(degree in f[1:] for _l, f in readings)

    return _each(test)


# ==== Russian forms (added 25 December 2026 with the Russian course) ====


def _ru_parses(word: str) -> list[Any]:
    """The word's readings, or none when pymorphy only guessed at it."""
    parses = _ru_analyzer().parse(word)
    return list(parses) if all(p.is_known for p in parses) else []


@cache
def ru_present(word: str) -> bool:
    """A present tense in every reading (читаю, живут). A perfective verb's same endings are its
    future (прочитаю). есть, "there is", is быть's present and not a choice."""
    parses = _ru_parses(word)
    return bool(parses) and all(
        p.tag.POS == "VERB" and p.tag.tense == "pres" and p.normal_form != "быть" for p in parses
    )


def _ru_nominative(word: str) -> bool:
    """Any reading a noun, name or pronoun in the nominative."""
    return any(p.tag.POS in ("NOUN", "NPRO") and p.tag.case == "nomn" for p in _ru_parses(word))


def _ru_agrees(word: str) -> bool:
    """Any reading an adjective or possessive: моя is also a verbal adverb of мыть, to wash."""
    return any(p.tag.POS == "ADJF" for p in _ru_parses(word))


def _ru_neuter(word: str) -> bool:
    """Neuter in every singular reading: кофе, masculine too, isn't."""
    singular = [p for p in _ru_parses(word) if p.tag.POS == "NOUN" and p.tag.number == "sing"]
    return bool(singular) and all(p.tag.gender == "neut" for p in singular)


def _ru_to_be(ws: list[str]) -> list[Span]:
    """это and what it says something is, an adjective or a possessive allowed between (Это мой
    брат). Before a neuter noun это is as often "this" (это окно), so that isn't one, unless не
    comes between (Это не окно)."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        if w != "это" or i + 1 >= len(ws):
            continue
        negated = ws[i + 1] == "не"
        j = i + 2 if negated else i + 1
        if j + 1 < len(ws) and _ru_agrees(ws[j]):
            j += 1
        if j < len(ws) and _ru_nominative(ws[j]) and (negated or not _ru_neuter(ws[j])):
            out.append((i, i + 1))
    return out


_RU_THIS = frozenset(
    w
    for line in (
        "этот эта эту этого этой этому этим этих этими этом эти",
        "тот та ту того той тому тем тех теми те",
    )
    for w in line.split()
)


def _ru_demonstratives(ws: list[str]) -> list[Span]:
    """A form of этот or тот before its noun, an adjective allowed between. Not это, as often "this
    is", nor one with no noun, which has other work (после того, тем более)."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        if w not in _RU_THIS or i + 1 >= len(ws):
            continue
        j = i + 2 if i + 2 < len(ws) and ru_modifier(ws[i + 1]) else i + 1
        if any(p.tag.POS == "NOUN" for p in _ru_parses(ws[j])):
            out.append((i, i + 1))
    return out


# Words that leave only a plural after them, so a noun that could be a singular genitive (книги) is
# a plural there.
_RU_BEFORE_PLURAL = frozenset(
    {"эти", "те", "все", "мои", "твои", "наши", "ваши", "какие", "другие"}
)


def _ru_plural(ws: list[str]) -> list[Span]:
    """A noun whose every reading is plural (столы, друзья), or one with a plural reading after a
    word that allows only a plural."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        parses = _ru_parses(w)
        if not parses or any(p.tag.POS != "NOUN" for p in parses):
            continue
        plural = [p.tag.number == "plur" for p in parses]
        if all(plural) or (any(plural) and i > 0 and ws[i - 1] in _RU_BEFORE_PLURAL):
            out.append((i, i + 1))
    return out


_RU_NUMERALS = frozenset(
    w
    for line in (
        "два две двух три трёх трех четыре четырёх четырех пять пяти шесть шести семь семи восемь",
        "восьми девять девяти десять десяти одиннадцать двенадцать тринадцать четырнадцать",
        "пятнадцать шестнадцать семнадцать восемнадцать девятнадцать двадцать тридцать сорок",
        "пятьдесят шестьдесят семьдесят восемьдесят девяносто сто двести триста тысяча",
    )
    for w in line.split()
)


def _ru_counted(ws: list[str], i: int) -> int | None:
    """Where the noun just after `i` is, an adjective allowed between, when it can be a genitive."""
    if i + 1 >= len(ws):
        return None
    j = i + 2 if i + 2 < len(ws) and ru_modifier(ws[i + 1]) else i + 1
    genitive = any(
        p.tag.POS == "NOUN" and _RU_CASES.get(str(p.tag.case)) == _GEN for p in _ru_parses(ws[j])
    )
    return j if genitive else None


def _ru_numbers(ws: list[str]) -> list[Span]:
    """A number and the noun it counts, which the number puts in the genitive (два билета)."""
    return [
        (i, j + 1)
        for i, w in enumerate(ws)
        if w in _RU_NUMERALS and (j := _ru_counted(ws, i)) is not None
    ]


def _ru_there_isnt(ws: list[str]) -> list[Span]:
    """нет and what there is none of (нет времени). On its own, or before a sentence of its own, it
    is "no"."""
    return [
        (i, j + 1) for i, w in enumerate(ws) if w == "нет" and (j := _ru_counted(ws, i)) is not None
    ]


FINDERS: dict[str, Finder] = {
    "ru.genitive": _case(ru_cases, ru_modifier, _RU_AFTER, _GEN),
    "ru.dative": _case(ru_cases, ru_modifier, _RU_AFTER, _DAT),
    "ru.accusative": _case(ru_cases, ru_modifier, _RU_AFTER, _ACC),
    "ru.instrumental": _case(ru_cases, ru_modifier, _RU_AFTER, _INS),
    "ru.prepositional": _case(ru_cases, ru_modifier, _RU_AFTER, _PREP),
    "ru.perfective": _aspect(ru_aspect, "perfective"),
    "ru.imperfective": _aspect(ru_aspect, "imperfective"),
    "ru.present": _each(ru_present),
    "ru.to_be": _ru_to_be,
    "ru.demonstratives": _ru_demonstratives,
    "ru.plural": _ru_plural,
    "ru.numbers": _ru_numbers,
    "ru.there_isnt": _ru_there_isnt,
    "pl.genitive": _case(pl_cases, pl_modifier, _PL_AFTER, _GEN),
    "pl.negation": _negated_genitive(pl_cases, pl_modifier, _PL_AFTER),
    "pl.dative": _case(pl_cases, pl_modifier, _PL_AFTER, _DAT),
    "pl.accusative": _case(pl_cases, pl_modifier, _PL_AFTER, _ACC),
    "pl.instrumental": _case(pl_cases, pl_modifier, _PL_AFTER, _INS),
    "pl.locative": _case(pl_cases, pl_modifier, _PL_AFTER, _LOC),
    "pl.perfective": _aspect(pl_aspect, "perfective"),
    "pl.imperfective": _aspect(pl_aspect, "imperfective"),
    "pl.present": _each(pl_present),
    "pl.imperative": _pl_imperative,
    "pl.vocative": _each(pl_vocative),
    "pl.plural": _pl_plural,
    "pl.numbers": _pl_numbers,
    "pl.comparative": _pl_degree("com", frozenset({"bardziej", "mniej", "niż"})),
    "pl.superlative": _pl_degree("sup", frozenset({"najbardziej", "najmniej"})),
}
