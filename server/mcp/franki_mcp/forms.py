"""
Filling the Omnilanguage note type's Forms field, which Franki's forms practice reads: a verb's
conjugations, in a language with noun tables (`Language.noun_tables`) a noun's cases (Norwegian's
definite and plurals), and in one with adjective tables (`Language.adjective_tables`) an adjective's
forms by case, gender and number, which Franki's adjective drills put with a noun.

A word's forms come from UniMorph (unimorph.github.io): Wiktionary's inflection tables, one form
per line with its features (`esperar  esperé  V;IND;PST;PFV;1;SG`), under CC BY-SA 3.0. Each
language's file is downloaded once into the MCP's data folder and read from there.

What goes into the field is fixed per language (`TABLES`): which tenses, which persons, which
cases, and the label each line gets, so every note of a language is labeled the same way and Franki
can match a form across words (`present · yo: espero`, `accusative · singular: ptaka`, the format
`src/core/forms.ts` reads). A noun's group is its case, so practice can be narrowed to one case
across every noun. A field that already holds anything is never overwritten: a correction made in
Anki stays.

A verb is looked up as its Entry says it, without a trailing preposition or a bracketed note
("vengarse de", "internarse (en)"). A reflexive UniMorph lacks is built from its base verb with the
pronoun added (vengarse: me vengo, te vengas; bać się: boję się). A verb that still isn't found, or
whose table is less than half full, is reported as not found and left empty, for Claude to fill on
request (tagged `forms-unverified`) or the user in Anki.

Japanese verbs aren't in UniMorph's tables in a usable form: their lines are worked out by Read &
Listen's server (/api/conjugations, conjugation.py there), from the verb's conjugation type as
Sudachi gives it, each form with its reading in kana. Japanese adjectives are too, by whether Sudachi
calls them an い-adjective or a な-adjective. Without Read & Listen they're left empty and the result
says why.

A noun is looked up without the demonstrative its Entry starts with ("ten ptak"). One whose Entry
names a plural ("te buty", "ci rodzice") gets only the plural lines, from the noun UniMorph lists
that plural under (but, rodzic), or from the word itself for a noun with no singular (spodnie).

UniMorph is an extract of Wiktionary made years ago, and misses pages Wiktionary has had since
(czas, koń, woda). A noun it lacks is looked up in kaikki.org's weekly extract of Wiktionary
(Wiktextract, also CC BY-SA), one page per word, kept for `KAIKKI_FRESH` so the daily fill doesn't
ask again each day. Russian, German and Greek nouns have the same fallback (Russian's stress marks are
taken off; a table UniMorph filled by half or more is left as UniMorph has it, never completed from
kaikki).

A verb UniMorph lacks has the same fallback in French, German, Greek and Norwegian (`Language.kaikki_verbs`):
UniMorph's French has no manger, lire or prendre, and its Greek about a thousand verbs. Each
language's reader turns the page's conjugation table into the forms UniMorph would have had, so the
lines come out the same either way. Polish's tables on kaikki leave out the first and second person
(mam and masz are both "present, singular"), so `_kaikki_polish` reads them by their order, which is
always first person then second, and gives a verb up when its table isn't in that shape. Greek's future, subjunctive, perfect and pluperfect are written
out as UniMorph writes them (θα γράψω, να γράψω, έχω γράψει, είχα γράψει) from the two forms the page
gives them by; a Greek verb the page lists in the passive (ντύνομαι) is read from its active verb's page. Spanish, Russian
(its stress marks taken off) and Polish have it too.

A reflexive verb is looked up as its base verb with the pronoun put back: Spanish (me vengo), Polish
(czeszę się), French (me souviens, m'habitue, m'en tire), German (erinnere mich, stelle mir vor for the
verbs in `GERMAN_DATIVE_REFLEXIVES`) and Norwegian (skynder seg).
"""

from __future__ import annotations

import http.client
import json
import logging
import re
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field, replace
from pathlib import Path
from typing import Any

import anyio
from anki.collection import Collection  # first: the anki package's modules import each other
from anki.errors import NotFoundError
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations
from pydantic import Field

from . import omnilanguage
from .collection import CollectionManager
from .irregular import (NOUN_CONDITION, NOUNISH, VERBISH, Analogy, forget_regular, is_kept_regular, japanese_irregular, keep_regular, marked_lines,
                        noun_irregular)
from .reader import ReaderClient
from .strict import StrictModel

log = logging.getLogger(__name__)

NOTE_TYPE = "Omnilanguage"
FIELD = "Forms"
# Collection config (synced with Anki) saying which languages the daily fill runs for (`fill_languages`). The app
# writes it too (src/anki/formsFill.ts, which reads it the same ways): Start from zero turns a language's on.
AUTO_FILL_KEY = "frankiFormsAutoFill"
SOURCE_URL = "https://raw.githubusercontent.com/unimorph/{code}/master/{code}"
KAIKKI_URL = "https://kaikki.org/dictionary/{language}/meaning/{a}/{ab}/{word}.jsonl"
# How long a kaikki.org page (or its absence) is kept before it's asked for again.
KAIKKI_FRESH = 30 * 24 * 60 * 60
# Wiktextract's tags for a case and a number, as UniMorph's features (`Row`s are written in them).
KAIKKI_FEATURES = {"nominative": "NOM", "genitive": "GEN", "dative": "DAT", "accusative": "ACC", "instrumental": "INS",
                   "locative": "ESS", "prepositional": "ESS", "vocative": "VOC", "singular": "SG", "plural": "PL"}
KAIKKI_CASES = frozenset({"NOM", "GEN", "DAT", "ACC", "INS", "ESS", "VOC"})
# Forms a table lists that aren't the word's own standard ones (a diminutive, a dialect's).
KAIKKI_SKIP = frozenset({"dialectal", "obsolete", "archaic", "dated", "rare", "diminutive", "augmentative", "alternative",
                         "adjective", "romanization", "table-tags", "inflection-template"})
# What a table's cell holds when the word has no such form (υγεία's genitive plural): nothing, or a dash.
EMPTY_CELLS = frozenset({"", "-", "—", "–"})
# Russian pages mark the stress with a combining acute (молоко́); Franki's answers are written without it.
STRESS_MARK = "\u0301"


@dataclass(frozen=True)
class Row:
    """One line of a table: its label, and the UniMorph features a form needs to fill it."""

    label: str
    features: frozenset[str]

    @staticmethod
    def of(label: str, features: str) -> Row:
        return Row(label, frozenset(features.split(";")))


@dataclass(frozen=True)
class Table:
    group: str
    rows: tuple[Row, ...]


def _persons(group: str, base: str, labels: list[tuple[str, str]]) -> Table:
    return Table(group, tuple(Row.of(label, f"V;{base};{person}") for label, person in labels))


def _cases(cases: list[tuple[str, str]]) -> tuple[Table, ...]:
    """One table per case, with its singular and plural."""
    return tuple(Table(case, (Row.of("singular", f"N;{tag};SG"), Row.of("plural", f"N;{tag};PL"))) for case, tag in cases)


PLURAL = "plural"


def _adjective_rows(*rows: tuple[str, str]) -> tuple[Row, ...]:
    return tuple(Row.of(label, f"ADJ;{features}") for label, features in rows)


# An adjective's lines are its case's forms by gender and number ("genitive · feminine: nowej"). A neuter that is the
# masculine in a case (Polish and Russian outside the nominative and accusative) has no line of its own there: the
# drills read the masculine's. "masculine animate" is the accusative a masculine noun that is alive takes (the
# genitive's form), and Polish's "virile plural" the one a group with a man in it takes (nowi, dobrzy).
POLISH_ADJECTIVES = (
    Table("nominative", _adjective_rows(("masculine", "MASC;NOM;SG"), ("feminine", "FEM;NOM;SG"), ("neuter", "NEUT;NOM;SG"),
                                        ("virile plural", "MASC;HUM;NOM;PL"), (PLURAL, "NOM;PL"))),
    Table("genitive", _adjective_rows(("masculine", "MASC;GEN;SG"), ("feminine", "FEM;GEN;SG"), (PLURAL, "GEN;PL"))),
    Table("dative", _adjective_rows(("masculine", "MASC;DAT;SG"), ("feminine", "FEM;DAT;SG"), (PLURAL, "DAT;PL"))),
    Table("accusative", _adjective_rows(("masculine animate", "MASC;ANIM;ACC;SG"), ("masculine", "MASC;INAN;ACC;SG"),
                                        ("feminine", "FEM;ACC;SG"), ("neuter", "NEUT;ACC;SG"),
                                        ("virile plural", "MASC;HUM;ACC;PL"), (PLURAL, "ACC;PL"))),
    Table("instrumental", _adjective_rows(("masculine", "MASC;INS;SG"), ("feminine", "FEM;INS;SG"), (PLURAL, "INS;PL"))),
    Table("locative", _adjective_rows(("masculine", "MASC;ESS;SG"), ("feminine", "FEM;ESS;SG"), (PLURAL, "ESS;PL"))),
)
RUSSIAN_ADJECTIVES = (
    Table("nominative", _adjective_rows(("masculine", "NOM;MASC;SG"), ("feminine", "NOM;FEM;SG"), ("neuter", "NOM;NEUT;SG"),
                                        (PLURAL, "NOM;PL"))),
    Table("genitive", _adjective_rows(("masculine", "GEN;MASC;SG"), ("feminine", "GEN;FEM;SG"), (PLURAL, "GEN;PL"))),
    Table("dative", _adjective_rows(("masculine", "DAT;MASC;SG"), ("feminine", "DAT;FEM;SG"), (PLURAL, "DAT;PL"))),
    Table("accusative", _adjective_rows(("masculine animate", "ANIM;ACC;MASC;SG"), ("masculine", "INAN;ACC;MASC;SG"),
                                        ("feminine", "ACC;FEM;SG"), ("neuter", "ACC;NEUT;SG"),
                                        ("plural animate", "ACC;ANIM;PL"), (PLURAL, "ACC;INAN;PL"))),
    Table("instrumental", _adjective_rows(("masculine", "INS;MASC;SG"), ("feminine", "INS;FEM;SG"), (PLURAL, "INS;PL"))),
    Table("prepositional", _adjective_rows(("masculine", "ESS;MASC;SG"), ("feminine", "ESS;FEM;SG"), (PLURAL, "ESS;PL"))),
)
GREEK_ADJECTIVES = tuple(
    Table(case, _adjective_rows(*((f"{gender} plural" if number == "PL" else gender, f"{tag};{number};{g}")
                                  for number in ("SG", "PL") for gender, g in (("masculine", "MASC"), ("feminine", "FEM"), ("neuter", "NEUT")))))
    for case, tag in (("nominative", "NOM"), ("genitive", "GEN"), ("accusative", "ACC"))
)
# Bokmål's adjective has three forms: the word (en stor bil), the neuter (et stort hus), and one for the plural (store
# biler) that is also the definite (den store bilen), except for liten (lille, små). UniMorph writes "SG+PL" for
# a form that is both, which `UniMorph.forms_of` reads as each (`_alternatives`).
NORWEGIAN_ADJECTIVES = (
    Table("indefinite", _adjective_rows(("neuter", "NEUT;SG"), (PLURAL, "PL"))),
    Table("definite", _adjective_rows(("singular", "DEF;SG"),)),
)
# A Bokmål noun has no cases: its lines are its definite (bilen) and its plurals (biler, bilene). A feminine has two
# definites (boka, boken), and Bokmål's own -en is taken (`_norwegian_prefer`); Franki takes either.
NORWEGIAN_NOUNS = (
    Table("definite", (Row.of("singular", "N;DEF;SG"),)),
    Table("indefinite", (Row.of(PLURAL, "N;INDF;PL"),)),
    Table("definite", (Row.of(PLURAL, "N;DEF;PL"),)),
)
# UniMorph tags the locative ESS.
POLISH_CASES = [("nominative", "NOM"), ("genitive", "GEN"), ("dative", "DAT"), ("accusative", "ACC"),
                ("instrumental", "INS"), ("locative", "ESS"), ("vocative", "VOC")]
# Russian's prepositional is UniMorph's ESS too; its vocative isn't tabulated.
RUSSIAN_CASES = [("nominative", "NOM"), ("genitive", "GEN"), ("dative", "DAT"), ("accusative", "ACC"),
                 ("instrumental", "INS"), ("prepositional", "ESS")]
GERMAN_CASES = [("nominative", "NOM"), ("genitive", "GEN"), ("dative", "DAT"), ("accusative", "ACC")]
# Greek has no dative.
GREEK_CASES = [("nominative", "NOM"), ("genitive", "GEN"), ("accusative", "ACC"), ("vocative", "VOC")]


SPANISH_PERSONS = [("yo", "1;SG"), ("tú", "2;SG;INFM"), ("él", "3;SG"), ("nosotros", "1;PL"), ("vosotros", "2;PL"), ("ellos", "3;PL")]
SLAVIC_PERSONS_PL = [("ja", "1;SG"), ("ty", "2;SG"), ("on", "3;SG"), ("my", "1;PL"), ("wy", "2;PL"), ("oni", "3;PL")]
SLAVIC_PERSONS_RU = [("я", "1;SG"), ("ты", "2;SG"), ("он", "3;SG"), ("мы", "1;PL"), ("вы", "2;PL"), ("они", "3;PL")]
FRENCH_PERSONS = [("je", "1;SG"), ("tu", "2;SG"), ("il", "3;SG"), ("nous", "1;PL"), ("vous", "2;PL"), ("ils", "3;PL")]
GERMAN_PERSONS = [("ich", "1;SG"), ("du", "2;SG"), ("er", "3;SG"), ("wir", "1;PL"), ("ihr", "2;PL"), ("sie", "3;PL")]
GREEK_PERSONS = [("εγώ", "1;SG"), ("εσύ", "2;SG"), ("αυτός", "3;SG"), ("εμείς", "1;PL"), ("εσείς", "2;PL"), ("αυτοί", "3;PL")]
# A verb's past participle, the form its perfect is made with (j'ai parlé, jeg har spist, ich habe gesagt): one line, under "perfect".
PERFECT = Table("perfect", (Row.of("participle", "V.PTCP;PST"),))
# The command to one person (¡ven!, geh!, idź!): one line, under "imperative". Greek has none, as UniMorph doesn't say
# which of its two imperatives a form is (λέγε, πες). A reflexive's line is given its pronoun by its lookup's transform,
# which is told it's this row by `IMPERATIVE` (`form_lines`).
IMPERATIVE = "imperative"


