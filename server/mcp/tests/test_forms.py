"""Filling Omnilanguage's Forms field from UniMorph: the lines it writes, and that they reach Anki on another device."""

from __future__ import annotations

import http.server
import io
import json
import threading
import urllib.error
import urllib.parse
from pathlib import Path

import anyio
import httpx
import pytest

from anki.collection import Collection  # noqa: F401 - first, for the anki package's imports
from conftest import call, call_error
from franki_mcp import forms
from franki_mcp.reader import ReaderClient, ReaderSettings
from franki_mcp.server import build_server
from mcp import Client

pytestmark = pytest.mark.anyio

# Real excerpts of UniMorph's files (tests/unimorph; Russian, German and Greek nouns too): esperar, vengar and querer (only the noun,
# in UniMorph) in Spanish; czekać and uczyć, and the nouns ptak, stół, but and rodzic, in Polish.
EXCERPTS = Path(__file__).parent / "unimorph"
# kaikki.org's pages for czas (which UniMorph lacks) and para, cut down (tests/kaikki).
KAIKKI = Path(__file__).parent / "kaikki"


def rows(code: str, lemma: str) -> list[tuple[str, frozenset[str]]]:
    lines = (line.split("\t") for line in (EXCERPTS / code).read_text(encoding="utf-8").splitlines())
    return [(form, frozenset(tags.split(";"))) for lem, form, tags in lines if lem == lemma]


class Files:
    """UniMorph's files and kaikki.org's pages as the tests have them, counting downloads."""

    def __init__(self):
        self.fetched: list[str] = []

    def __call__(self, url: str, dest: Path) -> None:
        self.fetched.append(url)
        if "kaikki.org" in url:
            page = KAIKKI / urllib.parse.unquote(url.rsplit("/", 1)[1])
            if not page.exists():
                raise urllib.error.HTTPError(url, 404, "Not Found", {}, io.BytesIO())  # type: ignore[arg-type]
            dest.write_text(page.read_text(encoding="utf-8"), encoding="utf-8")
            return
        code = url.rsplit("/", 1)[1]
        source = EXCERPTS / code
        dest.write_text(source.read_text(encoding="utf-8") if source.exists() else "", encoding="utf-8")


def spanish() -> forms.Language:
    return forms.TABLES["spanish"]


def test_lines_follow_the_table_and_take_the_first_form_for_each_person():
    lines = forms.form_lines(spanish(), rows("spa", "esperar"))
    assert len(lines) == forms.rows_in(spanish()) == 39
    # The participle as haber takes it, not its feminine or plural, and the gerund without a pronoun on it.
    assert lines[-3:] == ["perfect · participle: esperado", "progressive · gerund: esperando", "imperative · tú: espera"]
    # tú is esperas, not the voseo esperás that UniMorph lists with the same features after it.
    assert lines[:3] == ["present · yo: espero", "present · tú: esperas", "present · él: espera"]
    assert "preterite · yo: esperé" in lines and "present subjunctive · ellos: esperen" in lines


def test_a_row_takes_the_form_with_the_fewest_other_features():
    lines = forms.form_lines(forms.TABLES["polish"], rows("pol", "czekać"))
    assert "past · oni: czekali" in lines and "past · one: czekały" in lines


def test_reflexives_and_prepositions_are_looked_up_as_their_verb():
    found = {"vengar": rows("spa", "vengar"), "uczyć": rows("pol", "uczyć")}
    assert spanish().lemma("vengarse de") == "vengarse" and spanish().lemma("internarse (en)") == "internarse"
    lines = forms.lines_for(spanish(), "vengarse de", found)
    assert lines[:2] == ["present · yo: me vengo", "present · tú: te vengas"]
    assert "preterite · nosotros: nos vengamos" in lines
    assert forms.lines_for(forms.TABLES["polish"], "uczyć się", found)[0] == "present · ja: uczę się"


def test_a_table_less_than_half_full_counts_as_not_found():
    present_only = [r for r in rows("spa", "esperar") if {"IND", "PRS"} <= r[1]]
    assert len(forms.form_lines(spanish(), present_only)) == 6
    assert forms.lines_for(spanish(), "esperar", {"esperar": present_only}) == []
    # UniMorph's only "querer" is the noun (el querer), so the verb isn't found at all.
    assert forms.lines_for(spanish(), "querer", {"querer": rows("spa", "querer")}) == []


def polish() -> forms.Language:
    return forms.TABLES["polish"]


def test_a_noun_gets_each_case_singular_and_plural():
    found = {"ptak": rows("pol", "ptak")}
    lines = forms.noun_lines_for(polish(), "ten ptak", found, {})
    assert len(lines) == forms.rows_in(polish(), polish().noun_tables) == 14
    assert lines[:2] == ["nominative · singular: ptak", "nominative · plural: ptaki"]
    # Animate: the accusative is the genitive. UniMorph's ESS is the locative.
    assert "accusative · singular: ptaka" in lines and "locative · singular: ptaku" in lines
    assert "accusative · singular: stół" in forms.noun_lines_for(polish(), "ten stół", {"stół": rows("pol", "stół")}, {})


def test_a_plural_entry_gets_the_plural_lines_of_the_noun_it_is_the_plural_of():
    assert forms.noun_of(polish(), "ci rodzice") == ("rodzice", True)
    assert forms.noun_of(polish(), "ten ptak (bird)") == ("ptak", False)
    found = {"rodzic": rows("pol", "rodzic")}
    lines = forms.noun_lines_for(polish(), "ci rodzice", found, {"rodzice": "rodzic"})
    assert len(lines) == 7 and all("· plural:" in line for line in lines)
    assert "accusative · plural: rodziców" in lines
    # A plural UniMorph doesn't list (spodnie has no entry) isn't found, rather than guessed.
    assert forms.noun_lines_for(polish(), "te spodnie", found, {"rodzice": "rodzic"}) == []


def test_a_noun_whose_gender_says_plural_only_gets_the_plural_lines_without_a_determiner():
    # pierogi or lody, Gender pl: no te or ci in the Entry to say it names a plural.
    assert forms.noun_of(polish(), "rodzice", plural_only=True) == ("rodzice", True)
    assert forms.noun_of(polish(), "ci rodzice", plural_only=True) == ("rodzice", True)
    found = {"rodzic": rows("pol", "rodzic")}
    lines = forms.noun_lines_for(polish(), "rodzice", found, {"rodzice": "rodzic"}, plural_only=True)
    assert len(lines) == 7 and all("· plural:" in line for line in lines)
    assert all(forms.plural_only(g) for g in ("pl", "mpl", "m pl", "<b>pl</b>"))
    assert not any(forms.plural_only(g) for g in ("m", "f", "n", ""))


def test_russian_nouns_have_six_cases_with_the_prepositional_for_ESS():
    ru = forms.TABLES["russian"]
    lines = forms.noun_lines_for(ru, "собака", {"собака": rows("rus", "собака")}, {})
    # UniMorph has no accusative plural for собака: the row is left out, not guessed.
    assert len(lines) == forms.rows_in(ru, ru.noun_tables) - 1 == 11
    assert lines[:2] == ["nominative · singular: собака", "nominative · plural: собаки"]
    assert "prepositional · singular: собаке" in lines and "accusative · singular: собаку" in lines
    assert not any("accusative · plural" in line for line in lines)
    # No determiners: a first word is part of the Entry.
    assert forms.noun_of(ru, "мальчик") == ("мальчик", False)
    # UniMorph's Russian forms carry no stress marks, so what is written is what checkAnswer compares.
    assert not any("\u0301" in form for form, _ in rows("rus", "мальчик") + rows("rus", "собака"))


