"""Which of a verb's forms are marked irregular (franki_mcp/irregular.py) and the tool that marks fields filled before."""

from __future__ import annotations

import io
import json
import urllib.error
import urllib.parse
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


# ---- rare plurals and forms kept unmarked ----

KAIKKI = Path(__file__).parent / "kaikki"


def page(word: str) -> str:
    return (KAIKKI / f"{word}.jsonl").read_text(encoding="utf-8")


def test_wiktionary_says_which_nouns_are_uncountable_and_which_plural_cells_are_unused():
    gen_pl, nom_pl = frozenset({"N", "GEN", "PL"}), frozenset({"N", "NOM", "PL"})
    # mleko: five of its six senses are uncountable. мясо: its plural is written with * and ⟐, hardly used.
    assert forms.kaikki_rare_plural(page("mleko"))[0]
    uncountable, cells = forms.kaikki_rare_plural(page("мясо"))
    assert uncountable and cells[gen_pl] == forms.RARE and cells[nom_pl] == forms.RARE
    # υγεία has a plural, but its table has no genitive plural; ζάχαρη's plural is said to be rare.
    assert forms.kaikki_rare_plural(page("υγεία")) == (False, {gen_pl: forms.EMPTY})
    assert forms.kaikki_rare_plural(page("ζάχαρη"))[0]
    # тьма's plural is in use as far as Wiktionary says; para is also "couple", and воздух has a countable entry too.
    for word in ("тьма", "para", "воздух", "czas"):
        assert forms.kaikki_rare_plural(page(word)) == (False, {}), word


class Pages:
    """kaikki.org's pages as the tests have them (tests/kaikki), counting what's asked for; `down` makes every fetch fail."""

    def __init__(self, down: bool = False):
        self.down = down
        self.fetched: list[str] = []

    def __call__(self, url: str, dest: Path) -> None:
        self.fetched.append(url)
        if self.down:
            raise OSError("no route to host")
        if "kaikki.org" in url:
            word = KAIKKI / urllib.parse.unquote(url.rsplit("/", 1)[1])
            if not word.exists():
                raise urllib.error.HTTPError(url, 404, "Not Found", {}, io.BytesIO())  # type: ignore[arg-type]
            dest.write_text(word.read_text(encoding="utf-8"), encoding="utf-8")
        else:
            dest.write_text("", encoding="utf-8")


def every_plural_irregular(_analogy, _word, _lines):
    """A noun analogy that calls every plural irregular, so each test says which of them stay unmarked."""
    return lambda key, _answer: key.endswith(" · plural")


def noun_lines(nom_pl: str, gen_pl: str, gen_sg: str = "x") -> list[str]:
    return [f"genitive · singular: {gen_sg}", f"nominative · plural: {nom_pl}", f"genitive · plural: {gen_pl}"]


def test_a_rare_plural_is_left_unmarked_with_the_reason(monkeypatch, tmp_path):
    monkeypatch.setattr(forms, "noun_irregular", every_plural_irregular)
    unimorph = forms.UniMorph(tmp_path, fetch=Pages())
    rare = forms.RarePlurals(unimorph)
    analogy = Analogy()
    # mleko is uncountable: both its plurals stay unmarked.
    lines, held = forms.mark_noun(forms.TABLES["polish"], analogy, "mleko", noun_lines("mleka", "mlek", "mleka"), rare)
    assert lines == noun_lines("mleka", "mlek", "mleka")
    assert held == dict.fromkeys(["nominative · plural", "genitive · plural"], forms.RARE_UNCOUNTABLE.format(word="mleko"))
    # υγεία has a plural, so only the genitive plural its table leaves empty stays unmarked.
    lines, held = forms.mark_noun(forms.TABLES["greek"], analogy, "η υγεία", noun_lines("υγείες", "υγειών"), rare)
    assert lines == noun_lines(mark("υγείες"), "υγειών")
    assert held == {"genitive · plural": forms.RARE_EMPTY.format(word="υγεία", form="genitive plural")}
    # A form already written with * needs no page: it says so itself (мясо's Forms field).
    lines, held = forms.mark_noun(forms.TABLES["russian"], analogy, "мясо", noun_lines("*мяса", "*мяс"), forms.RarePlurals(forms.UniMorph(tmp_path, fetch=Pages(down=True))))
    assert lines == noun_lines("*мяса", "*мяс") and set(held.values()) == {forms.RARE_STAR}
    # тьма: Wiktionary has nothing against тем, so it's marked like any other form (unmark_irregular_forms is for that).
    lines, held = forms.mark_noun(forms.TABLES["russian"], analogy, "тьма", noun_lines("тьмы", "тем"), rare)
    assert lines == noun_lines(mark("тьмы"), mark("тем")) and held == {}
    # Without a check (the learner opted in), a rare plural is marked like any other.
    lines, held = forms.mark_noun(forms.TABLES["polish"], analogy, "mleko", noun_lines("mleka", "mlek", "mleka"), None)
    assert lines == noun_lines(mark("mleka"), mark("mlek"), "mleka") and held == {}