def _imperative(label: str, features: str) -> Table:
    return Table(IMPERATIVE, (Row.of(label, f"V;{features}"),))


Forms = list[tuple[str, frozenset[str]]]  # a word's forms as UniMorph has them: (form, features)
KAIKKI_PERSONS = {"first-person": "1", "second-person": "2", "third-person": "3"}
KAIKKI_NUMBERS = {"singular": "SG", "plural": "PL"}


def _kaikki_person(tags: set[str]) -> set[str] | None:
    """A form's person and number as UniMorph's features, when it has one of each."""
    persons = [v for k, v in KAIKKI_PERSONS.items() if k in tags]
    numbers = [v for k, v in KAIKKI_NUMBERS.items() if k in tags]
    return {persons[0], numbers[0]} if len(persons) == 1 and len(numbers) == 1 else None


def _kaikki_french(forms: list[tuple[str, set[str]]]) -> Forms:
    """A French verb's kaikki table as UniMorph's forms: the five tenses the table has, the past participle and the command to tu."""
    out: Forms = []
    for form, all_tags in forms:
        tags = all_tags - {"reflexive"}  # se souvenir's page gives its forms with their pronoun (me souviens)
        if "multiword-construction" in tags or "historic" in tags:
            continue
        if "imperative" in tags:
            if tags == {"imperative", "second-person", "singular"}:
                out.append((form, frozenset({"V", "POS", "IMP", "2", "SG"})))
            continue
        if tags == {"participle", "past"}:
            out.append((form, frozenset({"V.PTCP", "PST"})))
            continue
        person = _kaikki_person(tags)
        if person is None:
            continue
        if "conditional" in tags:
            tense = {"COND"}
        elif "subjunctive" in tags:
            tense = {"SBJV", "PRS"} if "present" in tags else set()
        elif "indicative" in tags:
            tense = {"IND", "PRS"} if "present" in tags else {"IND", "PST", "IPFV"} if "imperfect" in tags else {"IND", "FUT"} if "future" in tags else set()
        else:
            tense = set()
        if tense:
            out.append((form, frozenset({"V", *tense, *person})))
    return out


def _kaikki_german(forms: list[tuple[str, set[str]]]) -> Forms:
    """A German verb's kaikki table as UniMorph's forms, in main-clause order (frage nach, not nachfrage), with the command to du."""
    out: Forms = []
    for form, tags in forms:
        if "multiword-construction" in tags or "subordinate-clause" in tags:
            continue
        if "imperative" in tags:
            if tags == {"imperative", "second-person", "singular"}:
                out.append((form, frozenset({"V", "IMP", "SG", "2"})))
            continue
        if tags == {"participle", "past"}:
            out.append((form, frozenset({"V.PTCP", "PST"})))
            continue
        person = _kaikki_person(tags)
        if person is None:
            continue
        tense = ({"IND", "PRS"} if {"indicative", "present"} <= tags else {"IND", "PST"} if {"indicative", "preterite"} <= tags
                 else {"SBJV", "PST"} if "subjunctive-ii" in tags else set())
        if tense:
            out.append((form, frozenset({"V", *tense, *person})))
    return out


def _kaikki_norwegian(forms: list[tuple[str, set[str]]]) -> Forms:
    """A Norwegian verb's kaikki forms as UniMorph's: one present, its pasts, its past participles and its imperative."""
    features = {frozenset({"present"}): frozenset({"V", "IND", "PRS"}), frozenset({"past"}): frozenset({"V", "IND", "PST"}),
                frozenset({"participle", "past"}): frozenset({"V.PTCP", "PST"}), frozenset({"imperative"}): frozenset({"V", "IMP"})}
    return [(form, features[frozenset(tags)]) for form, tags in forms if frozenset(tags) in features]


def _kaikki_spanish(forms: list[tuple[str, set[str]]]) -> Forms:
    """A Spanish verb's kaikki table as UniMorph's forms: the six tenses the table has, the participle, the gerund and the command to tú."""
    out: Forms = []
    for form, tags in forms:
        if tags == {"imperative", "informal", "second-person", "singular"}:
            out.append((form, frozenset({"V", "POS", "IMP", "2", "SG", "INFM"})))
            continue
        if tags & {"combined-form", "imperative", "vos-form", "imperfect-se", "multiword-construction"}:
            continue
        if tags == {"masculine", "participle", "past", "singular"}:
            out.append((form, frozenset({"V.PTCP", "PST", "MASC", "SG"})))
        elif tags == {"gerund"}:
            out.append((form, frozenset({"V.CVB", "PRS"})))
        person = _kaikki_person(tags)
        if person is None:
            continue
        if "2" in person and "SG" in person:
            person.add("INFM")
        if "conditional" in tags:
            tense = {"COND"}
        elif "subjunctive" in tags:
            tense = {"SBJV", "PRS"} if "present" in tags else set()
        elif "indicative" in tags:
            tense = ({"IND", "PRS"} if "present" in tags else {"IND", "PST", "PFV"} if "preterite" in tags
                     else {"IND", "PST", "IPFV"} if "imperfect" in tags else {"IND", "FUT"} if "future" in tags else set())
        else:
            tense = set()
        if tense:
            out.append((form, frozenset({"V", *tense, *person})))
    return out


POLISH_PAST = {"masculine": ("SG", "MASC"), "feminine": ("SG", "FEM"), "virile": ("PL", "MASC", "HUM"), "nonvirile": ("PL",)}
# What each first and second person form ends in, as a check that the table was in the order it is read in.
POLISH_ENDINGS = {("PRS", "2", "SG"): ("sz", "ś"), ("PRS", "1", "PL"): ("my",), ("PRS", "2", "PL"): ("cie",),
                  ("PST", "1", "SG"): ("em", "am"), ("PST", "2", "SG"): ("eś", "aś"), ("PST", "1", "PL"): ("śmy",), ("PST", "2", "PL"): ("ście",)}


def _kaikki_polish(forms: list[tuple[str, set[str]]]) -> Forms:
    """
    A Polish verb's kaikki table as UniMorph's forms: the present, and the past by gender. The table tags only the
    third person, so the others are read by their order: of the two forms a cell has left, the first is the first
    person and the second the second (mam, masz; miałem, miałeś). A table where a cell has some other number of
    them, or where a form doesn't end as its person does, gives nothing: better an empty field than a wrong person.
    A perfective verb's wypiję is its future, which the Forms field has no line for, as with UniMorph's.
    """
    out: Forms = []
    seen: dict[tuple[str, ...], int] = {}
    for form, tags in forms:
        # The command to ty is the singular one with no person and no niech (miej, not niech mam).
        if tags == {"imperative", "singular"} and not form.startswith("niech ") and not any("IMP" in feats for _, feats in out):
            out.append((form, frozenset({"V", "IMP", "2", "SG"})))
            continue
        if tags & {"impersonal", "conditional", "imperative", "future", "infinitive", "participle", "neuter"} or form.startswith("-"):
            continue
        if "present" in tags:
            cell: tuple[str, ...] = ("PRS", "SG" if "singular" in tags else "PL")
        elif "past" in tags:
            gender = [v for k, v in POLISH_PAST.items() if k in tags]
            if len(gender) != 1:
                continue
            cell = ("PST", *gender[0])
        else:
            continue
        if "third-person" in tags:
            person = "3"
        else:
            seen[cell] = seen.get(cell, 0) + 1
            person = str(seen[cell])
            endings = POLISH_ENDINGS.get((cell[0], person, cell[1]))
            if seen[cell] > 2 or (endings and not form.split(" ")[0].endswith(endings)):
                return []
        out.append((form, frozenset({"V", person, *cell})))
    return out if all(n == 2 for n in seen.values()) else []


RUSSIAN_GENDERS = {"masculine": "MASC", "feminine": "FEM", "neuter": "NEUT"}


def _kaikki_russian(forms: list[tuple[str, set[str]]]) -> Forms:
    """
    A Russian verb's kaikki table as UniMorph's forms, without stress marks: the present of an imperfective verb, the
    future (буду читать for an imperfective, скажу for a perfective), and the past by gender and in the plural. The
    old spellings the page lists after them (`dated`) are left out.
    """
    out: Forms = []
    for form, tags in forms:
        if tags == {"imperative", "second-person", "singular"} and form != "-":
            out.append((form.replace(STRESS_MARK, ""), frozenset({"V", "IMP", "2", "SG"})))
            continue
        if tags & {"dated", "imperative", "participle", "infinitive"} or form == "-":
            continue
        form = form.replace(STRESS_MARK, "")
        person = _kaikki_person(tags)
        if person is not None and ("present" in tags or "future" in tags):
            out.append((form, frozenset({"V", "PRS" if "present" in tags else "FUT", *person})))
        elif "past" in tags and "plural" in tags:
            out.append((form, frozenset({"V", "PST", "PL"})))
        elif "past" in tags and "singular" in tags:
            gender = [v for k, v in RUSSIAN_GENDERS.items() if k in tags]
            if len(gender) == 1:
                out.append((form, frozenset({"V", "PST", "SG", gender[0]})))
    return out


GREEK_HAVE = {"1SG": ("έχω", "είχα"), "2SG": ("έχεις", "είχες"), "3SG": ("έχει", "είχε"),
              "1PL": ("έχουμε", "είχαμε"), "2PL": ("έχετε", "είχατε"), "3PL": ("έχουν", "είχαν")}


def _kaikki_greek(forms: list[tuple[str, set[str]]], voice: str = "") -> Forms:
    """
    A Greek verb's kaikki table as UniMorph's forms. The active voice, or the passive for a verb with no active
    (κοιμάμαι, έρχομαι), as UniMorph lists those. The future and subjunctive are θα and να before the dependent
    form, and the perfect and pluperfect έχω and είχα before the aorist infinitive, which is how UniMorph writes
    them. A cell with two spellings ("κοιμάμαι - κοιμούμαι") gives its first. A verb with no perfective
    (περιμένω) says its past with the imperfect (περίμενα) and its future and subjunctive with the present
    (θα περιμένω, να περιμένω), and has no perfect. `voice` reads one voice whatever the page has
    (`_kaikki_greek_passive`).
    """
    voice = voice or ("active" if any("active" in tags for _, tags in forms) else "passive")
    spoken = [(form.split(" - ")[0].strip(), tags) for form, tags in forms
              if voice in tags and not tags & {"rare", "imperative", "participle"} and form != "-"]
    # An informal form only where the cell has no other (είμαι's ήμουν): sorted behind the rest, and a row takes its first.
    spoken.sort(key=lambda pair: "informal" in pair[1])
    whole = any("perfective" in tags for _, tags in spoken)
    out: Forms = []
    for form, tags in spoken:
        person = _kaikki_person(tags)
        if person is None or "indicative" not in tags:
            continue
        if {"imperfective", "present"} <= tags:
            out.append((form, frozenset({"V", "IPFV", "PRS", *person})))
            if not whole:
                out.append((f"θα {form}", frozenset({"V", "PFV", "FUT", *person})))
                out.append((f"να {form}", frozenset({"V", "PFV", "SBJV", *person})))
        elif {"imperfective", "imperfect"} <= tags:
            out.append((form, frozenset({"V", "IPFV", "PST", *person})))
            if not whole:
                out.append((form, frozenset({"V", "PFV", "PST", *person})))
        elif {"perfective", "past"} <= tags:
            out.append((form, frozenset({"V", "PFV", "PST", *person})))
        elif {"perfective", "dependent"} <= tags:
            out.append((f"θα {form}", frozenset({"V", "PFV", "FUT", *person})))
            out.append((f"να {form}", frozenset({"V", "PFV", "SBJV", *person})))
    infinitive = next((form for form, tags in spoken if "infinitive-aorist" in tags), "")
    if infinitive:
        for key, (have, had) in GREEK_HAVE.items():
            person = {key[0], key[1:]}
            out.append((f"{have} {infinitive}", frozenset({"V", "PRF", "PRS", *person})))
            out.append((f"{had} {infinitive}", frozenset({"V", "PRF", "PST", *person})))
    return out


def _kaikki_greek_passive(forms: list[tuple[str, set[str]]]) -> Forms:
    """The passive voice of a Greek verb's table: the forms of a verb the deck has in the passive (ντύνομαι, on ντύνω's page)."""
    return _kaikki_greek(forms, "passive")


Transform = Callable[[str, str], str]  # (label, form) -> the form as the line shows it


def _same(_: str, form: str) -> str:
    return form


SPANISH_PRONOUNS = {"yo": "me", "tú": "te", "él": "se", "nosotros": "nos", "vosotros": "os", "ellos": "se"}


def _spanish_lookups(word: str) -> list[tuple[str, Transform]]:
    """esperar as it is; a reflexive (vengarse) also as its base verb, with the pronoun put back."""
    out: list[tuple[str, Transform]] = [(word, _same)]
    if word.endswith("se") and len(word) > 4:
        # A line with no person (the participle, the gerund) is the base verb's as it is. A command takes its pronoun on
        # the end with an accent moved (véngate), which isn't worked out here, so a reflexive has no imperative line.
        out.append((word[:-2], lambda label, form: "" if label.startswith(f"{IMPERATIVE}:")
                    else f"{SPANISH_PRONOUNS[label]} {form}" if label in SPANISH_PRONOUNS else form))
    return out