def test_german_nouns_take_the_first_form_of_a_case_and_drop_the_article():
    de = forms.TABLES["german"]
    assert forms.noun_of(de, "der Hund") == ("Hund", False)
    lines = forms.noun_lines_for(de, "der Hund", {"Hund": rows("deu", "Hund")}, {})
    assert len(lines) == forms.rows_in(de, de.noun_tables) == 8
    assert "genitive · singular: Hundes" in lines and "dative · plural: Hunden" in lines
    assert not any(line.startswith("vocative") for line in lines)
    # "die" is also the plural article, so a feminine Entry is read as singular.
    assert forms.noun_of(de, "die Frau") == ("Frau", False)
    assert "nominative · plural: Frauen" in forms.noun_lines_for(de, "die Frau", {"Frau": rows("deu", "Frau")}, {})
    # A noun with no singular gets the plural lines it has.
    assert forms.noun_lines_for(de, "die Eltern", {"Eltern": rows("deu", "Eltern")}, {}) == [
        "nominative · plural: Eltern", "genitive · plural: Eltern", "dative · plural: Eltern", "accusative · plural: Eltern"]


def test_greek_nouns_have_no_dative_and_plural_articles_mark_a_plural():
    el = forms.TABLES["greek"]
    assert [t.group for t in el.noun_tables] == ["nominative", "genitive", "accusative", "vocative"]
    assert forms.noun_of(el, "η γυναίκα") == ("γυναίκα", False)
    assert forms.noun_of(el, "τα βιβλία") == ("βιβλία", True)
    lines = forms.noun_lines_for(el, "η γυναίκα", {"γυναίκα": rows("ell", "γυναίκα")}, {})
    assert len(lines) == 8 and "genitive · plural: γυναικών" in lines
    lines = forms.noun_lines_for(el, "τα βιβλία", {"βιβλίο": rows("ell", "βιβλίο")}, {"βιβλία": "βιβλίο"})
    assert len(lines) == 4 and all("· plural:" in line for line in lines)


def _forms(*lines: str) -> list[tuple[str, frozenset[str]]]:
    """UniMorph lines for one verb, as `form features`, in file order."""
    return [(form, frozenset(features.split(";"))) for form, features in (line.rsplit(" ", 1) for line in lines)]


def test_german_greek_french_and_norwegian_verbs_have_tables():
    assert forms.LANGUAGE_NAMES["deutsch"] == "german" and forms.LANGUAGE_NAMES["ελληνικά"] == "greek"
    assert forms.LANGUAGE_NAMES["français"] == "french" and forms.LANGUAGE_NAMES["norsk"] == "norwegian"
    groups = {name: [t.group for t in forms.TABLES[name].tables] for name in ("german", "greek", "french", "norwegian")}
    assert groups == {
        "german": ["present", "past", "subjunctive II", "perfect", "imperative"], "greek": ["present", "past", "imperfect", "future", "subjunctive", "perfect", "pluperfect"],
        "french": ["present", "imperfect", "future", "conditional", "subjunctive", "perfect", "imperative"],
        "norwegian": ["present", "past", "perfect", "imperative"],
    }


def test_a_french_verb_keeps_its_imperfect_apart_from_its_simple_past_and_its_participle_under_perfect():
    fr = forms.TABLES["french"]
    lines = forms.form_lines(fr, _forms("parlé V.PTCP;PST", "parlant V.PTCP;PRS", "parle V;IND;PRS;3;SG", "parla V;IND;PST;3;SG;PFV",
                                        "parlait V;IND;PST;3;SG;IPFV", "parlera V;IND;FUT;3;SG", "parlerait V;COND;3;SG", "parle V;SBJV;PRS;3;SG", "parlât V;SBJV;PST;3;SG"))
    assert lines == ["present · il: parle", "imperfect · il: parlait", "future · il: parlera", "conditional · il: parlerait", "subjunctive · il: parle", "perfect · participle: parlé"]
    assert fr.lemma("penser à") == "penser"


def test_a_norwegian_verb_is_one_line_a_tense_and_takes_the_et_past():
    nb = forms.TABLES["norwegian"]
    vente = _forms("venter V;IND;PRS", "venta V;IND;PST", "venta V.PTCP;PST", "ventet V;IND;PST", "ventet V.PTCP;PST", "vent V;IMP")
    assert forms.form_lines(nb, vente) == ["present · jeg: venter", "past · jeg: ventet", "perfect · participle: ventet", "imperative · du: vent"]
    # The first listed where neither ends in -a, and a past that does end in -a when it is the only one.
    assert forms.form_lines(nb, _forms("blir V;IND;PRS", "ble V;IND;PST", "blei V;IND;PST", "blitt V.PTCP;PST"))[1] == "past · jeg: ble"
    assert forms.form_lines(nb, _forms("kaster V;IND;PRS", "kasta V;IND;PST"))[1] == "past · jeg: kasta"
    assert forms.lines_for(nb, "å vente", {"vente": vente}) == forms.form_lines(nb, vente)


def test_a_german_verb_keeps_its_parts_apart_and_a_greek_one_its_particles():
    de = forms.TABLES["german"]
    lines = forms.form_lines(de, _forms("umgebracht V.PTCP;PST", "bringe um V;IND;SG;1;PRS", "bringe um V;SBJV;SG;1;PRS", "brachte um V;IND;SG;1;PST", "brächte um V;SBJV;SG;1;PST"))
    assert lines == ["present · ich: bringe um", "past · ich: brachte um", "subjunctive II · ich: brächte um", "perfect · participle: umgebracht"]
    assert de.lemma("zweifeln an") == "zweifeln"
    el = forms.TABLES["greek"]
    lines = forms.form_lines(el, _forms("πλένω V;1;SG;IPFV;PRS", "έπλενα V;1;SG;IPFV;PST", "θα πλένω V;1;SG;IPFV;FUT", "να πλένω V;1;SG;IPFV;SBJV",
                                        "έπλυνα V;1;SG;PFV;PST", "θα πλύνω V;1;SG;PFV;FUT", "να πλύνω V;1;SG;PFV;SBJV", "έχω πλύνει V;1;SG;PRF;PRS"))
    assert lines == ["present · εγώ: πλένω", "past · εγώ: έπλυνα", "imperfect · εγώ: έπλενα", "future · εγώ: θα πλύνω", "subjunctive · εγώ: να πλύνω", "perfect · εγώ: έχω πλύνει"]


def test_plurals_and_nouns_are_read_from_the_file(tmp_path):
    u = forms.UniMorph(tmp_path, fetch=Files())
    assert u.plurals_of("pol", ["buty", "rodzice", "spodnie"]) == {"buty": "but", "rodzice": "rodzic"}
    assert set(u.forms_of("pol", ["ptak", "czekać"], pos="N")) == {"ptak"}
    assert set(u.forms_of("pol", ["ptak", "czekać"])) == {"czekać"}


def test_a_noun_unimorph_lacks_is_read_from_kaikki():
    page = (KAIKKI / "czas.jsonl").read_text(encoding="utf-8")
    lines = forms.noun_lines_for(polish(), "ten czas", {"czas": forms.kaikki_noun_forms(page)}, {})
    assert len(lines) == 14
    assert "genitive · singular: czasu" in lines and "locative · singular: czasie" in lines
    # The table lists the obsolete instrumental czasy after czasami; the first is the one taken.
    assert "instrumental · plural: czasami" in lines
    # The diminutive and the dialect's forms aren't the word's own.
    assert not any("czasik" in line for line in lines)


def test_kaikki_takes_the_noun_with_the_fullest_table():
    # para's first noun is "steam", with no plural; the deck's "couple" has one.
    lines = forms.noun_lines_for(polish(), "ta para", {"para": forms.kaikki_noun_forms((KAIKKI / "para.jsonl").read_text(encoding="utf-8"))}, {})
    assert "genitive · plural: par" in lines and len(lines) == 14


