"""Which of a verb's forms are marked irregular (franki_mcp/irregular.py) and the tool that marks fields filled before."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from anki.collection import Collection  # noqa: F401 - first, for the anki package's imports
from conftest import call
from franki_mcp import forms, irregular
from franki_mcp.irregular import NOUN_CONDITION, NOUNISH, Analogy, japanese_irregular, mark, marked_lines, noun_irregular
from franki_mcp.server import build_server
from mcp import Client

pytestmark = pytest.mark.anyio

YO = "present · yo"
ROWS = [(YO, frozenset({"V", "PRS", "IND", "1", "SG"}))]
# Forty made-up -ar verbs of the same length, so none is another with a prefix, each taking -o.
STEMS = [c + v + d for c in "bdfgkl" for v in "aeiou" for d in "mnr"][:40]


def spanish_like(extra: list[tuple[str, str]] = ()) -> Analogy:
    lines = [(f"{s}ar", f"{s}o", ROWS[0][1]) for s in STEMS] + [(lemma, form, ROWS[0][1]) for lemma, form in extra]
    return Analogy.build(ROWS, lines, lambda forms_: forms_[0])


def test_a_form_made_as_most_verbs_of_its_ending_make_theirs_is_regular():
    analogy = spanish_like()
    assert not analogy.irregular(YO, "esperar", "espero")
    # Accents are compared without them.
    assert not analogy.irregular(YO, "esperár", "esperó")


def test_a_stem_change_or_a_form_of_its_own_is_irregular():
    analogy = spanish_like()
    assert analogy.irregular(YO, "pensar", "pienso")
    assert analogy.irregular(YO, "estar", "estoy")


def test_an_ending_too_rare_to_say_and_the_infinitive_itself_are_left_unmarked():
    analogy = spanish_like()
    assert not analogy.irregular(YO, "decil", "digo")
    assert not analogy.irregular(YO, "pensar", "pensar")
    assert not analogy.irregular("preterite · yo", "pensar", "pensé")


def test_a_shape_shared_by_enough_verbs_is_regular():
    # A fifth of the class making -go is enough to call -go regular for that ending.
    analogy = spanish_like([(f"{s}er", f"{s}go") for s in STEMS[:10]] + [(f"{s}er", f"{s}o") for s in STEMS[10:35]])
    assert not analogy.irregular(YO, "poner", "pongo")


def test_the_first_of_two_spellings_is_compared():
    analogy = spanish_like()
    assert not analogy.irregular(YO, "esperar", "espero / esperito")


def test_a_verb_made_from_another_by_a_prefix_is_recognized():
    lemmas = {"tener", "mantener"}
    assert irregular._derived("mantener", lemmas) and not irregular._derived("tener", lemmas)


def test_german_moves_a_separable_prefix_back_and_takes_ge_out_of_a_participle():
    assert irregular._token("aufstehen", "stehe auf", True) == "aufstehe"
    assert irregular._script("machen", "gemacht", 2, True) == ("en", "t")
    assert irregular._script("machen", "gemacht", 2, False) == ("*", "gemacht")


def test_marked_lines_marks_only_plain_lines_of_the_usual_shape():
    lines = ["present · yo: pienso", "present · tú: piensas", f"present · él: {mark('piensa')}", "a note of my own"]
    out = marked_lines(lines, lambda key, answer: answer.startswith("pien"))
    assert out == [f"present · yo: {mark('pienso')}", f"present · tú: {mark('piensas')}", lines[2], lines[3]]


def test_japanese_marks_the_listed_verbs_and_only_their_listed_lines():
    assert japanese_irregular("する")("past · plain", "した")
    assert japanese_irregular("来る (くる)")("te-form · plain", "来て")
    going = japanese_irregular("行く")
    assert going("te-form · plain", "行って") and not going("negative · plain", "行かない")
    assert not japanese_irregular("食べる")("past · plain", "食べた")


async def test_the_tool_previews_then_marks_and_leaves_a_formatted_line_alone(cm, desktop, tmp_path):
    note = lambda **f: json.dumps(f)  # noqa: E731
    suru_forms = "past · plain: した<br>negative · plain: <b>しない</b><br>my own note"
    out = desktop.run(
        "add-notetype", "Omnilanguage", "Entry,Meaning,Language,PartOfSpeech,Forms",
        "+", "add-fields-note", "Omnilanguage", "日本語", note(Entry="する", Meaning="to do", Language="japanese", PartOfSpeech="verb", Forms=suru_forms),
        "+", "add-fields-note", "Omnilanguage", "日本語", note(Entry="食べる", Meaning="to eat", Language="japanese", PartOfSpeech="verb", Forms="past · plain: 食べた"),
        "+", "sync",
    )
    suru, taberu = out["notes"]
    async with Client(build_server(cm, unimorph=forms.UniMorph(tmp_path / "unimorph", fetch=lambda url, dest: Path(dest).write_text("")))) as c:
        preview = await call(c, "mark_irregular_forms")
        assert preview["would_mark"] == [{"note_id": suru, "word": "する", "irregular": ["past · plain"]}]
        assert preview["written"] == 0 and preview["remaining"] == 0
        done = await call(c, "mark_irregular_forms", dry_run=False)
        assert done["written"] == 1
        again = await call(c, "mark_irregular_forms")
        assert again["would_mark"] == []
    fields = desktop.run("sync", "+", "fields", f"nid:{suru} OR nid:{taberu}")["fields"]
    assert fields[str(suru)]["Forms"] == f"past · plain: {mark('した')}<br>negative · plain: <b>しない</b><br>my own note"
    assert fields[str(taberu)]["Forms"] == "past · plain: 食べた"


# Nouns: a made-up -ek class whose e drops out (domek: domku, domki), and a few nouns taking -y (noc: nocy, noce).
NOUN_ROWS = [(f"{case} · {number}", frozenset({"N", tag, num})) for case, tag in (("genitive", "GEN"), ("nominative", "NOM"), ("accusative", "ACC"))
             for number, num in (("singular", "SG"), ("plural", "PL"))]


def polish_like() -> Analogy:
    feats = dict(NOUN_ROWS)
    lines = []
    for s in STEMS:
        lines += [(f"{s}ek", f"{s}ku", feats["genitive · singular"]), (f"{s}ek", f"{s}ki", feats["nominative · plural"]),
                  (f"{s}ek", f"{s}ek", feats["accusative · singular"])]
    for s in STEMS[:12]:
        lines += [(f"{s}oc", f"{s}ocy", feats["genitive · singular"]), (f"{s}oc", f"{s}oce", feats["nominative · plural"])]
    for s in STEMS[12:40]:
        lines += [(f"{s}oc", f"{s}oca", feats["genitive · singular"]), (f"{s}oc", f"{s}oki", feats["nominative · plural"])]
    return Analogy.build(NOUN_ROWS, lines, lambda forms_: forms_[0], kinds=NOUNISH, condition=NOUN_CONDITION)


def test_a_noun_form_is_judged_against_nouns_of_its_ending_and_genitive():
    analogy = polish_like()
    domek = ["genitive · singular: domku", "nominative · plural: domki", "accusative · singular: domek"]
    assert marked_lines(domek, noun_irregular(analogy, "domek", domek)) == domek
    # noc takes -y and -e like the others whose genitive is -y, though most -oc nouns take -a and -i.
    noc = ["genitive · singular: nocy", "nominative · plural: noce"]
    assert marked_lines(noc, noun_irregular(analogy, "noc", noc)) == noc
    koc = ["genitive · singular: koca", "nominative · plural: koce"]
    assert marked_lines(koc, noun_irregular(analogy, "koc", koc)) == ["genitive · singular: koca", f"nominative · plural: {mark('koce')}"]


def test_a_genitive_that_drops_the_stem_is_irregular_and_an_accusative_like_the_genitive_is_not():
    analogy = polish_like()
    pies = ["genitive · singular: psa", "accusative · singular: psa"]
    assert marked_lines(pies, noun_irregular(analogy, "pies", pies)) == [f"genitive · singular: {mark('psa')}", "accusative · singular: psa"]
    # A noun too short to cut a letter from keeps its whole self as the stem: ус, уса is regular.
    us = ["genitive · singular: уса"]
    assert marked_lines(us, noun_irregular(analogy, "ус", us)) == us



async def test_the_tool_marks_a_nouns_genitive_that_drops_its_stem_and_skips_a_plural_only_noun(cm, desktop, tmp_path):
    note = lambda **f: json.dumps(f)  # noqa: E731
    out = desktop.run(
        "add-notetype", "Omnilanguage", "Entry,Meaning,Language,PartOfSpeech,Gender,Forms",
        "+", "add-fields-note", "Omnilanguage", "Polski", note(Entry="pies", Meaning="dog", Language="polish", PartOfSpeech="noun", Gender="m",
                                                                Forms="genitive · singular: psa<br>nominative · plural: psy"),
        "+", "add-fields-note", "Omnilanguage", "Polski", note(Entry="drzwi", Meaning="door", Language="polish", PartOfSpeech="noun", Gender="pl",
                                                                Forms="genitive · plural: drzwi"),
        "+", "sync",
    )
    pies, _ = out["notes"]
    async with Client(build_server(cm, unimorph=forms.UniMorph(tmp_path / "unimorph", fetch=lambda url, dest: Path(dest).write_text("")))) as c:
        preview = await call(c, "mark_irregular_forms")
    assert preview["would_mark"] == [{"note_id": pies, "word": "pies", "irregular": ["genitive · singular"]}]