def _norwegian_lookups(word: str) -> list[tuple[str, Transform]]:
    """
    spise as it is, without the infinitive's å when the Entry has it (å spise); a verb of several words (stå opp, lage mat,
    skynde seg) as its first, with the rest put back after it, since nothing after the verb changes (står opp, skynder seg).
    A command keeps the -e where what is left can't be said without it (`NORWEGIAN_KEEPS_E`).
    """
    word = word[2:] if word.startswith("å ") else word
    verb, _, rest = word.partition(" ")

    def said(label: str, form: str) -> str:
        whole = f"{form}e" if label.startswith(f"{IMPERATIVE}:") and NORWEGIAN_KEEPS_E.search(form) else form
        return f"{whole} {rest}".rstrip()
    return [(word, said), (verb, said)] if rest else [(word, said)]


FRENCH_PRONOUNS = {"je": "me", "tu": "te", "il": "se", "nous": "nous", "vous": "vous", "ils": "se"}
# Verbs whose h is aspirate, so the pronoun before them keeps its e (je me hâte, never je m'hâte).
FRENCH_ASPIRATE_H = frozenset({"hâter", "hasarder", "heurter", "hisser", "hérisser", "haïr", "harceler", "hausser", "hâler",
                               "hacher", "harnacher", "hâbler", "hanter", "happer", "honnir", "hurler", "hucher", "haleter"})


def _french_reflexive(verb: str, en: bool) -> Transform:
    """
    Puts a French reflexive's pronoun before each form: me, te and se lose their e before a vowel or a mute h
    (m'habitue), and before en when the verb has it (m'en tire). A form that already has its pronoun (kaikki's page
    for souvenir gives "me souviens") and a line with no person (the participle) are left as they are.
    """
    def put(label: str, form: str) -> str:
        if label.startswith(f"{IMPERATIVE}:"):
            # A command takes its pronoun after it (souviens-toi); va-t'en's shape isn't worked out, so an en verb has none.
            return "" if en else f"{form}-toi"
        pronoun = FRENCH_PRONOUNS.get(label)
        if pronoun is None or re.match(r"(?:me|te|se|nous|vous) |[mts]'", form):
            return form
        if en:
            return f"{pronoun[0]}'en {form}" if pronoun.endswith("e") else f"{pronoun} en {form}"
        elides = pronoun.endswith("e") and form[:1].lower() in "aâeéèêiîoôuyh" and verb not in FRENCH_ASPIRATE_H
        return f"{pronoun[0]}'{form}" if elides else f"{pronoun} {form}"
    return put


def _french_lookups(word: str) -> list[tuple[str, Transform]]:
    """parler as it is; a reflexive (se souvenir, s'habituer, s'en tirer) also as its base verb, with the pronoun put back."""
    out: list[tuple[str, Transform]] = [(word, _same)]
    m = re.fullmatch(r"(?:se |s')(en )?(.+)", word)
    if m and " " not in m.group(2):
        out.append((m.group(2), _french_reflexive(m.group(2), bool(m.group(1)))))
    return out


GERMAN_REFLEXIVE = {"ich": "mich", "du": "dich", "er": "sich", "wir": "uns", "ihr": "euch", "sie": "sich"}
# Reflexives whose sich is dative, since they take an object of their own (ich reime mir etwas zusammen): mir and
# dir for ich and du. Nothing in either source says which a verb is, so this is a list kept by hand; a dative
# reflexive not on it gets mich and dich.
GERMAN_DATIVE_REFLEXIVES = frozenset({"zusammenreimen", "einteilen", "merken", "leisten", "überlegen", "einbilden", "aneignen",
                                      "vornehmen", "anmaßen", "verkneifen", "abgewöhnen", "angewöhnen", "ausdenken", "gönnen"})


def _german_lookups(word: str) -> list[tuple[str, Transform]]:
    """
    sagen as it is; a reflexive (sich erinnern) as its base verb with the pronoun after the verb's first word
    (erinnere mich, reime mir zusammen). A line with no person (the participle) is the base verb's.
    """
    out: list[tuple[str, Transform]] = [(word, _same)]
    if word.startswith("sich ") and " " not in word[5:]:
        verb = word[5:]
        dative = {"ich": "mir", "du": "dir"} if verb in GERMAN_DATIVE_REFLEXIVES else {}

        def put(label: str, form: str) -> str:
            label = label.removeprefix(f"{IMPERATIVE}:")  # a command takes its pronoun as du does: erinnere dich
            pronoun = dative.get(label) or GERMAN_REFLEXIVE.get(label)
            if pronoun is None:
                return form
            first, _, rest = form.partition(" ")
            return f"{first} {pronoun} {rest}".rstrip()
        out.append((verb, put))
    return out


def _first(forms: list[str]) -> str:
    return forms[0]


# The forms nearly everyone says where UniMorph lists another first or that `_norwegian_prefer` would take: the nouns said
# with -a in Bokmål too (jenten and hytten sound Danish or a century old), a few plurals, and pasts in -te and -de.
NORWEGIAN_USUAL = frozenset({
    "jenta", "hytta", "øya", "kua", "geita", "bygda", "høna", "gata", "stua", "barna", "beina", "øynene",
    "klarte", "klart", "svingte", "svingt", "trente", "trent", "pleide", "pleid", "levde", "levd", "bygde", "bygd", "eide", "eid",
    "krevde", "krevd", "løpt"})
# A neuter's plural is the noun itself or takes -er, and UniMorph lists the first first. One of several syllables is said
# with -er (vinduer, eksempler), but for those ending in a short word that is said without (spisebord).
NORWEGIAN_BARE_PLURAL = re.compile(r"(?:verk|felt|bord|brett|skilt|blad|kart|brev|tøy|hull|gevær|bryllup|sukker|krydder|nummer|kjøkken)$")
# A verb whose command keeps its -e, since what is left without it can't be said: åpne, endre, handle, but fjern and begynn.
NORWEGIAN_KEEPS_E = re.compile(r"(?:[bdfgkpstvm][lr]|[bdfkpstv]n)$")


def _norwegian_prefer(forms: list[str]) -> str:
    """Of a verb's two written pasts (ventet, venta), the -et one, which is the usual one in Bokmål; else the first listed.
    The same holds a noun's definite (boken over boka, fjellene over fjella), but for the few always said another way (jenta).
    A noun in -é loses its accent before an ending (ideen), which UniMorph lists second."""
    first = forms[0]
    longer = {f"{first}er", re.sub(r"e([lnr])$", r"\1er", first)} & set(forms[1:])
    if longer and len(re.findall("[aeiouyæøå]+", first)) > 1 and not NORWEGIAN_BARE_PLURAL.search(first):
        return longer.pop()
    usual = next((f for f in forms if f in NORWEGIAN_USUAL), None) or next((f for f in forms if not f.endswith("a")), first)
    plain = usual.replace("é", "e")
    return plain if plain in forms else usual


def _polish_lookups(word: str) -> list[tuple[str, Transform]]:
    out: list[tuple[str, Transform]] = [(word, _same)]
    if word.endswith(" się"):
        out.append((word[: -len(" się")], lambda _label, form: f"{form} się"))
    return out


@dataclass(frozen=True)
class Language:
    code: str  # UniMorph's
    tables: tuple[Table, ...]
    # Words that may follow a verb in an Entry ("vengarse de"), dropped to look it up.
    prepositions: frozenset[str] = frozenset()
    lookups: Callable[[str], list[tuple[str, Transform]]] = lambda word: [(word, _same)]
    # A noun's cases. A language without them has its nouns reported as unsupported.
    noun_tables: tuple[Table, ...] = ()
    # An adjective's forms by case, gender and number. A language without them has its adjectives reported as unsupported.
    adjective_tables: tuple[Table, ...] = ()
    # Words a noun's Entry may start with ("ten ptak"), dropped to look it up, and those of them
    # that say the Entry names a plural ("te buty").
    determiners: frozenset[str] = frozenset()
    plural_determiners: frozenset[str] = frozenset()
    # The language as kaikki.org names it, for nouns UniMorph lacks; none for no fallback.
    kaikki: str = ""
    # Whether kaikki's forms for it carry stress marks to take off (Russian; Greek's accents are letters).
    kaikki_unstress: bool = False
    # The language as kaikki.org names it and the reader of its verb tables, for verbs UniMorph lacks; none for no fallback.
    kaikki_verbs: tuple[str, Callable[[list[tuple[str, set[str]]]], Forms]] | None = None
    # The reader of an active verb's table for its passive forms: a verb kaikki lists in the passive (ντύνομαι) has
    # no table of its own, and its page names the active verb (ντύνω) whose table holds them. None where that isn't so.
    kaikki_passive: Callable[[list[tuple[str, set[str]]]], Forms] | None = None
    # Which of several forms that fit a row equally is written, in file order: the first, unless the language says otherwise.
    prefer: Callable[[list[str]], str] = _first
    # Whether a verb's prefix comes off and goes after it (stehe auf), which the irregular forms' analogy undoes (irregular.py).
    separable: bool = False

    def lemma(self, entry: str) -> str:
        """The verb an Entry names: without a bracketed note or a trailing preposition."""
        word = re.sub(r"\s*\(.*?\)\s*$", "", entry).strip()
        parts = word.split(" ")
        if len(parts) > 1 and parts[-1] in self.prepositions:
            word = " ".join(parts[:-1])
        return word


TABLES: dict[str, Language] = {
    "spanish": Language("spa", prepositions=frozenset({"a", "de", "en", "con", "contra", "por", "para", "sobre"}), lookups=_spanish_lookups,
                        kaikki_verbs=("Spanish", _kaikki_spanish), tables=(
        _persons("present", "IND;PRS", SPANISH_PERSONS),
        _persons("preterite", "IND;PST;PFV", SPANISH_PERSONS),
        _persons("imperfect", "IND;PST;IPFV", SPANISH_PERSONS),
        _persons("future", "IND;FUT", SPANISH_PERSONS),
        _persons("conditional", "COND", SPANISH_PERSONS),
        _persons("present subjunctive", "SBJV;PRS", SPANISH_PERSONS),
        # The participle as haber takes it (he comido), and the gerund estar takes (estoy comiendo).
        Table("perfect", (Row.of("participle", "V.PTCP;PST;MASC;SG"),)),
        Table("progressive", (Row.of("gerund", "V.CVB;PRS"),)),
        _imperative("tú", "POS;IMP;2;SG;INFM"),
    )),
    "polish": Language("pol", lookups=_polish_lookups, tables=(
        _persons("present", "PRS", SLAVIC_PERSONS_PL),
        Table("past", (
            Row.of("ja (m)", "V;PST;1;SG;MASC"), Row.of("ja (f)", "V;PST;1;SG;FEM"),
            Row.of("on", "V;PST;3;SG;MASC"), Row.of("ona", "V;PST;3;SG;FEM"),
            Row.of("oni", "V;PST;3;PL;MASC;HUM"), Row.of("one", "V;PST;3;PL"),
        )),
        _imperative("ty", "IMP;2;SG"),
    ), noun_tables=_cases(POLISH_CASES), adjective_tables=POLISH_ADJECTIVES,
        determiners=frozenset({"ten", "ta", "to", "te", "ci"}), plural_determiners=frozenset({"te", "ci"}), kaikki="Polish",
        kaikki_verbs=("Polish", _kaikki_polish)),
    "russian": Language("rus", tables=(
        _persons("present", "PRS", SLAVIC_PERSONS_RU),
        Table("past", (
            Row.of("он", "V;PST;SG;MASC"), Row.of("она", "V;PST;SG;FEM"), Row.of("оно", "V;PST;SG;NEUT"), Row.of("они", "V;PST;PL"),
        )),
        _persons("future", "FUT", SLAVIC_PERSONS_RU),
        _imperative("ты", "IMP;2;SG"),
    ), noun_tables=_cases(RUSSIAN_CASES), adjective_tables=RUSSIAN_ADJECTIVES, kaikki="Russian", kaikki_unstress=True, kaikki_verbs=("Russian", _kaikki_russian)),
    # A separable verb's forms come as UniMorph has them (umbringen: bringe um). A reflexive (sich erinnern) is looked up
    # without its sich (`_german_lookups`).
    # "die" is left out of the plural determiners (it is also the feminine singular); a plural-only
    # noun ("die Eltern") still gets the plural lines it has.
    "german": Language("deu", prepositions=frozenset({"an", "auf", "aus", "bei", "für", "gegen", "in", "mit", "nach", "über", "um", "unter", "von", "vor", "zu"}), lookups=_german_lookups, tables=(
        _persons("present", "IND;PRS", GERMAN_PERSONS),
        _persons("past", "IND;PST", GERMAN_PERSONS),
        _persons("subjunctive II", "SBJV;PST", GERMAN_PERSONS),
        PERFECT,
        _imperative("du", "IMP;SG;2"),
    ), noun_tables=_cases(GERMAN_CASES), determiners=frozenset({"der", "die", "das"}), kaikki="German",
        kaikki_verbs=("German", _kaikki_german), separable=True),
    # The past is the aorist (έγραψα), the imperfect its own lines (έγραφα), and the future and subjunctive are the ones made from its stem (θα γράψω, να γράψω),
    # written with their θα and να as UniMorph has them. UniMorph has about a thousand Greek verbs.
    "greek": Language("ell", tables=(
        _persons("present", "IPFV;PRS", GREEK_PERSONS),
        _persons("past", "PFV;PST", GREEK_PERSONS),
        _persons("imperfect", "IPFV;PST", GREEK_PERSONS),
        _persons("future", "PFV;FUT", GREEK_PERSONS),
        _persons("subjunctive", "PFV;SBJV", GREEK_PERSONS),
        # With their έχω and είχα, as UniMorph has them (έχω γράψει, είχα γράψει).
        _persons("perfect", "PRF;PRS", GREEK_PERSONS),
        _persons("pluperfect", "PRF;PST", GREEK_PERSONS),
    ), noun_tables=_cases(GREEK_CASES), adjective_tables=GREEK_ADJECTIVES, determiners=frozenset({"ο", "η", "το", "οι", "τα"}),
                      plural_determiners=frozenset({"οι", "τα"}), kaikki="Greek", kaikki_verbs=("Greek", _kaikki_greek),
                      kaikki_passive=_kaikki_greek_passive),
    "french": Language("fra", prepositions=frozenset({"à", "de", "en", "sur", "avec", "pour", "contre", "par"}), lookups=_french_lookups, tables=(
        _persons("present", "IND;PRS", FRENCH_PERSONS),
        _persons("imperfect", "IND;PST;IPFV", FRENCH_PERSONS),
        _persons("future", "IND;FUT", FRENCH_PERSONS),
        _persons("conditional", "COND", FRENCH_PERSONS),
        _persons("subjunctive", "SBJV;PRS", FRENCH_PERSONS),
        PERFECT,
        _imperative("tu", "POS;IMP;2;SG"),
    ), kaikki_verbs=("French", _kaikki_french)),
    # A Norwegian verb has one form for every person, so each tense is one line, under jeg.
    "norwegian": Language("nob", lookups=_norwegian_lookups, prefer=_norwegian_prefer, tables=(
        Table("present", (Row.of("jeg", "V;IND;PRS"),)),
        Table("past", (Row.of("jeg", "V;IND;PST"),)),
        PERFECT,
        _imperative("du", "IMP"),
    ), noun_tables=NORWEGIAN_NOUNS, adjective_tables=NORWEGIAN_ADJECTIVES, determiners=frozenset({"en", "ei", "et"}),
        kaikki_verbs=("Norwegian Bokmål", _kaikki_norwegian)),
}
# Japanese verbs and adjectives are conjugated by Read & Listen's server, not read from UniMorph (`japanese_lines`).
JAPANESE = "japanese"
# The lines a Japanese verb gets (server/reader conjugation.ROWS), for writing a not_found one by hand.
JAPANESE_TABLE = ["polite · present", "polite · past", "polite · negative", "polite · past negative", "past · plain",
                  "negative · plain", "negative · plain past", "te-form · plain", "potential · plain", "passive · plain",
                  "causative · plain", "volitional · plain", "volitional · polite", "conditional · ば", "conditional · たら",
                  "imperative · plain", "desire · plain"]