def kaikki_lines(language: str, entry: str, word: str, unstress: bool = False) -> list[str]:
    page = (KAIKKI / f"{word}.jsonl").read_text(encoding="utf-8")
    return forms.noun_lines_for(forms.TABLES[language], entry, {word: forms.kaikki_noun_forms(page, unstress)}, {})


def test_russian_nouns_from_kaikki_have_no_stress_marks_and_keep_the_accusative_plural():
    # воздух's page has a romanized twin of each form (marked with a diamond), the dated spellings, and a partitive.
    lines = kaikki_lines("russian", "воздух", "воздух", unstress=True)
    assert len(lines) == 12
    assert lines[:2] == ["nominative · singular: воздух", "nominative · plural: воздухи"]
    assert "prepositional · plural: воздухах" in lines and "accusative · plural: воздухи" in lines
    assert not any("\u0301" in line or "⟐" in line or "ъ" in line for line in lines)
    # Without unstress the marks are kept, which is what Polish and Greek get (their accents are letters).
    assert "nominative · singular: во\u0301здух" in kaikki_lines("russian", "воздух", "воздух")
    # ё is a letter: it stays. And the page's dated block (тьма́мъ, тьмѣ́) is not the word's own.
    assert forms.kaikki_noun_forms('{"pos": "noun", "forms": [{"form": "ёлка\u0301", "tags": ["nominative", "singular"]}]}', True) == [
        ("ёлка", frozenset({"N", "NOM", "SG"}))]
    lines = kaikki_lines("russian", "тьма", "тьма", unstress=True)
    assert "prepositional · singular: тьме" in lines and "dative · plural: тьмам" in lines and "genitive · plural: тем" in lines
    assert not any("ѣ" in line or "мъ" in line for line in lines)


def test_german_nouns_from_kaikki_take_the_first_form_of_a_case():
    lines = kaikki_lines("german", "das Haus", "Haus")
    assert len(lines) == 8 and "dative · singular: Haus" in lines and "nominative · plural: Häuser" in lines
    assert "dative · plural: Häusern" in lines
    assert not any("Häuschen" in line or "Hauß" in line for line in lines)


def test_greek_nouns_from_kaikki_have_a_vocative_and_keep_their_accents():
    lines = kaikki_lines("greek", "η χώρα", "χώρα")
    assert len(lines) == 8 and "genitive · plural: χωρών" in lines and "vocative · singular: χώρα" in lines
    assert "genitive · singular: παιδιού" in kaikki_lines("greek", "το παιδί", "παιδί")
    assert "accusative · plural: δρόμους" in kaikki_lines("greek", "ο δρόμος", "δρόμος")


def kaikki_verb_lines(language: str, entry: str, word: str) -> list[str]:
    lang = forms.TABLES[language]
    assert lang.kaikki_verbs is not None
    page = (KAIKKI / f"{word}.jsonl").read_text(encoding="utf-8")
    return forms.lines_for(lang, entry, {word: forms.kaikki_verb_forms(page, lang.kaikki_verbs[1])})


def test_a_french_verb_unimorph_lacks_gets_the_same_lines_from_kaikki():
    lines = kaikki_verb_lines("french", "manger", "manger")
    assert len(lines) == forms.rows_in(forms.TABLES["french"]) == 32
    # The spelling, not the pronunciation the table lists after it, and never the past historic or a compound tense.
    assert lines[0] == "present · je: mange" and "present · nous: mangeons" in lines
    assert "imperfect · je: mangeais" in lines and "future · il: mangera" in lines and "conditional · ils: mangeraient" in lines
    assert "subjunctive · nous: mangions" in lines and lines[-2:] == ["perfect · participle: mangé", "imperative · tu: mange"]
    assert not any("mangeai" == line.rsplit(": ", 1)[1] or "avoir" in line for line in lines)


def test_a_german_verb_from_kaikki_is_in_main_clause_order():
    lines = kaikki_verb_lines("german", "nachfragen", "nachfragen")
    assert len(lines) == 20
    assert "present · ich: frage nach" in lines and "past · er: fragte nach" in lines
    # Weak verbs' subjunctive II is tagged rare on the page; it is still the line's form.
    assert "subjunctive II · wir: fragten nach" in lines and lines[-2:] == ["perfect · participle: nachgefragt", "imperative · du: frag nach"]


def test_a_greek_verb_from_kaikki_has_its_particles_and_its_perfect_written_out():
    lines = kaikki_verb_lines("greek", "διαβάζω", "διαβάζω")
    assert len(lines) == 42
    # The usual form, not the rare one listed beside it (διαβάζομε), and the active voice only.
    assert "present · εμείς: διαβάζουμε" in lines and "past · εγώ: διάβασα" in lines
    assert "imperfect · εγώ: διάβαζα" in lines
    assert "future · εσύ: θα διαβάσεις" in lines and "subjunctive · αυτοί: να διαβάσουν" in lines
    assert "perfect · εγώ: έχω διαβάσει" in lines and "pluperfect · εμείς: είχαμε διαβάσει" in lines
    assert not any("διαβάζομαι" in line or "διαβαστ" in line for line in lines)


def test_a_greek_verb_with_no_active_voice_takes_its_passive_forms():
    lines = kaikki_verb_lines("greek", "κοιμάμαι", "κοιμάμαι")
    assert len(lines) == 42
    # A cell with two spellings gives the first.
    assert lines[0] == "present · εγώ: κοιμάμαι" and "past · εγώ: κοιμήθηκα" in lines
    assert "future · εγώ: θα κοιμηθώ" in lines and "perfect · αυτός: έχει κοιμηθεί" in lines


def test_a_greek_verb_with_no_perfective_says_its_past_with_the_imperfect():
    lines = kaikki_verb_lines("greek", "περιμένω", "περιμένω")
    assert len(lines) == 30 and not any(line.startswith(("perfect", "pluperfect")) for line in lines)
    assert "imperfect · εγώ: περίμενα" in lines
    assert "past · εγώ: περίμενα" in lines and "past · αυτοί: περίμεναν" in lines
    assert "future · εμείς: θα περιμένουμε" in lines and "subjunctive · εσύ: να περιμένεις" in lines


def test_a_greek_verb_listed_in_the_passive_is_read_from_its_active_verbs_page(tmp_path):
    files = Files()
    planned = forms.plan(forms.Survey([forms.Candidate(1, "ντύνομαι", "greek")], {}), forms.UniMorph(tmp_path, fetch=files), None)
    lines = planned.filled[0].lines
    assert len(lines) == 42 and lines[0] == "present · εγώ: ντύνομαι"
    assert "past · εγώ: ντύθηκα" in lines and "future · αυτοί: θα ντυθούν" in lines and "perfect · εγώ: έχω ντυθεί" in lines
    assert not any(line.endswith(": ντύνω") for line in lines)
    assert [urllib.parse.unquote(u.rsplit("/", 1)[1]) for u in files.fetched if "kaikki.org" in u] == ["ντύνομαι.jsonl", "ντύνω.jsonl"]


def planned_lines(tmp_path, entry: str, language: str) -> list[str]:
    """An Entry's lines as the plan makes them: UniMorph first, then kaikki.org's pages, through the language's lookups."""
    planned = forms.plan(forms.Survey([forms.Candidate(1, entry, language)], {}), forms.UniMorph(tmp_path, fetch=Files()), None)
    return planned.filled[0].lines if planned.filled else []