def test_with_kaikki_out_of_reach_plurals_are_held_back_and_only_one_page_is_tried(monkeypatch, tmp_path):
    monkeypatch.setattr(forms, "noun_irregular", every_plural_irregular)
    pages = Pages(down=True)
    rare = forms.RarePlurals(forms.UniMorph(tmp_path, fetch=pages))
    for word in ("mleko", "kot"):
        lines, held = forms.mark_noun(forms.TABLES["polish"], Analogy(), word, noun_lines("a", "b"), rare)
        assert lines == noun_lines("a", "b") and set(held.values()) == {forms.RARE_UNCHECKED.format(word=word)}
    assert len(pages.fetched) == 1


def test_a_form_kept_unmarked_is_never_marked_and_forgetting_it_lets_it_be_judged_again():
    kept = f"genitive · plural: {irregular.keep_regular(mark('тем'))}"
    assert kept == 'genitive · plural: <span class="regular">тем</span>'
    assert marked_lines([kept], lambda _k, _a: True) == [kept]
    assert irregular.forget_regular('<span class="regular">тем</span>') == "тем"


async def test_the_tools_skip_rare_plurals_skip_forms_and_keep_unmarked_forms_unmarked(cm, desktop, tmp_path, monkeypatch):
    monkeypatch.setattr(forms, "noun_irregular", every_plural_irregular)
    note = lambda **f: json.dumps(f)  # noqa: E731
    fields = lambda entry, language, gender, lines: note(Entry=entry, Meaning="m", Language=language, PartOfSpeech="noun", Gender=gender,  # noqa: E731
                                                          Forms="<br>".join(lines))
    out = desktop.run(
        "add-notetype", "Omnilanguage", "Entry,Meaning,Language,PartOfSpeech,Gender,Forms",
        "+", "add-fields-note", "Omnilanguage", "Polski", fields("mleko", "polish", "n", noun_lines("mleka", "mlek", "mleka")),
        "+", "add-fields-note", "Omnilanguage", "Ελληνικά", fields("η υγεία", "greek", "f", noun_lines("υγείες", "υγειών")),
        "+", "add-fields-note", "Omnilanguage", "Русский", fields("тьма", "russian", "f", noun_lines("тьмы", "тем")),
        "+", "add-fields-note", "Omnilanguage", "Ελληνικά", fields("το γάλα", "greek", "n", noun_lines("γάλατα", "γαλάτων")),
        "+", "sync",
    )
    mleko, ygeia, tma, gala = out["notes"]
    async with Client(build_server(cm, unimorph=forms.UniMorph(tmp_path / "unimorph", fetch=Pages()))) as c:
        preview = await call(c, "mark_irregular_forms")
        assert preview["would_mark"] == [
            {"note_id": ygeia, "word": "η υγεία", "irregular": ["nominative · plural"]},
            {"note_id": tma, "word": "тьма", "irregular": ["nominative · plural", "genitive · plural"]},
            {"note_id": gala, "word": "το γάλα", "irregular": ["nominative · plural", "genitive · plural"]},
        ]
        assert preview["rare_plural_skipped"] == [
            {"note_id": mleko, "word": "mleko", "forms": ["nominative · plural", "genitive · plural"],
             "reason": forms.RARE_UNCOUNTABLE.format(word="mleko")},
            {"note_id": ygeia, "word": "η υγεία", "forms": ["genitive · plural"], "reason": forms.RARE_EMPTY.format(word="υγεία", form="genitive plural")},
        ]
        # γάλα's plurals are turned down for this write only, and one label names nothing.
        done = await call(c, "mark_irregular_forms", dry_run=False, skip=[{"note_id": gala, "forms": ["Genitive · plural", "nominative · plural"]},
                                                                           {"note_id": tma, "forms": ["vocative · plural"]}])
        assert done["written"] == 2 and done["skipped"] == [{"note_id": gala, "word": "το γάλα", "forms": ["nominative · plural", "genitive · plural"]}]
        assert done["unused"] == [{"note_id": tma, "form": "vocative · plural", "reason": "This call wouldn't mark it (or the note isn't in this batch)."}]
        # A later run would mark γάλα's again: keeping them unmarked is what makes it last. тем is marked, so it comes off.
        unmark = await call(c, "unmark_irregular_forms", forms=[{"note_id": gala, "forms": ["nominative · plural", "genitive · plural"]},
                                                                {"note_id": tma, "forms": ["genitive · plural", "dative · plural"]}])
        assert unmark["would_keep_unmarked"] == [{"note_id": gala, "word": "το γάλα", "forms": ["nominative · plural", "genitive · plural"]},
                                                 {"note_id": tma, "word": "тьма", "forms": ["genitive · plural"]}]
        assert unmark["not_changed"][0]["form"] == "dative · plural" and unmark["written"] == 0
        assert (await call(c, "unmark_irregular_forms", dry_run=False, forms=[{"note_id": gala, "forms": ["nominative · plural", "genitive · plural"]},
                                                                               {"note_id": tma, "forms": ["genitive · plural"]}]))["written"] == 2
        again = await call(c, "mark_irregular_forms")
        assert again["would_mark"] == [] and len(again["rare_plural_skipped"]) == 2
        # Opting in marks mleko's rare plurals.
        opted = await call(c, "mark_irregular_forms", rare_plurals=[mleko])
        assert opted["would_mark"] == [{"note_id": mleko, "word": "mleko", "irregular": ["nominative · plural", "genitive · plural"]}]
        # Forgetting lets the next run judge тем again.
        await call(c, "unmark_irregular_forms", dry_run=False, forget=True, forms=[{"note_id": tma, "forms": ["genitive · plural"]}])
        assert (await call(c, "mark_irregular_forms"))["would_mark"] == [{"note_id": tma, "word": "тьма", "irregular": ["genitive · plural"]}]
    got = desktop.run("sync", "+", "fields", f"nid:{gala} OR nid:{tma}")["fields"]
    assert got[str(gala)]["Forms"] == "<br>".join(noun_lines('<span class="regular">γάλατα</span>', '<span class="regular">γαλάτων</span>'))
    assert got[str(tma)]["Forms"] == "<br>".join(noun_lines(mark("тьмы"), "тем"))


def test_fill_forms_writes_a_rare_plural_unmarked_and_says_so(monkeypatch, tmp_path):
    monkeypatch.setattr(forms, "noun_irregular", every_plural_irregular)
    # mleko isn't in the test's (empty) UniMorph file, so its lines come from its kaikki.org page, as for a noun UniMorph lacks.
    planned = forms.plan(forms.Survey([forms.Candidate(1, "mleko", "polish", forms.NOUN)], {}), forms.UniMorph(tmp_path, fetch=Pages()), None)
    [mleko] = planned.filled
    assert "genitive · plural: mlek" in mleko.lines and not any(irregular.is_marked(line) for line in mleko.lines)
    assert set(mleko.rare) >= {"genitive · plural", "nominative · plural"}
    assert forms.rare_plural_list(planned.filled)[0]["reason"] == forms.RARE_UNCOUNTABLE.format(word="mleko")