# The lines a Japanese adjective gets (server/reader conjugation.ADJECTIVE_ROWS): an い-adjective has no "before a noun"
# or "conditional · なら", a な-adjective no "conditional · ば".
JAPANESE_ADJECTIVE_TABLE = ["polite · present", "polite · past", "polite · negative", "polite · past negative", "past · plain",
                            "negative · plain", "negative · plain past", "te-form · plain", "adverb · plain",
                            "before a noun · plain", "conditional · ば", "conditional · なら"]
# What the Language field may say for each (Omnilanguage's own names, as `speechLangFor` reads them).
LANGUAGE_NAMES = {"spanish": "spanish", "español": "spanish", "espanol": "spanish", "polish": "polish", "polski": "polish",
                  "russian": "russian", "русский": "russian", "german": "german", "deutsch": "german",
                  "greek": "greek", "ελληνικά": "greek", "french": "french", "français": "french", "francais": "french",
                  "norwegian": "norwegian", "norsk": "norwegian", "bokmål": "norwegian", "japanese": JAPANESE, "日本語": JAPANESE}
# The languages the fill can write forms for, by the app's codes: `FILL_LANGUAGES` in src/anki/formsFill.ts, whose test reads this one.
FILL_LANGUAGES = {"es": "spanish", "pl": "polish", "ru": "russian", "fr": "french", "de": "german", "el": "greek", "nb": "norwegian", "ja": JAPANESE}


def fill_languages(value: Any) -> frozenset[str]:
    """The languages (by code) the daily fill is on for, from the setting as saved: true or false for all of them, or
    `{"on": bool, "languages": {code: bool}}`, where a language's own choice comes before `on` and neither is off."""
    if isinstance(value, bool):
        return frozenset(FILL_LANGUAGES) if value else frozenset()
    if not isinstance(value, dict):
        return frozenset()
    own = value.get("languages")
    own = own if isinstance(own, dict) else {}
    return frozenset(c for c in FILL_LANGUAGES if (own[c] if isinstance(own.get(c), bool) else value.get("on") is True))



def form_lines(language: Language, forms: list[tuple[str, frozenset[str]]], transform: Transform = _same,
               tables: tuple[Table, ...] | None = None) -> list[str]:
    """
    The Forms field's lines for one lemma, from its UniMorph forms in file order, by `tables` (the
    verb tables when none are given). A row takes the form with all of the row's features and the
    fewest others (the first, when several tie), so Polish's past "oni" (MASC;HUM) and "one"
    (neither) don't take each other's form.
    """
    lines = []
    for table in language.tables if tables is None else tables:
        for row in table.rows:
            matches = [(len(f - row.features), form) for form, f in forms if row.features <= f]
            if not matches:
                continue
            fewest = min(n for n, _ in matches)
            form = language.prefer([form for n, form in matches if n == fewest])
            # A reflexive's transform puts a command's pronoun where a command takes it, or gives nothing when it can't.
            shown = transform(f"{IMPERATIVE}:{row.label}" if table.group == IMPERATIVE else row.label, form)
            if shown:
                lines.append(f"{table.group} · {row.label}: {shown}")
    return lines


def rows_in(language: Language, tables: tuple[Table, ...] | None = None) -> int:
    return sum(len(t.rows) for t in (language.tables if tables is None else tables))


def lines_for(language: Language, entry: str, found: dict[str, list[tuple[str, frozenset[str]]]]) -> list[str]:
    """
    The Forms lines for an Entry, from the first lookup UniMorph has (`Language.lookups`), or none
    when that table is less than half full: a partial fill would stop a full one later, since a
    field with anything in it is never overwritten.
    """
    for lemma, transform in language.lookups(language.lemma(entry)):
        lines = form_lines(language, found.get(lemma, []), transform)
        if lines:
            return lines if len(lines) * 2 >= rows_in(language) else []
    return []


def lemmas_for(language: Language, entry: str) -> list[str]:
    """Every lemma `lines_for` may look up for an Entry, to read from UniMorph's file."""
    return [lemma for lemma, _ in language.lookups(language.lemma(entry))]


def noun_of(language: Language, entry: str, plural_only: bool = False) -> tuple[str, bool]:
    """
    The noun an Entry names, without a leading determiner or a bracketed note, and whether it names a plural: one with a
    plural determiner ("te buty"), or any Entry of a noun whose Gender says it's used only in the plural (`plural_only`).
    """
    word = re.sub(r"\s*\(.*?\)\s*$", "", entry).strip()
    first, _, rest = word.partition(" ")
    if rest and first.lower() in language.determiners:
        return rest.strip(), plural_only or first.lower() in language.plural_determiners
    return word, plural_only


def plural_only(gender: str) -> bool:
    """Whether a noun's Gender field says it's used only in the plural (pl, mpl, "m pl")."""
    return bool({"pl", "mpl"} & set(_plain(gender).lower().split()))


def plural_tables(language: Language) -> tuple[Table, ...]:
    """The noun tables with only their plural rows, for a noun whose Entry names a plural."""
    return tuple(Table(t.group, tuple(r for r in t.rows if r.label == PLURAL)) for t in language.noun_tables)


def noun_lines_for(language: Language, entry: str, found: dict[str, list[tuple[str, frozenset[str]]]],
                   plurals: dict[str, str], plural_only: bool = False) -> list[str]:
    """
    The Forms lines for a noun's Entry, or none when its table is less than half full (as for a
    verb). A plural Entry is looked up as the noun UniMorph lists it as the plural of (`plurals`,
    buty: but), else as itself, and takes only the plural rows.
    """
    word, plural = noun_of(language, entry, plural_only)
    tables = plural_tables(language) if plural else language.noun_tables
    lemma = plurals.get(word, word) if plural else word
    lines = form_lines(language, found.get(lemma, []), tables=tables)
    return lines if lines and len(lines) * 2 >= rows_in(language, tables) else []


def adjective_lines_for(language: Language, entry: str, found: dict[str, list[tuple[str, frozenset[str]]]]) -> list[str]:
    """The Forms lines for an adjective's Entry (without a bracketed note), or none when its table is less than half full."""
    word = re.sub(r"\s*\(.*?\)\s*$", "", entry).strip()
    lines = form_lines(language, found.get(word, []), tables=language.adjective_tables)
    return lines if lines and len(lines) * 2 >= rows_in(language, language.adjective_tables) else []


# UniMorph's part of speech for an adjective.
ADJECTIVE_POS = "ADJ"
# An adjective's comparative and superlative (større, ωραιότερος) are words of their own, never a line.
DEGREES = frozenset({"CMPR", "SPRL"})


def _alternatives(features: frozenset[str]) -> frozenset[str]:
    """A form's features with each "A+B" also read as A and as B: Bokmål's store is "DEF;SG+PL", the definite and the plural."""
    return features | {part for f in features if "+" in f for part in f.split("+")}


def _part(p: Path) -> Path:
    """Where a download into `p` is written before it's moved there: a name of its own, so the tool
    and the daily fill fetching the same file at once don't write into one file."""
    return p.with_name(f"{p.name}.{secrets.token_hex(4)}.part")


@dataclass
class UniMorph:
    """UniMorph's files, downloaded into `folder` on first use. `fetch` is replaceable for the tests."""

    folder: Path
    fetch: Callable[[str, Path], None] = field(default=lambda url, dest: _download(url, dest))
    # Each language's analogy for its irregular forms, learned once from its file (`analogy`).
    _analogies: dict[str, Analogy] = field(default_factory=dict)
    # The (language, word) pages kaikki.org didn't answer for the last time they were asked for.
    _unanswered: set[tuple[str, str]] = field(default_factory=set)

    def path(self, code: str) -> Path:
        p = self.folder / f"{code}.tsv"
        if not p.exists():
            self.folder.mkdir(parents=True, exist_ok=True)
            tmp = _part(p)
            try:
                self.fetch(SOURCE_URL.format(code=code), tmp)
            except BaseException:
                tmp.unlink(missing_ok=True)
                raise
            tmp.replace(p)
            # The name it had before a download was checked for being whole: one cut short was kept for good.
            (self.folder / code).unlink(missing_ok=True)
        return p

    def forms_of(self, code: str, lemmas: Iterable[str], pos: str = "V") -> dict[str, list[tuple[str, frozenset[str]]]]:
        """
        Each lemma's forms as a `pos` ("V", "N", "ADJ"), in file order. Lemmas the file doesn't have are missing from the
        result. A verb's participle is a verb's form, though Norwegian's and German's files tag it V.PTCP alone. An adjective's comparative and superlative are left out (`DEGREES`), and its "SG+PL" read as both (`_alternatives`).
        """
        wanted = set(lemmas)
        kinds = VERBISH if pos == "V" else {pos}
        out: dict[str, list[tuple[str, frozenset[str]]]] = {}
        for lemma, form, features in self._lines(code):
            if lemma in wanted and kinds & features:
                if pos == ADJECTIVE_POS:
                    if features & DEGREES:
                        continue
                    features = _alternatives(features)
                out.setdefault(lemma, []).append((form, features))
        return out

    def analogy(self, language: Language) -> Analogy:
        """What's regular for each of a language's verb lines (irregular.py), learned from its whole file the first time it's asked for."""
        if language.code not in self._analogies:
            rows = [(f"{t.group} · {r.label}", r.features) for t in language.tables for r in t.rows]
            self._analogies[language.code] = Analogy.build(rows, self._lines(language.code), language.prefer, language.separable)
        return self._analogies[language.code]

    def noun_analogy(self, language: Language) -> Analogy:
        """What's regular for each of a language's noun lines, learned as `analogy` learns a verb's (irregular.py)."""
        key = f"{language.code}:N"
        if key not in self._analogies:
            rows = [(f"{t.group} · {r.label}", r.features) for t in language.noun_tables for r in t.rows]
            self._analogies[key] = Analogy.build(rows, self._lines(language.code), language.prefer, kinds=NOUNISH, condition=NOUN_CONDITION)
        return self._analogies[key]

    def plurals_of(self, code: str, words: Iterable[str]) -> dict[str, str]:
        """The noun each word is the nominative plural of (buty: but), for the words the file has as one."""
        wanted = set(words)
        out: dict[str, str] = {}
        for lemma, form, features in self._lines(code):
            if form in wanted and form not in out and {"N", "NOM", "PL"} <= features:
                out[form] = lemma
        return out

    def kaikki_page(self, language: str, word: str) -> str:
        """A word's kaikki.org page (`language` as it names it), from the cache while it's fresh; empty with none."""
        return self._kaikki_page(language, word)

    def kaikki_nouns(self, language: str, words: Iterable[str], unstress: bool = False) -> dict[str, list[tuple[str, frozenset[str]]]]:
        """Each word's noun forms from kaikki.org (`language` as it names it), for the words it has a table for."""
        out: dict[str, list[tuple[str, frozenset[str]]]] = {}
        for word in words:
            found = kaikki_noun_forms(self._kaikki_page(language, word), unstress)
            if found:
                out[word] = found
        return out

    def kaikki_adjectives(self, language: str, words: Iterable[str], unstress: bool = False) -> dict[str, list[tuple[str, frozenset[str]]]]:
        """Each word's adjective forms from kaikki.org (`language` as it names it), for the words it has a table for."""
        out: dict[str, list[tuple[str, frozenset[str]]]] = {}
        for word in words:
            found = kaikki_adjective_forms(self._kaikki_page(language, word), unstress)
            if found:
                out[word] = found
        return out

    def kaikki_verbs(self, language: Language, words: Iterable[str]) -> dict[str, Forms]:
        """Each verb's forms from kaikki.org as UniMorph would have them, for the words it has a table for."""
        out: dict[str, Forms] = {}
        if language.kaikki_verbs is None:
            return out
        name, read = language.kaikki_verbs
        for word in words:
            page = self._kaikki_page(name, word)
            found = kaikki_verb_forms(page, read)
            active = kaikki_active_of(page) if not found and language.kaikki_passive else ""
            if active and language.kaikki_passive:
                found = kaikki_verb_forms(self._kaikki_page(name, active), language.kaikki_passive)
                if self.unanswered(name, [active]):
                    self._unanswered.add((name, word))
            if found:
                out[word] = found
        return out

    def kaikki_page_checked(self, language: str, word: str) -> str:
        """`kaikki_page`, raising OSError when kaikki.org couldn't be reached (its having no page is still empty)."""
        return self._kaikki_page(language, word, strict=True)

    def unanswered(self, language: str, words: Iterable[str]) -> bool:
        """Whether kaikki.org couldn't be reached for any of `words`, so its having nothing for them isn't known."""
        return any((language, w) in self._unanswered for w in words)

    def _kaikki_page(self, language: str, word: str, strict: bool = False) -> str:
        """A word's kaikki.org page, from the cache while it's fresh; empty when there's none, or (unless `strict`) it couldn't be fetched."""
        q = lambda part: urllib.parse.quote(part, safe="")  # noqa: E731
        p = self.folder / "kaikki" / q(language) / f"{q(word)}.jsonl"
        if p.exists() and time.time() - p.stat().st_mtime < KAIKKI_FRESH:
            return p.read_text(encoding="utf-8")
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = _part(p)
        self._unanswered.add((language, word))  # until it answers, below
        try:
            self.fetch(KAIKKI_URL.format(language=q(language), a=q(word[:1]), ab=q(word[:2]), word=q(word)), tmp)
        except urllib.error.HTTPError as e:
            if e.code != 404:
                log.warning("kaikki.org answered %s for %s", e.code, word)
                tmp.unlink(missing_ok=True)
                if strict:
                    raise
                return ""
            tmp.write_text("", encoding="utf-8")  # kept, so a word it doesn't have isn't asked for daily
        except OSError as e:
            log.warning("couldn't reach kaikki.org for %s: %s", word, e)
            tmp.unlink(missing_ok=True)
            if strict:
                raise
            return ""  # not kept: asked for again next time
        self._unanswered.discard((language, word))
        tmp.replace(p)
        return p.read_text(encoding="utf-8")

    def _lines(self, code: str) -> Iterable[tuple[str, str, frozenset[str]]]:
        with self.path(code).open(encoding="utf-8") as f:
            for line in f:
                parts = line.rstrip("\n").split("\t")
                if len(parts) >= 3:
                    yield parts[0], parts[1], frozenset(parts[2].split(";"))