def test_greek_takes_an_informal_form_only_where_a_cell_has_no_other(tmp_path):
    lines = planned_lines(tmp_path, "είμαι", "greek")
    assert len(lines) == 30 and "past · εγώ: ήμουν" in lines and "past · αυτός: ήταν" in lines
    assert "future · εγώ: θα είμαι" in lines and "present · εσείς: είστε" in lines
    # διαβάζω has a plain form in every cell, so none of its informal ones is taken.
    assert "past · αυτοί: διάβασαν" in kaikki_verb_lines("greek", "διαβάζω", "διαβάζω")


def test_a_spanish_verb_unimorph_lacks_is_read_from_kaikki_and_a_reflexive_gets_its_pronoun(tmp_path):
    lines = planned_lines(tmp_path, "desplomarse", "spanish")
    assert len(lines) == 38
    assert lines[0] == "present · yo: me desplomo" and "preterite · él: se desplomó" in lines and "imperfect · nosotros: nos desplomábamos" in lines
    assert "present subjunctive · tú: te desplomes" in lines and "conditional · ellos: se desplomarían" in lines
    # Not the vos form, the -se subjunctive or a form with a pronoun joined on.
    assert lines[-2:] == ["perfect · participle: desplomado", "progressive · gerund: desplomando"]


def test_a_russian_verb_from_kaikki_has_no_stress_marks_and_the_future_of_its_aspect(tmp_path):
    lines = planned_lines(tmp_path, "обожать", "russian")
    assert len(lines) == 17 and not any("\u0301" in line for line in lines)
    assert lines[-1] == "imperative · ты: обожай"
    assert lines[0] == "present · я: обожаю" and "past · она: обожала" in lines and "past · они: обожали" in lines
    assert "future · мы: будем обожать" in lines
    perfective = planned_lines(tmp_path, "добиться", "russian")
    # A perfective verb has no present: its ten lines are the past and the future.
    assert len(perfective) == 11 and "future · я: добьюсь" in perfective and "past · он: добился" in perfective
    assert not any(line.startswith("present") for line in perfective)


def test_a_french_reflexive_keeps_the_pronouns_its_page_gives_or_gets_them_put_before(tmp_path):
    lines = planned_lines(tmp_path, "se souvenir de", "french")
    assert len(lines) == 32 and lines[0] == "present · je: me souviens" and "present · nous: nous souvenons" in lines
    assert lines[-2:] == ["perfect · participle: souvenu", "imperative · tu: souviens-toi"]
    # s'habituer has no page of its own: habituer's forms, the pronoun losing its e before the mute h.
    lines = planned_lines(tmp_path, "s'habituer à", "french")
    assert lines[0] == "present · je: m'habitue" and "future · tu: t'habitueras" in lines and "present · vous: vous habituez" in lines
    assert "imperfect · ils: s'habituaient" in lines and "perfect · participle: habitué" in lines


def test_french_pronouns_before_en_and_before_an_aspirate_h():
    put = forms._french_reflexive("tirer", True)
    assert [put(label, "tire") for label in ("je", "tu", "il", "nous", "vous", "ils")] == ["m'en tire", "t'en tire", "s'en tire", "nous en tire", "vous en tire", "s'en tire"]
    assert forms._french_reflexive("hâter", False)("je", "hâte") == "me hâte"
    assert forms._french_reflexive("laver", False)("il", "lave") == "se lave"
    assert [lemma for lemma, _ in forms._french_lookups("s'en tirer")] == ["s'en tirer", "tirer"]
    assert [lemma for lemma, _ in forms._french_lookups("parler")] == ["parler"]


def test_a_verb_with_no_form_for_most_persons_is_not_filled(tmp_path):
    # falloir's table has a dash for every person but il: six lines of 31, under half.
    assert planned_lines(tmp_path, "falloir", "french") == []


def test_a_german_reflexive_gets_its_pronoun_after_the_verb(tmp_path):
    lines = planned_lines(tmp_path, "sich erholen", "german")
    assert len(lines) == 20 and lines[0] == "present · ich: erhole mich" and "present · ihr: erholt euch" in lines
    # A command takes its pronoun as du does.
    assert "past · er: erholte sich" in lines and lines[-2:] == ["perfect · participle: erholt", "imperative · du: erhol dich"]
    # A dative reflexive (`GERMAN_DATIVE_REFLEXIVES`) takes mir and dir, inside a separable verb's two halves.
    lines = planned_lines(tmp_path, "sich zusammenreimen", "german")
    assert lines[0] == "present · ich: reime mir zusammen" and "present · du: reimst dir zusammen" in lines
    assert "present · er: reimt sich zusammen" in lines and "present · wir: reimen uns zusammen" in lines


def test_a_norwegian_verb_of_several_words_changes_its_first(tmp_path):
    assert planned_lines(tmp_path, "spise frokost", "norwegian") == [
        "present · jeg: spiser frokost", "past · jeg: spiste frokost", "perfect · participle: spist frokost", "imperative · du: spis frokost"]
    assert planned_lines(tmp_path, "kaste ut", "norwegian")[:2] == ["present · jeg: kaster ut", "past · jeg: kastet ut"]


def test_a_norwegian_command_keeps_the_e_it_cant_be_said_without():
    nb = forms.TABLES["norwegian"]
    commands = {"åpne": "åpn", "endre": "endr", "handle": "handl", "våkne": "våkn", "fjerne": "fjern", "begynne": "begynn", "fortelle": "fortell"}
    shown = {verb: forms.form_lines(nb, _forms(f"{form} V;IMP"), nb.lookups(verb)[0][1]) for verb, form in commands.items()}
    assert shown == {verb: [f"imperative · du: {said}"] for verb, said in {
        "åpne": "åpne", "endre": "endre", "handle": "handle", "våkne": "våkne", "fjerne": "fjern", "begynne": "begynn", "fortelle": "fortell"}.items()}


def test_a_norwegian_noun_everyone_says_one_way_is_written_so():
    nb = forms.TABLES["norwegian"]
    pairs = (["jenta", "jenten"], ["barna", "barnene"], ["øynene", "øyene", "øya"], ["idéen", "ideen"], ["boka", "boken"], ["husa", "husene"],
             ["klara", "klaret", "klarte"], ["snakka", "snakket"], ["kolleger", "kollegaer"], ["mødre", "mødrer"])
    assert [nb.prefer(two) for two in pairs] == ["jenta", "barna", "øynene", "ideen", "boken", "husene", "klarte", "snakket", "kolleger", "mødre"]


def test_a_norwegian_neuter_of_several_syllables_takes_er_in_the_plural():
    nb = forms.TABLES["norwegian"]
    pairs = (["vindu", "vinduer"], ["eksempel", "eksempler"], ["problem", "problemer"], ["bord", "border"], ["spisebord", "spiseborder"])
    assert [nb.prefer(two) for two in pairs] == ["vinduer", "eksempler", "problemer", "bord", "spisebord"]


def test_a_norwegian_reflexive_gets_seg_after_each_form(tmp_path):
    assert planned_lines(tmp_path, "skynde seg", "norwegian") == ["present · jeg: skynder seg", "past · jeg: skyndet seg", "perfect · participle: skyndet seg",
                                                                  "imperative · du: skynd seg"]


def test_a_polish_verb_from_kaikki_gets_its_persons_from_the_tables_order(tmp_path):
    # The page tags only the third person: mam and masz are both "present, singular", first person first.
    assert planned_lines(tmp_path, "mieć", "polish") == [
        "present · ja: mam", "present · ty: masz", "present · on: ma", "present · my: mamy", "present · wy: macie", "present · oni: mają",
        "past · ja (m): miałem", "past · ja (f): miałam", "past · on: miał", "past · ona: miała", "past · oni: mieli", "past · one: miały",
        "imperative · ty: miej"]
    lines = planned_lines(tmp_path, "iść", "polish")
    assert "present · ty: idziesz" in lines and "past · ja (m): szedłem" in lines and "past · ja (f): szłam" in lines and "past · oni: szli" in lines
    # A perfective verb's wypiję is its future, which has no line: the past and the command, as UniMorph's perfective verbs have.
    assert planned_lines(tmp_path, "wypić", "polish") == [
        "past · ja (m): wypiłem", "past · ja (f): wypiłam", "past · on: wypił", "past · ona: wypiła", "past · oni: wypili", "past · one: wypiły",
        "imperative · ty: wypij"]