def kaikki_noun_forms(page: str, unstress: bool = False) -> list[tuple[str, frozenset[str]]]:
    """
    The noun on a kaikki.org page with the fullest declension table, as UniMorph-style forms
    (`czasu`, {N, GEN, SG}), in the table's order, so `form_lines` reads them as it reads UniMorph's.
    The fullest, as a page can hold several nouns spelled alike: para is "steam" (no plural) before
    "couple". A form with one case and one number is kept, unless it's tagged as something other
    than the word's standard form (`KAIKKI_SKIP`). With `unstress`, stress marks come off the forms
    (ё stays: it is a letter). A form with a ⟐ is Russian's romanized twin of the line before it.
    """
    best: list[tuple[str, frozenset[str]]] = []
    for line in page.splitlines():
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        if not isinstance(entry, dict) or entry.get("pos") != "noun":
            continue
        out = []
        for f in entry.get("forms", []):
            tags = set(f.get("tags") or [])
            form = str(f.get("form", "")).strip()
            if form in EMPTY_CELLS or tags & KAIKKI_SKIP or "⟐" in form:
                continue
            if unstress:
                form = form.replace(STRESS_MARK, "")
            features = {KAIKKI_FEATURES[t] for t in tags if t in KAIKKI_FEATURES}
            if len(features & KAIKKI_CASES) == 1 and len(features - KAIKKI_CASES) == 1:
                out.append((form, frozenset({"N", *features})))
        if len({f for _, f in out}) > len({f for _, f in best}):
            best = out
    return best


# Wiktextract's tags saying a sense of a noun has no plural, or hardly uses one (mleko, мясо: "uncountable, usually").
UNCOUNTABLE = frozenset({"uncountable", "singular-only", "singulare-tantum", "no-plural"})


def kaikki_rare_plural(page: str) -> tuple[bool, dict[frozenset[str], str]]:
    """
    What a kaikki.org page says about a noun's plural: whether the noun is uncountable, and the cells of its table with
    no form in use, by case and number as UniMorph's features ({N, GEN, PL}), each EMPTY (υγεία's genitive plural is a
    dash) or RARE (a form with Wiktionary's * or ⟐, which mark one hardly anyone uses: мясо's whole plural). Uncountable
    is every noun on the page with a table being so: most of its senses tagged uncountable (mleko: five of six), its
    plural said to be rare (ζάχαρη), or no plural in its table at all. A page with a countable noun of the same spelling
    beside it (para: "steam" and "couple") is not, and a cell counts only when no noun on the page has a form for it.
    """
    uncountable: list[bool] = []
    unused: dict[frozenset[str], str] = {}
    filled: set[frozenset[str]] = set()
    for line in page.splitlines():
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        if not isinstance(entry, dict) or entry.get("pos") != "noun":
            continue
        cells = plural = rare = False
        for f in entry.get("forms", []):
            tags = set(f.get("tags") or [])
            form = str(f.get("form", "")).strip()
            features = frozenset({KAIKKI_FEATURES[t] for t in tags if t in KAIKKI_FEATURES})
            if "plural" in tags and not features & KAIKKI_CASES and ("rare" in tags or "rare" in form.split()):
                rare = True  # the head's "plural ζάχαρες (is rare)"
            if tags & KAIKKI_SKIP or len(features & KAIKKI_CASES) != 1 or len(features - KAIKKI_CASES) != 1:
                continue
            cells = True
            cell = frozenset({"N", *features})
            if form in EMPTY_CELLS:
                unused.setdefault(cell, EMPTY)
            elif "⟐" in form or form.startswith("*"):
                unused[cell] = RARE
            else:
                filled.add(cell)
                plural = plural or "PL" in features
        if not cells:
            continue  # a page's noun with no table (a form of another word) says nothing about this one
        senses = [set(s.get("tags") or []) for s in entry.get("senses", []) if isinstance(s, dict)]
        mostly = bool(senses) and sum(1 for t in senses if t & UNCOUNTABLE) * 2 > len(senses)
        uncountable.append(mostly or rare or not plural or bool(set(entry.get("tags") or []) & UNCOUNTABLE))
    return bool(uncountable) and all(uncountable), {cell: kind for cell, kind in unused.items() if cell not in filled}


# What `kaikki_rare_plural` says of a cell: left empty, or holding a form marked as hardly used.
EMPTY = "empty"
RARE = "rare"


# Wiktextract's tags for an adjective's gender and animacy, as UniMorph's features. Polish's virile ("nowi") is a
# masculine of people, which UniMorph writes MASC;HUM.
KAIKKI_ADJECTIVE_FEATURES = {"masculine": ("MASC",), "feminine": ("FEM",), "neuter": ("NEUT",), "animate": ("ANIM",),
                             "inanimate": ("INAN",), "virile": ("MASC", "HUM")}
# An adjective's forms that are no line's: its comparative and superlative, Russian's short forms, and the rest of a page's head.
KAIKKI_ADJECTIVE_SKIP = KAIKKI_SKIP | {"comparative", "superlative", "short-form", "canonical", "adverb", "abstract-noun", "class"}


def kaikki_adjective_forms(page: str, unstress: bool = False) -> list[tuple[str, frozenset[str]]]:
    """
    The adjective on a kaikki.org page with the fullest declension table, as UniMorph-style forms (`dobrej`,
    {ADJ, FEM, GEN, SG}), in the table's order. A form with a gender and no number is singular (Russian's table
    names only the plural's number), and one with no case is Polish's nominative, which Wiktextract leaves unread
    ("error-unrecognized-form"). With `unstress`, stress marks come off the forms.
    """
    best: list[tuple[str, frozenset[str]]] = []
    for line in page.splitlines():
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        if not isinstance(entry, dict) or entry.get("pos") != "adj":
            continue
        out = []
        for f in entry.get("forms", []):
            tags = set(f.get("tags") or [])
            form = str(f.get("form", "")).strip()
            if form in EMPTY_CELLS or tags & KAIKKI_ADJECTIVE_SKIP or "⟐" in form:
                continue
            if unstress:
                form = form.replace(STRESS_MARK, "")
            features = {KAIKKI_FEATURES[t] for t in tags if t in KAIKKI_FEATURES}
            features |= {x for t in tags if t in KAIKKI_ADJECTIVE_FEATURES for x in KAIKKI_ADJECTIVE_FEATURES[t]}
            if not features & KAIKKI_CASES and "error-unrecognized-form" in tags:
                features.add("NOM")
            if "PL" not in features and features & {"MASC", "FEM", "NEUT"}:
                features.add("SG")
            if len(features & KAIKKI_CASES) == 1 and features & {"SG", "PL"}:
                out.append((form, frozenset({ADJECTIVE_POS, *features})))
        if len({f for _, f in out}) > len({f for _, f in best}):
            best = out
    return best


def kaikki_verb_forms(page: str, read: Callable[[list[tuple[str, set[str]]]], Forms]) -> Forms:
    """
    The verb on a kaikki.org page with the fullest table, as `read` (a language's reader) turns its forms into
    UniMorph's, in the table's order. The fullest, as a page can hold several verbs spelled alike (the first of
    them, when they tie). A pronunciation listed among the forms (French's mɑ̃ʒ beside mange) follows the
    spelling it belongs to, so the first form of a row is the one written.
    """
    best: Forms = []
    for line in page.splitlines():
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        if not isinstance(entry, dict) or entry.get("pos") != "verb":
            continue
        forms = [(str(f.get("form", "")).strip(), set(f.get("tags") or [])) for f in entry.get("forms", []) if isinstance(f, dict)]
        # A cell the table leaves empty is a dash (falloir has no "je").
        out = read([(form, tags) for form, tags in forms if form and form != "-"])
        if len({f for _, f in out}) > len({f for _, f in best}):
            best = out
    return best


def kaikki_active_of(page: str) -> str:
    """The active verb a kaikki.org page for a passive one names (ντύνομαι's page names ντύνω), or nothing."""
    for line in page.splitlines():
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        if not isinstance(entry, dict) or entry.get("pos") != "verb":
            continue
        for f in entry.get("forms", []):
            if isinstance(f, dict) and f.get("tags") == ["active"] and str(f.get("form", "")).strip():
                return str(f["form"]).strip()
    return ""


def _download(url: str, dest: Path) -> None:
    """Downloads `url` into `dest`, raising OSError when it can't, a connection dropped partway included:
    a read in pieces ends there as at the end of the file, with only the length left over to tell them apart."""
    log.info("downloading %s", url)
    try:
        with urllib.request.urlopen(url, timeout=120) as r, dest.open("wb") as f:  # noqa: S310 - a fixed https URL
            while chunk := r.read(1 << 20):
                f.write(chunk)
            if r.length:
                raise OSError(f"the download stopped {r.length} bytes short")
    except http.client.HTTPException as e:  # an answer sent in chunks, cut short
        raise OSError(f"the download stopped partway: {e}") from e


# ---- which notes ----

TAG = re.compile(r"<[^>]+>")


def _plain(html: str) -> str:
    return re.sub(r"\s+", " ", TAG.sub(" ", html.replace("&nbsp;", " "))).strip()


VERB = "verb"
NOUN = "noun"
ADJECTIVE = "adjective"


@dataclass
class Candidate:
    note_id: int
    word: str
    language: str  # a TABLES key, or JAPANESE
    pos: str = VERB  # VERB, NOUN or ADJECTIVE
    reading: str = ""  # a Japanese verb's KanaReading
    # The groups a verb's Forms field already has ("present", "preterite"), for one filled before its language's
    # table gained a group: only the groups it lacks are added (`groups_in`, `survey`). Empty for an empty field.
    have: frozenset[str] = frozenset()
    # A noun with only a plural in use (Gender pl or mpl: pierogi, lody), whose Entry names a plural with no
    # determiner to say so: it takes the plural rows, as "te buty" does (`noun_of`).
    plural: bool = False


@dataclass
class Survey:
    candidates: list[Candidate]
    # Verbs, nouns and adjectives with an empty Forms field in a language there's no table for yet, by
    # language ("thai") for verbs, "<language> nouns" for nouns and "<language> adjectives" for adjectives.
    unsupported: dict[str, int]


def _pos_of(note: Any) -> str:
    """VERB, NOUN or ADJECTIVE, by the PartOfSpeech field first, then the tags."""
    said = _plain(note["PartOfSpeech"]).lower() if "PartOfSpeech" in note else ""
    if said in (VERB, NOUN, ADJECTIVE):
        return said
    return VERB if note.has_tag(VERB) else ADJECTIVE if note.has_tag(ADJECTIVE) else NOUN