def test_a_polish_table_in_another_shape_gives_nothing():
    cell = lambda form, *tags: (form, set(tags))  # noqa: E731
    table = [cell("mam", "present", "singular"), cell("masz", "present", "singular"), cell("ma", "present", "singular", "third-person"),
             cell("mamy", "present", "plural"), cell("macie", "present", "plural"), cell("mają", "present", "plural", "third-person")]
    assert len(forms._kaikki_polish(table)) == 6
    # A cell with a third form, or with its two the other way round, can't be told apart by order.
    assert forms._kaikki_polish([*table, cell("mamż", "present", "singular")]) == []
    assert forms._kaikki_polish([table[1], table[0], *table[2:]]) == []
    assert forms._kaikki_polish(table[1:]) == []


def test_a_norwegian_verb_from_kaikki_takes_the_et_past():
    assert kaikki_verb_lines("norwegian", "å vente", "vente") == ["present · jeg: venter", "past · jeg: ventet", "perfect · participle: ventet", "imperative · du: vent"]


def test_the_plan_reads_a_verb_unimorph_lacks_from_kaikki_and_leaves_the_rest_not_found(tmp_path):
    files = Files()
    u = forms.UniMorph(tmp_path, fetch=files)
    candidates = [forms.Candidate(1, "manger", "french"), forms.Candidate(2, "inventer de", "french"),
                  forms.Candidate(3, "inventować", "polish")]
    planned = forms.plan(forms.Survey(candidates, {}), u, None)
    assert [(p.word, len(p.lines)) for p in planned.filled] == [("manger", 32)]
    assert planned.not_found == ["inventer de", "inventować"]
    assert sorted(urllib.parse.unquote(url.rsplit("/", 1)[1]) for url in files.fetched if "kaikki.org" in url) == ["inventer.jsonl", "inventować.jsonl", "manger.jsonl"]


def test_a_filled_verb_gains_a_group_from_kaikki_when_unimorph_lacks_the_verb(tmp_path):
    u = forms.UniMorph(tmp_path, fetch=Files())
    have = frozenset({"present", "past", "future", "subjunctive"})
    planned = forms.plan(forms.Survey([forms.Candidate(1, "κοιμάμαι", "greek", have=have)], {}), u, None)
    assert [p.added for p in planned.filled] == [True]
    lines = planned.filled[0].lines
    assert lines[0] == "imperfect · εγώ: κοιμόμουν" and "perfect · εγώ: έχω κοιμηθεί" in lines and len(lines) == 18


def test_a_table_unimorph_filled_is_not_completed_from_kaikki(tmp_path):
    files = Files()
    survey = forms.Survey([forms.Candidate(1, "собака", "russian", forms.NOUN), forms.Candidate(2, "воздух", "russian", forms.NOUN)], {})
    result = forms.plan(survey, forms.UniMorph(tmp_path, fetch=files), None)
    by_word = {p.word: p.lines for p in result.filled}
    # UniMorph's 11 of 12 lines are kept as they are; the missing accusative plural isn't filled in.
    assert len(by_word["собака"]) == 11 and not any("accusative · plural" in line for line in by_word["собака"])
    # воздух isn't in UniMorph's file: kaikki's table is used, unstressed.
    assert len(by_word["воздух"]) == 12 and "genitive · singular: воздуха" in by_word["воздух"]
    assert [u for u in files.fetched if "kaikki.org" in u] == ["https://kaikki.org/dictionary/Russian/meaning/%D0%B2/%D0%B2%D0%BE/%D0%B2%D0%BE%D0%B7%D0%B4%D1%83%D1%85.jsonl"]


def test_kaikki_pages_are_kept_and_a_missing_one_is_asked_for_once(tmp_path):
    files = Files()
    u = forms.UniMorph(tmp_path, fetch=files)
    assert set(u.kaikki_nouns("Polish", ["czas", "żaba"])) == {"czas"}
    assert files.fetched[-1] == "https://kaikki.org/dictionary/Polish/meaning/%C5%BC/%C5%BCa/%C5%BCaba.jsonl"
    u.kaikki_nouns("Polish", ["czas", "żaba"])
    assert len(files.fetched) == 2


def test_kaikki_unreachable_is_not_kept(tmp_path):
    calls = []

    def down(url: str, dest: Path) -> None:
        calls.append(url)
        raise urllib.error.URLError("no network")

    u = forms.UniMorph(tmp_path, fetch=down)
    assert u.kaikki_nouns("Polish", ["czas"]) == {}
    assert u.kaikki_nouns("Polish", ["czas"]) == {}
    assert len(calls) == 2
    assert not list(tmp_path.rglob("*.part"))  # nothing half-written left behind


@pytest.fixture
def cut_short():
    """A server that drops the connection partway through its answer, until `whole` is set."""
    state = {"whole": False, "chunked": False}
    body = "".join(f"machen\tmache{i}\tV\n" for i in range(50)).encode()

    class Handler(http.server.BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def do_GET(self):
            sent = body if state["whole"] else body[: len(body) // 2]
            self.send_response(200)
            self.send_header("Connection", "close")
            if state["chunked"]:
                self.send_header("Transfer-Encoding", "chunked")
                self.end_headers()
                self.wfile.write(b"%x\r\n" % len(body) + sent)
            else:
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(sent)
            self.close_connection = True

        def log_message(self, *args):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield state, f"http://127.0.0.1:{server.server_port}/", body
    server.shutdown()
    server.server_close()


@pytest.mark.parametrize("chunked", [False, True])
def test_a_download_cut_short_is_not_kept(tmp_path, cut_short, chunked):
    state, url, body = cut_short
    state["chunked"] = chunked
    u = forms.UniMorph(tmp_path, fetch=lambda _, dest: forms._download(url, dest))
    with pytest.raises(OSError, match="the download stopped"):
        u.path("deu")
    assert u.kaikki_nouns("Polish", ["czas"]) == {}
    assert not [p for p in tmp_path.rglob("*") if p.is_file()]
    if not chunked:
        state["whole"] = True
        assert u.path("deu").read_bytes() == body


def test_a_file_kept_before_downloads_were_checked_is_fetched_again(tmp_path):
    (tmp_path / "pol").write_text("but\tbu")  # cut short, with nothing to say so
    u = forms.UniMorph(tmp_path, fetch=Files())
    assert u.plurals_of("pol", ["buty"]) == {"buty": "but"}
    assert not (tmp_path / "pol").exists()


def test_a_note_deleted_while_its_forms_are_looked_up_is_passed_over(tmp_path):
    col = Collection(str(tmp_path / "c.anki2"))
    try:
        basic = col.models.by_name("Basic")
        col.models.add_field(basic, col.models.new_field(forms.FIELD))
        col.models.update_dict(basic)
        note = col.new_note(basic)
        note["Front"] = "esperar"
        col.add_note(note, col.decks.id("D"))
        plan = forms.FillPlan([forms.Planned(1, "gone", ["x"]), forms.Planned(note.id, "esperar", ["present · yo: espero"])], [], [], 0)
        assert forms.apply(col, plan) == 1
        assert col.get_note(note.id)[forms.FIELD] == "present · yo: espero"
    finally:
        col.close()


def test_a_filled_verb_gets_the_lines_of_a_group_its_table_gained_and_nothing_else_changes(tmp_path):
    es = forms.TABLES["spanish"]
    old = "<br>".join(f"{t.group} · {r.label}: x" for t in es.tables for r in t.rows if t.group not in ("perfect", "progressive", "imperative"))
    have = forms.lacks_groups(es, old)
    assert have == frozenset({"present", "preterite", "imperfect", "future", "conditional", "present subjunctive"})
    comer = _forms("comiendo V;V.CVB;PRS", "comiéndolo V;V.CVB;PRS;ACC;PRO;3;SG", "comido V;V.PTCP;PST;MASC;SG", "comida V;V.PTCP;PST;FEM;SG", "como V;IND;PRS;1;SG")
    assert forms.added_lines(es, "comer", {"comer": comer}, have) == ["perfect · participle: comido", "progressive · gerund: comiendo"]
    # A reflexive's participle and gerund are its base verb's, with no pronoun put in front.
    assert forms.added_lines(es, "comerse", {"comer": comer}, have) == ["perfect · participle: comido", "progressive · gerund: comiendo"]
    # A field with everything, an empty one, one in a shape of its own, and one cut down to a line of the learner's own are left alone.
    full = "<br>".join(f"{t.group} · {r.label}: x" for t in es.tables for r in t.rows)
    assert forms.lacks_groups(es, full) is None
    assert forms.lacks_groups(es, "") is None
    assert forms.lacks_groups(es, "yo como, tú comes") is None
    assert forms.lacks_groups(es, "present · yo: espero (mine)") is None

    col = Collection(str(tmp_path / "c.anki2"))
    try:
        nt = col.models.by_name("Basic")
        col.models.add_field(nt, col.models.new_field(forms.FIELD))
        col.models.update_dict(nt)
        note = col.new_note(col.models.by_name("Basic"))
        note["Front"], note[forms.FIELD] = "comer", old
        col.add_note(note, col.decks.id("D"))
        added = forms.Planned(note.id, "comer", ["perfect · participle: comido", "progressive · gerund: comiendo"], added=True)
        assert forms.apply(col, forms.FillPlan([added], [], {}, 0)) == 1
        assert col.get_note(note.id)[forms.FIELD] == old + "<br>perfect · participle: comido<br>progressive · gerund: comiendo"
        # Run again, nothing is added twice.
        assert forms.apply(col, forms.FillPlan([added], [], {}, 0)) == 0
    finally:
        col.close()


def test_every_group_a_grammar_point_links_to_is_one_the_fill_writes():
    # The app finds a form's grammar point by its group's name (src/core/grammar.ts), so a group
    # renamed here would quietly unlink it. Languages the fill doesn't cover are written by hand.
    catalog = Path(__file__).resolve().parents[2] / "reader" / "src" / "franki_reader" / "grammar_points.json"
    tables = {"es": "spanish", "pl": "polish", "ru": "russian", "de": "german", "el": "greek", "fr": "french", "nb": "norwegian"}
    linked = [(p["language"], g) for p in json.loads(catalog.read_text(encoding="utf-8"))["points"] for g in p.get("forms", [])]
    assert linked
    for language, group in linked:
        if language in tables:
            written = forms.TABLES[tables[language]]
            # A tense's group is a verb table's, a case's a noun table's (ru.genitive links "genitive").
            assert group in {t.group for t in written.tables + written.noun_tables}, (language, group)


def test_downloads_each_file_once(tmp_path):
    files = Files()
    u = forms.UniMorph(tmp_path, fetch=files)
    assert set(u.forms_of("spa", ["esperar", "nada"])) == {"esperar"}
    u.forms_of("spa", ["esperar"])
    assert files.fetched == ["https://raw.githubusercontent.com/unimorph/spa/master/spa"]


OMNI_FIELDS = "Entry,Meaning,Language,PartOfSpeech,Forms"


def omni(desktop, fields: str = OMNI_FIELDS) -> list[int]:
    """Puts an Omnilanguage note type with some verbs on the server, from the user's computer."""
    note = lambda **f: json.dumps(f)  # noqa: E731
    out = desktop.run(
        "add-notetype", "Omnilanguage", fields,
        "+", "add-fields-note", "Omnilanguage", "Español", note(Entry="esperar", Meaning="to wait", Language="spanish", PartOfSpeech="verb"),
        "+", "add-fields-note", "Omnilanguage", "Español", note(Entry="inventadear", Meaning="made up", Language="spanish"), "verb",
        "+", "add-fields-note", "Omnilanguage", "Español", note(Entry="la casa", Meaning="house", Language="spanish", PartOfSpeech="noun"),
        "+", "add-fields-note", "Omnilanguage", "Polski", note(Entry="czekać", Meaning="to wait", Language="polish", PartOfSpeech="verb"),
        "+", "add-fields-note", "Omnilanguage", "Polski", note(Entry="te buty", Meaning="shoes", Language="polish", PartOfSpeech="noun"),
        "+", "add-fields-note", "Omnilanguage", "Polski", note(Entry="ten czas", Meaning="time", Language="polish", PartOfSpeech="noun"),
        "+", "add-fields-note", "Omnilanguage", "Thai", note(Entry="รอ", Meaning="to wait", Language="thai", PartOfSpeech="verb"),
        "+", "sync",
    )
    return out["notes"]


@pytest.fixture
async def forms_client(cm, tmp_path):
    files = Files()
    async with Client(build_server(cm, unimorph=forms.UniMorph(tmp_path / "unimorph", fetch=files))) as c:
        c.files = files
        yield c


async def test_previews_then_fills_and_the_lines_reach_another_device(forms_client, desktop):
    esperar, _, casa, czekac, buty, _, _ = omni(desktop)
    preview = await call(forms_client, "fill_forms")
    # ten czas from kaikki.org, as UniMorph's file doesn't have it.
    assert [w["word"] for w in preview["would_fill"]] == ["esperar", "czekać", "te buty", "ten czas"]
    assert preview["would_fill"][2]["lines"][0] == "nominative · plural: buty"
    assert preview["written"] == 0 and preview["not_found"] == ["inventadear"]
    # Spanish has verb tables but no noun tables, so la casa is reported, not skipped silently.
    assert preview["other_languages"] == {"spanish nouns": 1, "thai": 1}
    assert "accusative · singular: <form>" in preview["table"]["polish nouns"]
    assert preview["auto_fill"] == []

    # Nothing was written by the preview.
    assert desktop.run("sync", "+", "fields", f"nid:{esperar}")["fields"][str(esperar)]["Forms"] == ""

    done = await call(forms_client, "fill_forms", dry_run=False, query="deck:Español")
    assert done["written"] == 1 and [w["word"] for w in done["filled"]] == ["esperar"]
    fields = desktop.run("sync", "+", "fields", f"nid:{esperar} OR nid:{casa} OR nid:{czekac} OR nid:{buty}")["fields"]
    assert fields[str(esperar)]["Forms"].split("<br>")[:2] == ["present · yo: espero", "present · tú: esperas"]
    assert fields[str(casa)]["Forms"] == "" and fields[str(czekac)]["Forms"] == "" and fields[str(buty)]["Forms"] == ""

    done = await call(forms_client, "fill_forms", dry_run=False, query="deck:Polski")
    assert done["written"] == 3
    fields = desktop.run("sync", "+", "fields", f"nid:{buty}")["fields"]
    assert "genitive · plural: butów" in fields[str(buty)]["Forms"].split("<br>")


async def test_never_overwrites_a_field_with_something_in_it(forms_client, desktop):
    esperar = omni(desktop)[0]
    desktop.run("sync")
    # The user's own correction, made in Anki.
    col = Collection(str(desktop.path))
    try:
        n = col.get_note(esperar)
        n["Forms"] = "present · yo: espero (mine)"
        col.update_note(n)
    finally:
        col.close()
    desktop.run("sync")
    out = await call(forms_client, "fill_forms", dry_run=False)
    assert "esperar" not in [w["word"] for w in out["filled"]]
    assert desktop.run("sync", "+", "fields", f"nid:{esperar}")["fields"][str(esperar)]["Forms"] == "present · yo: espero (mine)"


async def test_says_how_to_add_the_field_when_the_note_type_has_none(forms_client, desktop):
    omni(desktop, "Entry,Meaning,Language,PartOfSpeech")
    message = await call_error(forms_client, "fill_forms")
    assert "no Forms field yet" in message and "add_field" in message


async def test_the_daily_fill_runs_only_once_turned_on(cm, desktop, tmp_path):
    esperar = omni(desktop)[0]
    unimorph = forms.UniMorph(tmp_path / "unimorph", fetch=Files())
    async with Client(build_server(cm, unimorph=unimorph)) as c:
        async with anyio.create_task_group() as tg:
            tg.start_soon(forms.auto_fill_loop, cm, unimorph, 0, 0.2)
            await anyio.sleep(1)
            assert desktop.run("sync", "+", "fields", f"nid:{esperar}")["fields"][str(esperar)]["Forms"] == ""
            assert (await call(c, "set_forms_auto_fill", on=True))["auto_fill"] == sorted(forms.FILL_LANGUAGES.values())
            await anyio.sleep(1.5)
            tg.cancel_scope.cancel()
    assert desktop.run("sync", "+", "fields", f"nid:{esperar}")["fields"][str(esperar)]["Forms"].startswith("present · yo: espero")


async def test_the_daily_fill_keeps_to_the_languages_it_is_on_for(cm, desktop, tmp_path):
    esperar, _, _, czekac, *_ = omni(desktop)
    unimorph = forms.UniMorph(tmp_path / "unimorph", fetch=Files())
    async with Client(build_server(cm, unimorph=unimorph)) as c:
        assert (await call(c, "set_forms_auto_fill", on=True, language="Polski"))["auto_fill"] == ["polish"]
        assert "aren't filled for Thai" in await call_error(c, "set_forms_auto_fill", on=True, language="Thai")
        async with anyio.create_task_group() as tg:
            tg.start_soon(forms.auto_fill_loop, cm, unimorph, 0, 0.2)
            await anyio.sleep(1.5)
            tg.cancel_scope.cancel()
        fields = desktop.run("sync", "+", "fields", f"nid:{esperar} OR nid:{czekac}")["fields"]
        assert fields[str(czekac)]["Forms"] != "" and fields[str(esperar)]["Forms"] == ""
        # One language turned off out of all of them, and then all of them off, the one chosen on its own included.
        await call(c, "set_forms_auto_fill", on=True)
        assert "polish" not in (await call(c, "set_forms_auto_fill", on=False, language="polish"))["auto_fill"]
        assert (await call(c, "set_forms_auto_fill", on=False))["auto_fill"] == []


def test_reads_the_daily_fill_as_the_app_does():
    every = frozenset(forms.FILL_LANGUAGES)
    assert forms.fill_languages(None) == forms.fill_languages(False) == forms.fill_languages("yes") == frozenset()
    assert forms.fill_languages(True) == every
    assert forms.fill_languages({"languages": {"pl": True, "de": "yes", "xx": True}}) == {"pl"}
    assert forms.fill_languages({"on": True, "languages": {"pl": False}}) == every - {"pl"}
    # Every language with a table to fill from has a code, or the app couldn't turn it on.
    assert set(forms.FILL_LANGUAGES.values()) == {*forms.TABLES, forms.JAPANESE}


def japanese_verbs(desktop) -> list[int]:
    """Two Japanese verbs, an adjective and a noun on the server."""
    note = lambda **f: json.dumps(f)  # noqa: E731
    return desktop.run(
        "add-notetype", "Omnilanguage", OMNI_FIELDS + ",KanaReading",
        "+", "add-fields-note", "Omnilanguage", "日本語", note(Entry="帰る", Meaning="to go home", Language="japanese", PartOfSpeech="verb", KanaReading="かえる"),
        "+", "add-fields-note", "Omnilanguage", "日本語", note(Entry="食べた", Meaning="ate", Language="japanese", PartOfSpeech="verb"),
        "+", "add-fields-note", "Omnilanguage", "日本語", note(Entry="劇団", Meaning="theater company", Language="japanese", PartOfSpeech="noun"),
        "+", "add-fields-note", "Omnilanguage", "日本語", note(Entry="静か", Meaning="quiet", Language="japanese", PartOfSpeech="adjective", KanaReading="しずか"),
        "+", "sync",
    )["notes"]


def reader_answering(answer):
    """Read & Listen's /api/conjugations, answering `answer` (None: out of reach), and what it was asked."""
    asked: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        asked.append(json.loads(request.content))
        return httpx.Response(200, json={"forms": answer}) if answer is not None else httpx.Response(502)

    return ReaderClient(ReaderSettings("http://reader", "pw"), httpx.AsyncClient(transport=httpx.MockTransport(handler))), asked


async def test_japanese_verbs_are_conjugated_by_read_and_listen(cm, desktop, tmp_path):
    kaeru, tabeta, _, shizuka = japanese_verbs(desktop)
    reader, asked = reader_answering([["past · plain: 帰った / かえった"], None, ["past · plain: 静かだった / しずかだった"]])
    unimorph = forms.UniMorph(tmp_path / "unimorph", fetch=Files())
    async with Client(build_server(cm, unimorph=unimorph, reader=reader)) as c:
        done = await call(c, "fill_forms", dry_run=False)
    # An adjective is asked for as a verb is: Read & Listen tells them apart.
    assert asked == [{"verbs": [{"entry": "帰る", "reading": "かえる"}, {"entry": "食べた", "reading": ""}, {"entry": "静か", "reading": "しずか"}]}]
    assert done["filled"] == [{"note_id": kaeru, "word": "帰る", "lines": ["past · plain: 帰った / かえった"]},
                              {"note_id": shizuka, "word": "静か", "lines": ["past · plain: 静かだった / しずかだった"]}]
    assert done["not_found"] == ["食べた"] and done["other_languages"] == {"japanese nouns": 1}
    assert "past · plain: <form> / <reading>" in done["table"]["japanese"]
    assert "adverb · plain: <form> / <reading>" in done["table"]["japanese adjectives"]
    fields = desktop.run("sync", "+", "fields", f"nid:{kaeru} OR nid:{tabeta}")["fields"]
    assert fields[str(kaeru)]["Forms"] == "past · plain: 帰った / かえった" and fields[str(tabeta)]["Forms"] == ""


async def test_without_read_and_listen_japanese_verbs_are_left_empty_and_it_says_why(cm, desktop, tmp_path):
    japanese_verbs(desktop)
    reader, _ = reader_answering(None)
    async with Client(build_server(cm, unimorph=forms.UniMorph(tmp_path / "unimorph", fetch=Files()), reader=reader)) as c:
        preview = await call(c, "fill_forms")
    assert preview["would_fill"] == [] and preview["not_found"] == []
    assert preview["japanese_skipped"].startswith("3 Japanese verbs and adjectives were left empty")


def test_a_limit_counts_only_notes_with_lines_so_unfillable_ones_never_use_up_a_batch():
    found = [forms.Planned(i, f"w{i}", ["line"]) for i in range(5)]
    planned = forms.FillPlan(found, ["nowhere"] * 30, {}, 0)
    cut = forms.cut(planned, 2)
    assert [p.note_id for p in cut.filled] == [0, 1] and cut.remaining == 3 and len(cut.not_found) == 30
    assert forms.cut(planned, None) is planned and forms.cut(planned, 9) is planned


def test_an_adjective_gets_its_forms_by_case_gender_and_number(tmp_path):
    u = forms.UniMorph(tmp_path, fetch=Files())
    pl = polish()
    found = u.forms_of("pol", ["nowy"], pos="ADJ")
    lines = forms.adjective_lines_for(pl, "nowy (new)", found)
    assert len(lines) == forms.rows_in(pl, pl.adjective_tables) == 23
    assert lines[:5] == ["nominative · masculine: nowy", "nominative · feminine: nowa", "nominative · neuter: nowe",
                         "nominative · virile plural: nowi", "nominative · plural: nowe"]
    # A masculine that is alive takes the genitive's form; a group with a man in it takes its own plural.
    assert "accusative · masculine animate: nowego" in lines and "accusative · masculine: nowy" in lines
    assert "accusative · virile plural: nowych" in lines and "accusative · plural: nowe" in lines
    assert "locative · feminine: nowej" in lines and "instrumental · plural: nowymi" in lines

    ru = forms.TABLES["russian"]
    lines = forms.adjective_lines_for(ru, "новый", u.forms_of("rus", ["новый"], pos="ADJ"))
    assert len(lines) == forms.rows_in(ru, ru.adjective_tables) == 22
    # The short forms (нов, нова) are no line's.
    assert "nominative · masculine: новый" in lines and "accusative · plural animate: новых" in lines
    assert "accusative · plural: новые" in lines and "prepositional · masculine: новом" in lines

    el = forms.TABLES["greek"]
    lines = forms.adjective_lines_for(el, "ωραίος", u.forms_of("ell", ["ωραίος"], pos="ADJ"))
    # No comparative (ωραιότερος) takes a line: they are left out when the file is read.
    assert len(lines) == 18 and lines[:3] == ["nominative · masculine: ωραίος", "nominative · feminine: ωραία", "nominative · neuter: ωραίο"]
    assert "genitive · feminine: ωραίας" in lines and "accusative · masculine plural: ωραίους" in lines


def test_a_norwegian_adjective_has_its_neuter_plural_and_definite(tmp_path):
    u = forms.UniMorph(tmp_path, fetch=Files())
    nb = forms.TABLES["norwegian"]
    found = u.forms_of("nob", ["stor", "liten", "blå"], pos="ADJ")
    # store is UniMorph's "DEF;SG+PL": the plural and the definite.
    assert forms.adjective_lines_for(nb, "stor", found) == [
        "indefinite · neuter: stort", "indefinite · plural: store", "definite · singular: store"]
    # liten's definite isn't its plural, and its superlative (minste) is never taken for the definite.
    assert forms.adjective_lines_for(nb, "liten", found) == [
        "indefinite · neuter: lite", "indefinite · plural: små", "definite · singular: lille"]
    assert forms.adjective_lines_for(nb, "blå", found)[1] == "indefinite · plural: blå"


def test_a_norwegian_noun_has_its_definite_and_plurals(tmp_path):
    u = forms.UniMorph(tmp_path, fetch=Files())
    nb = forms.TABLES["norwegian"]
    found = u.forms_of("nob", ["bil", "bok", "hus", "mann"], pos="N")
    assert forms.noun_of(nb, "en bil") == ("bil", False)
    assert forms.noun_lines_for(nb, "en bil", found, {}) == [
        "definite · singular: bilen", "indefinite · plural: biler", "definite · plural: bilene"]
    # A feminine's definite and a neuter's definite plural each have two forms: Bokmål's own is written.
    assert forms.noun_lines_for(nb, "ei bok", found, {})[0] == "definite · singular: boken"
    assert forms.noun_lines_for(nb, "et hus", found, {}) == [
        "definite · singular: huset", "indefinite · plural: hus", "definite · plural: husene"]
    assert forms.noun_lines_for(nb, "en mann", found, {})[1:] == ["indefinite · plural: menn", "definite · plural: mennene"]


def test_an_adjective_from_kaikki_reads_each_languages_table():
    page = lambda w: (KAIKKI / f"{w}.jsonl").read_text(encoding="utf-8")  # noqa: E731
    pl = polish()
    lines = forms.adjective_lines_for(pl, "duży", {"duży": forms.kaikki_adjective_forms(page("duży"))})
    # The nominative column Wiktextract leaves unread is the nominative; the virile plural is duzi (UniMorph has duży).
    assert len(lines) == 23 and lines[3] == "nominative · virile plural: duzi" and lines[4] == "nominative · plural: duże"
    assert "accusative · masculine animate: dużego" in lines and "accusative · virile plural: dużych" in lines
    ru = forms.TABLES["russian"]
    lines = forms.adjective_lines_for(ru, "хороший", {"хороший": forms.kaikki_adjective_forms(page("хороший"), unstress=True)})
    # Stress marks off, no short form (хорош), and the first of two feminine instrumentals.
    assert len(lines) == 22 and lines[0] == "nominative · masculine: хороший"
    assert "instrumental · feminine: хорошей" in lines and "accusative · plural animate: хороших" in lines
    el = forms.TABLES["greek"]
    lines = forms.adjective_lines_for(el, "μεγάλος", {"μεγάλος": forms.kaikki_adjective_forms(page("μεγάλος"))})
    # Not the comparative's table (μεγαλύτερος), which the page lists after it.
    assert len(lines) == 18 and "accusative · masculine plural: μεγάλους" in lines and not any("μεγαλύτερ" in x for x in lines)


def test_a_word_kaikki_could_not_be_reached_for_waits_for_the_next_fill(tmp_path):
    files = Files()
    down = True

    def fetch(url: str, dest: Path) -> None:
        if down and "kaikki.org" in url:
            raise urllib.error.URLError("down")
        files(url, dest)

    u = forms.UniMorph(tmp_path, fetch=fetch)
    survey = forms.Survey([forms.Candidate(1, "duży", "polish", forms.ADJECTIVE), forms.Candidate(2, "manger", "french"),
                           forms.Candidate(3, "ten czas", "polish", forms.NOUN), forms.Candidate(4, "stor", "norwegian", forms.ADJECTIVE)], {})
    plan = forms.plan(survey, u, None)
    # duży is in UniMorph, but with its virile plural wrong, so it isn't filled from there either.
    assert [p.word for p in plan.filled] == ["stor"]
    assert sorted(plan.unanswered) == ["duży", "manger", "ten czas"] and plan.not_found == []
    down = False
    plan = forms.plan(survey, u, None)
    assert {p.word: p.lines for p in plan.filled}["duży"][3] == "nominative · virile plural: duzi"
    assert plan.unanswered == []


def test_the_plan_reads_an_adjective_from_kaikki_first_and_unimorph_after(tmp_path):
    u = forms.UniMorph(tmp_path, fetch=Files())
    survey = forms.Survey([forms.Candidate(1, "duży", "polish", forms.ADJECTIVE), forms.Candidate(2, "nowy (new)", "polish", forms.ADJECTIVE),
                           forms.Candidate(3, "stor", "norwegian", forms.ADJECTIVE), forms.Candidate(4, "en bil", "norwegian", forms.NOUN)], {})
    plan = forms.plan(survey, u, None)
    by_word = {p.word: p.lines for p in plan.filled}
    assert by_word["duży"][3] == "nominative · virile plural: duzi"
    # nowy has no kaikki page here, so it comes from UniMorph's file; Norwegian is read from UniMorph alone.
    assert by_word["nowy (new)"][0] == "nominative · masculine: nowy"
    assert by_word["stor"] == ["indefinite · neuter: stort", "indefinite · plural: store", "definite · singular: store"]
    assert by_word["en bil"][0] == "definite · singular: bilen"
    assert not any("Norwegian" in url for url in u.fetch.fetched)  # type: ignore[attr-defined]