def tables_for(language: Language, pos: str) -> tuple[Table, ...]:
    """A language's tables for a part of speech: none where it has no table for it yet."""
    return language.tables if pos == VERB else language.noun_tables if pos == NOUN else language.adjective_tables


_LINE_BREAK = re.compile(r"<br\s*/?>|\n")


def groups_in(field: str) -> dict[str, int]:
    """The groups a Forms field's lines are under ("present · yo: espero" is under "present"), each with how many lines it has."""
    out: dict[str, int] = {}
    for line in _LINE_BREAK.split(field):
        group, dot, _rest = _plain(line).partition(" · ")
        if dot and group:
            out[group] = out.get(group, 0) + 1
    return out


def lacks_groups(language: Language, field: str) -> frozenset[str] | None:
    """
    The groups a filled verb's Forms field has, when its language's table has a group it lacks and the field holds
    at least half of the table's other lines: a table filled before the language gained a tense. None otherwise, so a
    field the learner cut down to a few lines of their own, or wrote in a shape of their own, is left as it is.
    """
    have = groups_in(field)
    missing = [t for t in language.tables if t.group not in have]
    if not missing or len(missing) == len(language.tables):
        return None
    others = sum(len(t.rows) for t in language.tables if t.group in have)
    return frozenset(have) if sum(have[t.group] for t in language.tables if t.group in have) * 2 >= others else None


def survey(col: Collection, query: str = "") -> Survey:
    """Omnilanguage verbs, nouns and adjectives with an empty Forms field, matching `query` (Anki's search syntax), and the verbs
    whose filled field lacks a group its language's table has since gained (`lacks_groups`)."""
    nt = col.models.by_name(NOTE_TYPE)
    if nt is None or FIELD not in col.models.field_names(nt):
        raise MissingField()
    search = (f'"note:{NOTE_TYPE}" "{FIELD}:" (PartOfSpeech:verb OR tag:verb OR PartOfSpeech:noun OR tag:noun'
              ' OR PartOfSpeech:adjective OR tag:adjective)')
    if query.strip():
        search += f" ({query})"
    candidates: list[Candidate] = []
    unsupported: dict[str, int] = {}
    for nid in col.find_notes(search):
        note = col.get_note(nid)
        lang = LANGUAGE_NAMES.get(_plain(note["Language"]).lower(), "") if "Language" in note else ""
        word = _plain(note["Entry"]) if "Entry" in note else ""
        if not word:
            continue
        pos = _pos_of(note)
        if lang == JAPANESE and pos in (VERB, ADJECTIVE):
            reading = omnilanguage.first_reading(note["KanaReading"]) if "KanaReading" in note else ""
            candidates.append(Candidate(nid, word, lang, pos, reading))
        elif lang in TABLES and tables_for(TABLES[lang], pos):
            candidates.append(Candidate(nid, word, lang, pos, plural=pos == NOUN and plural_only(note["Gender"] if "Gender" in note else "")))
        else:
            name = (_plain(note["Language"]).lower() if "Language" in note else "") or "(no language)"
            key = name if pos == VERB else f"{name} {pos}s"
            unsupported[key] = unsupported.get(key, 0) + 1
    filled = f'"note:{NOTE_TYPE}" -"{FIELD}:" (PartOfSpeech:verb OR tag:verb)'
    if query.strip():
        filled += f" ({query})"
    for nid in col.find_notes(filled):
        note = col.get_note(nid)
        lang = LANGUAGE_NAMES.get(_plain(note["Language"]).lower(), "") if "Language" in note else ""
        word = _plain(note["Entry"]) if "Entry" in note else ""
        if not word or lang not in TABLES or not TABLES[lang].tables or _pos_of(note) != VERB:
            continue
        have = lacks_groups(TABLES[lang], note[FIELD])
        if have is not None:
            candidates.append(Candidate(nid, word, lang, VERB, have=have))
    return Survey(candidates, unsupported)


class MissingField(Exception):
    """The Omnilanguage note type has no Forms field yet."""

    MESSAGE = (
        "The Omnilanguage note type has no Forms field yet. Add it with add_field (note_type Omnilanguage, "
        "field Forms). That makes every device download the whole collection, so ask the user to sync "
        "Anki, AnkiMobile and Franki first."
    )


@dataclass
class Planned:
    note_id: int
    word: str
    lines: list[str]
    # Lines to add after the ones a filled field already has (a group its table gained), never in their place.
    added: bool = False
    # A noun's plural forms written unmarked though irregular, as too rare to ask, each with why (`RarePlurals`).
    rare: dict[str, str] = field(default_factory=dict)


def added_lines(language: Language, entry: str, found: dict[str, list[tuple[str, frozenset[str]]]], have: frozenset[str]) -> list[str]:
    """The lines of the groups a filled verb lacks, from the first lookup UniMorph has; none when it has none of them."""
    tables = tuple(t for t in language.tables if t.group not in have)
    for lemma, transform in language.lookups(language.lemma(entry)):
        if found.get(lemma):
            return form_lines(language, found[lemma], transform, tables)
    return []


@dataclass
class FillPlan:
    filled: list[Planned]
    not_found: list[str]
    unsupported: dict[str, int]
    # Candidates beyond the limit, for the next call.
    remaining: int
    # Why the Japanese verbs among them weren't conjugated (Read & Listen out of reach), if they weren't.
    japanese_skipped: str = ""
    # Words kaikki.org couldn't be reached for: left empty, so the next fill asks again. Filled without it, a word
    # would keep UniMorph's older form (duży's virile plural as duży), as a filled field is never read again.
    unanswered: list[str] = field(default_factory=list)


def plan(survey_: Survey, unimorph: UniMorph, limit: int | None) -> FillPlan:
    """What filling would write: each candidate's lines, up to `limit` notes that have some (`cut`), reading only the files needed."""
    by_lang: dict[str, list[Candidate]] = {}
    for c in survey_.candidates:
        by_lang.setdefault(c.language, []).append(c)
    filled: list[Planned] = []
    not_found: list[str] = []
    unanswered: list[str] = []
    rare = RarePlurals(unimorph)
    for lang, cs in by_lang.items():
        if lang == JAPANESE:
            continue  # conjugated by Read & Listen's server (`japanese_lines`)
        language = TABLES[lang]
        verbs = [c for c in cs if c.pos == VERB]
        nouns = [noun_of(language, c.word, c.plural) for c in cs if c.pos == NOUN]
        found = unimorph.forms_of(language.code, (lemma for c in verbs for lemma in lemmas_for(language, c.word))) if verbs else {}
        plurals = unimorph.plurals_of(language.code, (w for w, plural in nouns if plural)) if any(p for _, p in nouns) else {}
        found_nouns = unimorph.forms_of(language.code, {w for w, _ in nouns} | set(plurals.values()), pos="N") if nouns else {}
        adjectives = [bare_adjective(c.word) for c in cs if c.pos == ADJECTIVE]
        # An adjective is read from kaikki.org first where it has one: UniMorph's older copy lacks common ones (хороший,
        # μεγάλος) and has some wrong (duży's virile plural as duży). UniMorph's file is the fallback.
        found_adjectives = unimorph.kaikki_adjectives(language.kaikki, adjectives, language.kaikki_unstress) if adjectives and language.kaikki else {}
        lacking_adjectives = [a for a in adjectives if not adjective_lines_for(language, a, found_adjectives)]
        if lacking_adjectives:
            found_adjectives = {**found_adjectives, **unimorph.forms_of(language.code, lacking_adjectives, pos=ADJECTIVE_POS)}
        lines = {c.note_id: (added_lines(language, c.word, found, c.have) if c.have else lines_for(language, c.word, found)) if c.pos == VERB
                 else noun_lines_for(language, c.word, found_nouns, plurals, c.plural) if c.pos == NOUN
                 else adjective_lines_for(language, c.word, found_adjectives)
                 for c in cs}
        # Verbs UniMorph lacks, from kaikki.org, read into the same forms so the lines come out the same.
        lacking = [c for c in verbs if not lines[c.note_id]]
        if lacking and language.kaikki_verbs:
            pages = unimorph.kaikki_verbs(language, {lemma for c in lacking for lemma in lemmas_for(language, c.word)})
            for c in lacking:
                lines[c.note_id] = added_lines(language, c.word, pages, c.have) if c.have else lines_for(language, c.word, pages)
        # A verb's irregular forms are marked, for Franki's verb cards (irregular.py).
        if verbs:
            analogy = unimorph.analogy(language)
            for c in verbs:
                lines[c.note_id] = mark_verb(language, analogy, c.word, lines[c.note_id])
        # Nouns UniMorph lacks, from kaikki.org: a plural Entry as the word itself (drzwi's page is its plural).
        missing = [c for c in cs if c.pos == NOUN and not lines[c.note_id]]
        if missing and language.kaikki:
            pages = unimorph.kaikki_nouns(language.kaikki, {noun_of(language, c.word)[0] for c in missing}, language.kaikki_unstress)
            for c in missing:
                lines[c.note_id] = noun_lines_for(language, c.word, pages, {}, c.plural)
        # A noun's irregular forms are marked, for Franki's noun cards, in the languages with case cards (`NOUN_MARKS`).
        # A rare plural (a mass noun's) is left unmarked and said (`RarePlurals`).
        held: dict[int, dict[str, str]] = {}
        if lang in NOUN_MARKS and any(c.pos == NOUN and lines[c.note_id] for c in cs):
            noun_analogy = unimorph.noun_analogy(language)
            for c in cs:
                if c.pos == NOUN and lines[c.note_id]:
                    lines[c.note_id], held[c.note_id] = mark_noun(language, noun_analogy, c.word, lines[c.note_id], rare)
        for c in cs:
            if waits_for_kaikki(language, c, unimorph, lines[c.note_id], held.get(c.note_id, {})):
                unanswered.append(c.word)
            elif lines[c.note_id]:
                filled.append(Planned(c.note_id, c.word, lines[c.note_id], added=bool(c.have), rare=held.get(c.note_id, {})))
            elif not c.have:
                # A filled verb UniMorph has nothing more for is not "not found": it has its forms.
                not_found.append(c.word)
    return cut(FillPlan(filled, not_found, survey_.unsupported, 0, unanswered=unanswered), limit)


def bare_adjective(entry: str) -> str:
    """An adjective's Entry without a note in parentheses after it: nowy (new) is nowy."""
    return re.sub(r"\s*\(.*?\)\s*$", "", entry).strip()


def waits_for_kaikki(language: Language, c: Candidate, unimorph: UniMorph, lines: list[str], held: dict[str, str]) -> bool:
    """Whether a word is left for the next fill because kaikki.org couldn't be reached and has a say in its lines."""
    if c.pos == ADJECTIVE:
        return bool(language.kaikki) and unimorph.unanswered(language.kaikki, [bare_adjective(c.word)])
    if c.pos == NOUN:
        word = noun_of(language, c.word)[0]
        if RARE_UNCHECKED.format(word=word) in held.values():
            return True
        return not lines and bool(language.kaikki) and unimorph.unanswered(language.kaikki, [word])
    return not lines and not c.have and language.kaikki_verbs is not None and unimorph.unanswered(language.kaikki_verbs[0], lemmas_for(language, c.word))


def base_lemma(language: Language, entry: str) -> str:
    """The verb an Entry's forms are compared with: its last lookup, the base verb of a reflexive (vengar for vengarse)."""
    return lemmas_for(language, entry)[-1]


def mark_verb(language: Language, analogy: Analogy, entry: str, lines: list[str]) -> list[str]:
    """A verb's Forms lines with its irregular forms marked (irregular.py)."""
    lemma = base_lemma(language, entry)
    return marked_lines(lines, lambda key, answer: analogy.irregular(key, lemma, answer))


# The languages whose nouns' irregular forms are marked: the ones Franki has case cards for (src/tools/caseCards.ts).
# German has none: its case is in the article (the article and adjective cards), and its plural is on the word's own card.
NOUN_MARKS = frozenset({"polish", "russian", "greek"})


# Why a plural form that would be marked is left unmarked (`RarePlurals`), for the tools' rare_plural_skipped.
RARE_STAR = "Wiktionary writes this plural with *: hardly anyone uses it"
RARE_UNCOUNTABLE = "Wiktionary gives {word} as uncountable, so its plural is rarely used"
RARE_EMPTY = "Wiktionary's table for {word} has no {form}"
RARE_CELL = "Wiktionary's table for {word} marks its {form} as hardly used"
RARE_UNCHECKED = "kaikki.org couldn't be reached to check whether {word}'s plural is in use. It is checked again next time"


@dataclass
class RarePlurals:
    """
    Which of a noun's plural forms are too rare to mark (a mass noun's: mleko's mlek, мясо's мяс), from the form's own *
    and the noun's kaikki.org page (`kaikki_rare_plural`). Once one page can't be fetched the rest aren't tried, so a
    run with kaikki.org down doesn't wait out a timeout per noun; those nouns' plurals are held back too, and checked
    again next time.
    """

    unimorph: UniMorph
    unreachable: bool = False

    def reasons(self, language: Language, word: str, answers: dict[str, str], keys: list[str]) -> dict[str, str]:
        """Why each of `keys` (plural lines that would be marked) is left unmarked, for the ones that are."""
        out = {k: RARE_STAR for k in keys if answers.get(k, "").startswith("*")}
        rest = [k for k in keys if k not in out]
        if not rest or not language.kaikki:
            return out
        page = None
        if not self.unreachable:
            try:
                page = self.unimorph.kaikki_page_checked(language.kaikki, word)
            except OSError:
                self.unreachable = True
        if page is None:
            return {**out, **dict.fromkeys(rest, RARE_UNCHECKED.format(word=word))}
        uncountable, cells = kaikki_rare_plural(page)
        kinds = {f"{t.group} · {r.label}": cells[r.features] for t in language.noun_tables for r in t.rows if r.features in cells}
        for k in rest:
            if uncountable:
                out[k] = RARE_UNCOUNTABLE.format(word=word)
            elif k in kinds:
                out[k] = (RARE_EMPTY if kinds[k] == EMPTY else RARE_CELL).format(word=word, form=k.replace(" · ", " "))
        return out


def mark_noun(language: Language, analogy: Analogy, entry: str, lines: list[str], rare: RarePlurals | None,
              skip: frozenset[str] = frozenset()) -> tuple[list[str], dict[str, str]]:
    """
    A noun's Forms lines with its irregular forms marked (irregular.py), and the plural forms left unmarked as too rare
    to ask (`RarePlurals`; none checked without one), each with why. A noun with only a plural is left as it is: its
    forms aren't made from a nominative singular. A line holding HTML of its own, or keyed in `skip`, is left alone.
    """
    word, plural = noun_of(language, entry)
    plain = [_plain(line) for line in lines]
    if plural or not any(" · singular:" in line for line in plain):
        return lines, {}
    judge = noun_irregular(analogy, word, plain)
    answers = {k: a for k, _, a in (line.partition(": ") for line in plain)}

    def wanted(key: str, answer: str) -> bool:
        return _label(key) not in skip and not TAG.search(answer) and judge(key, answer)
    after = marked_lines(lines, wanted)
    plurals = [k for k in changed_keys(lines, after) if k.endswith(f" · {PLURAL}")]
    held = rare.reasons(language, word, answers, plurals) if rare and plurals else {}
    if held:
        after = marked_lines(lines, lambda key, answer: key not in held and wanted(key, answer))
    return after, held


def changed_keys(before: list[str], after: list[str]) -> list[str]:
    """The keys ("genitive · plural") of the lines that differ between two versions of a field's lines."""
    return [_plain(line).partition(": ")[0] for line, was in zip(after, before, strict=True) if line != was]


def cut(fill_: FillPlan, limit: int | None) -> FillPlan:
    """`fill_` with at most `limit` notes to write. The limit counts only notes that have lines, as
    pronunciation's does: words the tables lack stay empty and would come first every time, so a
    limit taken off the candidates would end up filling nothing, call after call."""
    if limit is None or len(fill_.filled) <= limit:
        return fill_
    return replace(fill_, filled=fill_.filled[:limit], remaining=fill_.remaining + len(fill_.filled) - limit)


def apply(col: Collection, fill: FillPlan) -> int:
    """Writes the planned lines, as Anki writes a field (lines joined by <br>), into fields still empty, and a gained group's lines after the ones a filled field has."""
    notes = []
    for p in fill.filled:
        try:
            note = col.get_note(p.note_id)
        except NotFoundError:
            continue  # deleted while its forms were looked up: the rest are still written
        if FIELD not in note:
            continue
        if p.added:
            # Only the groups still missing, after the lines already there: one added meanwhile is not added twice.
            have = groups_in(note[FIELD])
            more = [line for line in p.lines if line.partition(" · ")[0] not in have]
            if not have or not more:
                continue
            note[FIELD] = "<br>".join([note[FIELD], *more])
            notes.append(note)
            continue
        if _plain(note[FIELD]):
            continue  # filled meanwhile, here or on another device
        note[FIELD] = "<br>".join(p.lines)
        notes.append(note)
    if notes:
        col.update_notes(notes)
    return len(notes)


# ---- marking the irregular forms of verbs filled before marks existed ----


@dataclass
class Marking:
    note_id: int
    word: str
    # The field as it was read, so a field changed meanwhile isn't written over.
    before: str
    after: str
    # The lines newly marked, by key ("preterite · yo").
    marked: list[str]
    # Plural forms left unmarked as too rare to ask, each with why (`RarePlurals`), and the forms the call said to skip.
    rare: dict[str, str] = field(default_factory=dict)
    skipped: list[str] = field(default_factory=list)


def mark_survey(col: Collection, query: str = "") -> list[tuple[int, str, str, str]]:
    """Omnilanguage verbs with a filled Forms field in a language whose forms are marked: (note id, Entry, language, field)."""
    nt = col.models.by_name(NOTE_TYPE)
    if nt is None or FIELD not in col.models.field_names(nt):
        raise MissingField()
    search = f'"note:{NOTE_TYPE}" -"{FIELD}:" (PartOfSpeech:verb OR tag:verb OR PartOfSpeech:noun)'
    if query.strip():
        search += f" ({query})"
    out = []
    for nid in col.find_notes(search):
        note = col.get_note(nid)
        lang = LANGUAGE_NAMES.get(_plain(note["Language"]).lower(), "") if "Language" in note else ""
        word = _plain(note["Entry"]) if "Entry" in note else ""
        pos = _pos_of(note)
        verb = pos == VERB and (lang == JAPANESE or (lang in TABLES and TABLES[lang].tables))
        # A noun with only a plural (Gender pl, mpl, m pl) isn't made from a nominative singular, so it's never marked.
        noun = pos == NOUN and lang in NOUN_MARKS and not plural_only(note["Gender"] if "Gender" in note else "")
        if word and (verb or noun):
            out.append((nid, word, lang, note[FIELD]) if verb else (nid, word, f"{lang}{NOUN_SUFFIX}", note[FIELD]))
    return out


# What `mark_survey` puts after a noun's language, so `plan_marks` reads it with the noun tables.
NOUN_SUFFIX = ":noun"


def plan_marks(found: list[tuple[int, str, str, str]], unimorph: UniMorph, skip: dict[int, frozenset[str]] | None = None,
               rare_ok: frozenset[int] = frozenset()) -> list[Marking]:
    """
    The verbs and nouns whose field gains a mark, each with its field as it would be, and the nouns whose only would-be
    marks are rare plurals (`RarePlurals`), with nothing to write. A line holding HTML of its own is left as it is, as
    is one `skip` names for its note (`skipped`). A noun in `rare_ok` has its rare plurals marked like any other form.
    """
    skip = skip or {}
    rare = RarePlurals(unimorph)
    out = []
    for nid, word, lang, field_ in found:
        lines = _LINE_BREAK.split(field_)
        skipping = skip.get(nid, frozenset())
        held: dict[str, str] = {}
        if lang.endswith(NOUN_SUFFIX):
            language = TABLES[lang.removesuffix(NOUN_SUFFIX)]
            after, held = mark_noun(language, unimorph.noun_analogy(language), word, lines, None if nid in rare_ok else rare, skipping)
            whole, _ = mark_noun(language, unimorph.noun_analogy(language), word, lines, None if nid in rare_ok else rare) if skipping else (after, {})
        else:
            if lang == JAPANESE:
                irregular = japanese_irregular(word)
            else:
                language, lemma = TABLES[lang], base_lemma(TABLES[lang], word)
                analogy = unimorph.analogy(language)
                irregular = lambda key, answer, a=analogy, w=lemma: a.irregular(key, w, answer)  # noqa: E731
            after = marked_lines(lines, lambda key, answer, f=irregular: _label(key) not in skipping and not TAG.search(answer) and f(key, answer))
            whole = marked_lines(lines, lambda key, answer, f=irregular: not TAG.search(answer) and f(key, answer)) if skipping else after
        marked = changed_keys(lines, after)
        skipped = [k for k in changed_keys(lines, whole) if _label(k) in skipping]
        if marked or held or skipped:
            out.append(Marking(nid, word, field_, "<br>".join(after), marked, held, skipped))
    return out


def apply_marks(col: Collection, marks: list[Marking]) -> int:
    """Writes the marked fields, each only if it still holds what was read (and differs from it)."""
    notes = []
    for m in marks:
        if m.after == m.before:
            continue
        try:
            note = col.get_note(m.note_id)
        except NotFoundError:
            continue
        if FIELD in note and note[FIELD] == m.before:
            note[FIELD] = m.after
            notes.append(note)
    if notes:
        col.update_notes(notes)
    return len(notes)


# ---- keeping forms unmarked ----


def _label(text: str) -> str:
    """A form's key as a caller may write it ("genitive · plural", "Genitive  ·  plural"), in the field's spelling."""
    return " · ".join(part.strip() for part in re.sub(r"\s+", " ", text).lower().split("·"))


def plan_unmarks(col: Collection, wanted: dict[int, list[str]], forget: bool) -> tuple[list[Marking], list[dict[str, Any]]]:
    """
    The Forms fields of the notes in `wanted` (note id: keys) with each named form kept unmarked (`keep_regular`: its
    irregular mark taken off, and no later run marks it), or with `forget`, no longer kept so marking judges it again;
    and each form that couldn't be, with why. A form already as asked is left as it is and reported.
    """
    changes: list[Marking] = []
    problems: list[dict[str, Any]] = []
    for nid, keys in wanted.items():
        try:
            note = col.get_note(nid)
        except NotFoundError:
            problems.append({"note_id": nid, "reason": "No note has this id."})
            continue
        if FIELD not in note or not _plain(note[FIELD]):
            problems.append({"note_id": nid, "reason": "This note has no Forms to unmark."})
            continue
        lines = _LINE_BREAK.split(note[FIELD])
        index = {_label(_plain(line).partition(": ")[0]): i for i, line in enumerate(lines) if ": " in _plain(line)}
        after = list(lines)
        done: list[str] = []
        for key in keys:
            i = index.get(_label(key))
            if i is None:
                problems.append({"note_id": nid, "form": key, "reason": "Forms has no line with this label (labels look like \"genitive · plural\")."})
                continue
            head, colon, answer = after[i].partition(": ")
            if forget:
                if not is_kept_regular(answer):
                    problems.append({"note_id": nid, "form": key, "reason": "This form isn't kept unmarked."})
                    continue
                after[i] = f"{head}{colon}{forget_regular(answer)}"
            else:
                if is_kept_regular(answer):
                    problems.append({"note_id": nid, "form": key, "reason": "This form is already kept unmarked."})
                    continue
                after[i] = f"{head}{colon}{keep_regular(answer)}"
            done.append(_plain(lines[i]).partition(": ")[0])
        if done:
            word = _plain(note["Entry"]) if "Entry" in note else ""
            changes.append(Marking(nid, word, note[FIELD], "<br>".join(after), done))
    return changes, problems


# ---- running it: the tools, and the daily fill ----

MAX_PER_CALL = 100
FIRST_RUN_DELAY = 10 * 60
EVERY = 24 * 60 * 60


@dataclass
class FillResult:
    plan: FillPlan
    written: int


async def japanese_lines(reader: ReaderClient | None, verbs: list[Candidate], fill_: FillPlan) -> None:
    """Adds the Japanese verbs' and adjectives' lines to `fill_`, from Read & Listen's /api/conjugations, or says
    why it couldn't (`japanese_skipped`); a word it can't conjugate is not found."""
    if not verbs:
        return
    try:
        if reader is None:
            raise ToolError("Read & Listen isn't connected to the MCP.")
        found: list[list[str] | None] = []
        for start in range(0, len(verbs), MAX_PER_CALL):
            batch = verbs[start : start + MAX_PER_CALL]
            body = {"verbs": [{"entry": c.word, "reading": c.reading} for c in batch]}
            found += (await reader.post("/api/conjugations", body))["forms"]
    except ToolError as e:
        fill_.japanese_skipped = f"{len(verbs)} Japanese verbs and adjectives were left empty: their forms come from Read & Listen. {e}"
        return
    for c, lines in zip(verbs, found, strict=True):
        if lines:
            fill_.filled.append(Planned(c.note_id, c.word, marked_lines(lines, japanese_irregular(c.word))))
        else:
            fill_.not_found.append(c.word)


async def fill(cm: CollectionManager, unimorph: UniMorph, query: str, limit: int | None, dry_run: bool,
               reader: ReaderClient | None = None, codes: frozenset[str] | None = None) -> FillResult:
    """Finds the notes (a read), works out their lines from UniMorph outside the lock (a download the first time),
    and Japanese verbs' from Read & Listen, then writes them. `codes` keeps to those languages (`FILL_LANGUAGES`)."""
    found = await cm.read(lambda col: survey(col, query))
    if codes is not None:
        wanted = {FILL_LANGUAGES[c] for c in codes}
        found.candidates = [c for c in found.candidates if c.language in wanted]
    planned = await anyio.to_thread.run_sync(plan, found, unimorph, None)
    await japanese_lines(reader, [c for c in found.candidates if c.language == JAPANESE], planned)
    planned = cut(planned, limit)
    if dry_run or not planned.filled:
        return FillResult(planned, 0)
    return FillResult(planned, await cm.write(lambda col: apply(col, planned)))


async def auto_fill_loop(cm: CollectionManager, unimorph: UniMorph, first_delay: float = FIRST_RUN_DELAY, every: float = EVERY,
                         reader: ReaderClient | None = None) -> None:
    """Once a day, fills the empty Forms field of every Omnilanguage verb, noun and adjective in the languages it's turned on
    for (`fill_languages`: `set_forms_auto_fill`, or the app's Skill cards and Start from zero)."""
    await anyio.sleep(first_delay)
    while True:
        try:
            codes = await cm.read(lambda col: fill_languages(col.get_config(AUTO_FILL_KEY, None)))
            if codes:
                result = await fill(cm, unimorph, "", None, dry_run=False, reader=reader, codes=codes)
                log.info("forms filled on %d notes; %d not found", result.written, len(result.plan.not_found))
                if result.plan.japanese_skipped:
                    log.info(result.plan.japanese_skipped)
        except MissingField:
            log.info("forms auto-fill is on, but the Omnilanguage note type has no Forms field yet")
        except Exception:  # noqa: BLE001 - a failed run waits for the next one
            log.exception("forms auto-fill failed")
        await anyio.sleep(every)


def register(server: MCPServer, cm: CollectionManager, unimorph: UniMorph, reader: ReaderClient | None = None) -> None:
    """The forms tools: fill_forms (a batch, previewed first) and set_forms_auto_fill."""

    @server.tool(annotations=ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=True))
    async def fill_forms(query: str = "", limit: int = 20, dry_run: bool = True) -> dict[str, Any]:
        """Fills the Forms field of Omnilanguage verbs, nouns and adjectives that have it empty, from Wiktionary's
        inflection tables (UniMorph), for Franki's forms practice: one line per form, like
        "present · yo: espero", "accusative · singular: ptaka" or "genitive · feminine: nowej". Verbs in Spanish, Polish, Russian,
        French, German, Greek and Norwegian, nouns in Polish, Russian, German, Greek and Norwegian (its definite and plurals:
        "definite · singular: bilen"; a plural Entry like "te buty" gets the plural lines only), and adjectives in Polish,
        Russian, Greek and Norwegian ("indefinite · neuter: stort"). Japanese
        verbs and adjectives are conjugated by Read & Listen's server from their type as Sudachi gives it, each form
        with its reading ("past · plain: 帰った / かえった"); without Read & Listen they're left empty
        and japanese_skipped says so. `query` narrows the notes (Anki's search syntax, e.g.
        "deck:Español"); `limit` is how many notes, up to 100. With dry_run (the default) nothing is
        written: show the user the lines first. A verb's or noun's irregular forms come marked (<span class="irregular">, see
        mark_irregular_forms), except a noun's rarely used plurals, which are written unmarked and listed in
        rare_plural_skipped. A line already in a field is never changed, so a form kept unmarked
        (unmark_irregular_forms) stays so. A verb filled before its
        language's table gained a tense (Spanish's participle and gerund, Greek's perfect) gets that tense's lines added
        after the ones it has (`added`), as long as the field still holds most of its table.
        Nouns UniMorph's older copy of Wiktionary lacks are looked up on kaikki.org, and so are verbs. Words kaikki.org couldn't be reached for come back in kaikki_unreachable and are left
        empty for the next fill, never written by hand. Words neither has come back in not_found and are left empty. Fill those only if
        the user asks: write the Forms field with update_notes in exactly the same lines (the same
        tenses and labels as the filled ones, `table` gives them), and add the tag forms-unverified."""
        if not 1 <= limit <= MAX_PER_CALL:
            raise ToolError(f"limit must be between 1 and {MAX_PER_CALL}.")
        try:
            result = await fill(cm, unimorph, query, limit, dry_run, reader)
        except MissingField as e:
            raise ToolError(MissingField.MESSAGE) from e
        except OSError as e:
            raise ToolError(f"Couldn't download Wiktionary's inflection tables (UniMorph): {e}. Try again later.") from e
        except ToolError:
            raise  # already says what to change (a sync problem, for one)
        except Exception as e:  # noqa: BLE001 - Anki's search errors
            raise ToolError(f"Anki couldn't read the search: {e}") from e
        p = result.plan
        auto = await cm.read(lambda col: fill_languages(col.get_config(AUTO_FILL_KEY, None)))
        return {
            "would_fill" if dry_run else "filled": [{"note_id": x.note_id, "word": x.word, "lines": x.lines, **({"added": True} if x.added else {})} for x in p.filled],
            "written": result.written,
            "not_found": p.not_found,
            **({"kaikki_unreachable": p.unanswered} if p.unanswered else {}),
            "other_languages": p.unsupported,
            "remaining": p.remaining,
            **({"japanese_skipped": p.japanese_skipped} if p.japanese_skipped else {}),
            **({"rare_plural_skipped": rare} if (rare := rare_plural_list(p.filled)) else {}),
            "auto_fill": sorted(FILL_LANGUAGES[c] for c in auto),
            "source": "Wiktionary via UniMorph and kaikki.org, CC BY-SA; Japanese conjugated from Sudachi's verb types",
            # The lines a Forms field holds, per language: for writing a not_found word's by hand.
            "table": {
                **{lang: [f"{t.group} · {r.label}: <form>" for t in TABLES[lang].tables for r in t.rows]
                   for lang in sorted(TABLES) if TABLES[lang].tables},
                **{f"{lang} nouns": [f"{t.group} · {r.label}: <form>" for t in TABLES[lang].noun_tables for r in t.rows]
                   for lang in sorted(TABLES) if TABLES[lang].noun_tables},
                **{f"{lang} adjectives": [f"{t.group} · {r.label}: <form>" for t in TABLES[lang].adjective_tables for r in t.rows]
                   for lang in sorted(TABLES) if TABLES[lang].adjective_tables},
                JAPANESE: [f"{row}: <form> / <reading>" for row in JAPANESE_TABLE],
                f"{JAPANESE} adjectives": [f"{row}: <form> / <reading>" for row in JAPANESE_ADJECTIVE_TABLE],
            },
        }

    @server.tool(annotations=ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False))
    async def set_forms_auto_fill(on: bool, language: str = "") -> dict[str, Any]:
        """Turns the daily fill on or off: once a day, every Omnilanguage verb, noun and adjective with an empty Forms field
        is filled as fill_forms would. Turn it on only after the user has checked a batch. `language` ("polish") changes
        that one only; left empty, every language, the ones chosen on their own included. Franki turns a language's on when
        the user starts it from zero, and shows the switch in Deck options, Skill cards. Returns the languages it's on for."""
        code = ""
        if language.strip():
            name = LANGUAGE_NAMES.get(language.strip().lower(), "")
            code = next((c for c, n in FILL_LANGUAGES.items() if n == name), "")
            if not code:
                raise ToolError(f"Forms aren't filled for {language.strip()}. The languages are {', '.join(sorted(FILL_LANGUAGES.values()))}.")

        def save(col: Collection) -> frozenset[str]:
            value: Any = on
            if code:
                was = col.get_config(AUTO_FILL_KEY, None)
                kept = was if isinstance(was, dict) else {"on": was} if isinstance(was, bool) else {}
                own = kept.get("languages")
                value = {**kept, "languages": {**(own if isinstance(own, dict) else {}), code: on}}
            col.set_config(AUTO_FILL_KEY, value)
            return fill_languages(value)

        return {"auto_fill": sorted(FILL_LANGUAGES[c] for c in await cm.write(save))}

    @server.tool(annotations=ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=True))
    async def mark_irregular_forms(query: str = "", limit: int = 20, dry_run: bool = True, skip: list[NoteForms] | None = None,
                                   rare_plurals: list[int] | None = None) -> dict[str, Any]:
        """Marks the irregular forms in Omnilanguage verbs' and Polish, Russian and Greek nouns' filled Forms fields, the
        ones a learner can't make from the infinitive or the nominative the way most words like it make theirs (tuve, ging,
        piszę; psa, ludzie, дочери), so Franki's verb and noun cards know which to ask. A
        form is marked by wrapping it in <span class="irregular">, which every Franki reads past. fill_forms marks a verb it
        fills; this is for fields filled before. What's regular is learned from Wiktionary's tables (UniMorph) for the
        language; Japanese marks する, 来る and the few others listed. `query` narrows the notes (e.g. "deck:Español"),
        `limit` is how many notes to mark, up to 100. With dry_run (the default) nothing is written: show the user a batch
        first (each word and the lines it would mark), then write the same batch with the forms they turned down in
        `skip` (note id and labels, e.g. {"note_id": 123, "forms": ["genitive · plural"]}): those are left unmarked this
        time (`skipped`). To keep a form unmarked for good, use unmark_irregular_forms. A line the user formatted, wrote in a
        shape of their own, or kept unmarked is left alone.
        A noun's plural forms are not marked when the plural is rarely used: the form is written with * (as Wiktionary
        writes a plural hardly anyone uses), or Wiktionary (kaikki.org) gives the noun as uncountable or leaves that
        form's cell empty. Those come back in rare_plural_skipped with the reason, for every note the search finds,
        and are never written. Show them to the user: to mark a noun's anyway, pass its note id in `rare_plurals`; to stop
        seeing one, keep it unmarked with unmark_irregular_forms. A mass noun Wiktionary doesn't call uncountable (κρέας,
        кашель) is marked like any other: drop its plural forms with `skip` or unmark_irregular_forms."""
        if not 1 <= limit <= MAX_PER_CALL:
            raise ToolError(f"limit must be between 1 and {MAX_PER_CALL}.")
        skipping = _by_note(skip)
        rare_ok = frozenset(rare_plurals or [])
        try:
            found = await cm.read(lambda col: mark_survey(col, query))
        except MissingField as e:
            raise ToolError(MissingField.MESSAGE) from e
        except Exception as e:  # noqa: BLE001 - Anki's search errors
            raise ToolError(f"Anki couldn't read the search: {e}") from e
        try:
            planned = await anyio.to_thread.run_sync(plan_marks, found, unimorph, skipping, rare_ok)
        except OSError as e:
            raise ToolError(f"Couldn't download Wiktionary's inflection tables (UniMorph): {e}. Try again later.") from e
        marking = [m for m in planned if m.marked]
        batch = marking[:limit]
        written = 0 if dry_run or not batch else await cm.write(lambda col: apply_marks(col, batch))
        # A note whose every would-be mark was skipped has nothing to write, so it's answered for here too.
        in_batch = {m.note_id for m in batch} | {m.note_id for m in planned if not m.marked}
        return {
            "would_mark" if dry_run else "marked": [{"note_id": m.note_id, "word": m.word, "irregular": m.marked} for m in batch],
            "written": written,
            "remaining": len(marking) - len(batch),
            "rare_plural_skipped": rare_plural_list(planned),
            **({"skipped": [{"note_id": m.note_id, "word": m.word, "forms": m.skipped} for m in planned if m.skipped and m.note_id in in_batch]}
               if skipping else {}),
            **_unused(skipping, rare_ok, planned, in_batch),
        }

    @server.tool(annotations=ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False))
    async def unmark_irregular_forms(forms: list[NoteForms], dry_run: bool = True, forget: bool = False) -> dict[str, Any]:
        """Keeps forms in Omnilanguage notes' Forms fields unmarked for good: takes the irregular mark off each named form
        and wraps it in <span class="regular"> instead, which every Franki reads past and which mark_irregular_forms and
        fill_forms never mark, so a later run leaves it alone. Use it for a form the user doesn't want asked on Franki's
        verb or noun cards (a rare plural of a mass noun: γάλα's genitive plural, кашель's plurals). It works on a form
        that isn't marked yet too, so it stays that way. `forms` names the note and the forms' labels as the field writes
        them, e.g. [{"note_id": 123, "forms": ["genitive · plural", "nominative · plural"]}]. With dry_run (the default)
        nothing is written: show the user the forms first. With `forget`, the named forms are no longer kept unmarked,
        so the next mark_irregular_forms judges them again. A form that couldn't be changed comes back in not_changed
        with the reason."""
        wanted: dict[int, list[str]] = {}
        for n in forms:
            wanted.setdefault(n.note_id, []).extend(n.forms)
        if not wanted:
            raise ToolError("Name at least one note and form, e.g. [{\"note_id\": 123, \"forms\": [\"genitive · plural\"]}].")
        changes, problems = await cm.read(lambda col: plan_unmarks(col, wanted, forget))
        written = 0 if dry_run or not changes else await cm.write(lambda col: apply_marks(col, changes))
        verb = ("would_forget" if dry_run else "forgotten") if forget else ("would_keep_unmarked" if dry_run else "kept_unmarked")
        return {
            verb: [{"note_id": m.note_id, "word": m.word, "forms": m.marked} for m in changes],
            "written": written,
            **({"not_changed": problems} if problems else {}),
            **({} if dry_run or written == len(changes) else
               {"note": "A note's Forms changed while this ran (on another device), so it wasn't written. Run it again."}),
        }


class NoteForms(StrictModel):
    note_id: int = Field(description="The note's id.")
    forms: list[str] = Field(description='The forms\' labels as its Forms field writes them, e.g. "genitive · plural".')


def _by_note(choices: list[NoteForms] | None) -> dict[int, frozenset[str]]:
    out: dict[int, set[str]] = {}
    for n in choices or []:
        out.setdefault(n.note_id, set()).update(_label(f) for f in n.forms)
    return {nid: frozenset(keys) for nid, keys in out.items()}


def rare_plural_list(planned: Iterable[Planned] | Iterable[Marking]) -> list[dict[str, Any]]:
    """The rare plurals left unmarked, one entry per note and reason."""
    out = []
    for p in planned:
        by_reason: dict[str, list[str]] = {}
        for key, reason in p.rare.items():
            by_reason.setdefault(reason, []).append(key)
        out += [{"note_id": p.note_id, "word": p.word, "forms": keys, "reason": reason} for reason, keys in by_reason.items()]
    return out


def _unused(skipping: dict[int, frozenset[str]], rare_ok: frozenset[int], planned: list[Marking], in_batch: set[int]) -> dict[str, Any]:
    """The skip and rare_plurals entries that did nothing, so a mistyped label or id isn't dropped without a word."""
    by_id = {m.note_id: m for m in planned}
    out = []
    for nid, keys in skipping.items():
        m = by_id.get(nid)
        used = {_label(k) for k in m.skipped} if m and nid in in_batch else set()
        out += [{"note_id": nid, "form": k, "reason": "This call wouldn't mark it (or the note isn't in this batch)."} for k in sorted(keys - used)]
    out += [{"note_id": nid, "reason": "This note has no rare plural to mark (or isn't in this batch)."}
            for nid in sorted(rare_ok) if nid not in in_batch]
    return {"unused": out} if out else {}
