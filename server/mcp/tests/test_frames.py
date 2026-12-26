"""Sentence frames: the app's catalog, the rules a frame is held to, and listing, suggesting, adding and removing the learner's own, against a real Anki server."""

from __future__ import annotations

import json

import pytest

from anki.collection import Collection  # noqa: F401 - first, for the anki package's imports
from conftest import call, call_error
from franki_mcp import crams, frames

pytestmark = pytest.mark.anyio

SEE = {
    "english": "I want to see ___.", "theme": "people", "slot": ["person"], "kind": "statement",
    "patterns": {"th": {"text": "อยากเจอ___", "roman": "yàak jəəi ___"}},
}


def test_a_patterns_lesson_is_plain_sentences_within_the_limit_and_kept_trimmed():
    # The app holds a lesson to the same rules (src/tools/userFrames.ts), and shows it when the frame's card first comes up.
    base = {"text": "Je compte _"}
    assert frames.pattern_problems("fr", {**base, "lesson": "Short **text**."}) == []
    for bad in ("  ", "x" * (frames.MAX_LESSON + 1), "one \u2014 two", 5):
        assert frames.pattern_problems("fr", {**base, "lesson": bad}), bad
    assert frames._clean_pattern({**base, "lesson": "  hi  "}) == {"text": "Je compte _", "lesson": "hi"}
    assert "lesson" not in frames._clean_pattern({**base, "lesson": "   "})
    assert any("lesson" in p for p in frames.CATALOG["patterns"]["fr"].values())


def test_the_catalog_is_the_apps_frames():
    # The app writes it (src/tools/framesCatalog.ts); a test there fails when the file is stale.
    ids = [f["id"] for f in frames.CATALOG["frames"]]
    assert "go-to" in ids and len(ids) == len(set(ids)) and len(ids) >= 27
    assert set(frames.CATALOG["patterns"]) >= {"th", "ja"}
    assert frames.GAP == "_" and frames.SLOT_MARK == "___"
    assert set(frames.THEMES) == {"order", "go", "help", "people", "describe", "time", "grammar"}
    assert "person" in frames.CATEGORIES and "none" not in frames.CATEGORIES


def test_a_pattern_of_the_apps_asks_only_for_a_form_a_note_has():
    """A grammar point's sentences in Spanish and Polish take a form of the verb from its Forms field (`form`, "preterite · yo"): each
    is a line the forms tables write, or no word would ever fit the pattern and its card would wait for good."""
    from franki_mcp import forms

    names = {"es": "spanish", "pl": "polish", "ru": "russian", "de": "german", "el": "greek", "fr": "french", "nb": "norwegian"}
    # The forms a pattern may ask for in each language are the lines its verb tables write, whole.
    for language, labels in frames.FORM_LABELS.items():
        if language != "ja":
            assert list(labels) == [f"{t.group} · {r.label}" for t in forms.TABLES[names[language]].tables for r in t.rows], language
    assert {lang for lang, code in names.items() if forms.TABLES[code].tables} | {"ja"} == set(frames.FORM_LABELS)
    # A noun's case forms likewise: the lines its noun tables write, in the languages whose nouns the case cards ask.
    for language, labels in frames.CASE_FORM_LABELS.items():
        assert list(labels) == [f"{t.group} · {r.label}" for t in forms.TABLES[names[language]].noun_tables for r in t.rows], language
    assert set(frames.CASE_FORM_LABELS) == {"pl", "ru", "el"}
    # The rest of a noun's forms are lines of its Forms field too, but for the Spanish and French plural, which the app makes.
    for language, labels in frames.NOUN_FORM_LABELS.items():
        if labels != ("plural",):
            assert set(labels) <= {f"{t.group} · {r.label}" for t in forms.TABLES[names[language]].noun_tables for r in t.rows}, language
    assert {lang for lang, labels in frames.NOUN_FORM_LABELS.items() if labels == ("plural",)} == {"es", "fr"}
    # And a describing word's, a line its adjective tables write. Japanese's forms come from Read & Listen's server or the app.
    for language, labels in frames.ADJECTIVE_FORM_LABELS.items():
        if language == "ja":
            continue
        assert set(labels) <= {f"{t.group} · {r.label}" for t in forms.TABLES[names[language]].adjective_tables for r in t.rows}, language
    checked = 0
    for language, patterns in frames.CATALOG["patterns"].items():
        for fid, p in patterns.items():
            if "form" not in p:
                continue
            if language == "ja":
                # Its labels are the catalog's own lists, checked where a frame is added.
                assert p["form"] in frames.FORM_LABELS["ja"] + frames.ADJECTIVE_FORM_LABELS["ja"], fid
                continue
            tables = forms.TABLES[names[language]]
            lines = {f"{t.group} · {r.label}" for t in (*tables.tables, *tables.noun_tables) for r in t.rows} | set(frames.NOUN_FORM_LABELS.get(language, ())) | set(frames.ADJECTIVE_FORM_LABELS.get(language, ()))
            assert p["form"] in lines, f"{language} {fid}: {p['form']}"
            checked += 1
    assert checked


def test_a_language_is_found_from_its_code_or_name():
    assert frames.language_code("th") == frames.language_code(" Thai ") == "th"
    assert frames.language_code("japanese") == "ja"
    assert frames.language_code("klingon") == ""


def test_a_pattern_needs_one_gap_and_in_other_than_latin_letters_a_matching_roman():
    assert frames.pattern_problems("th", {"text": "อยากเจอ_", "roman": "yàak jəəi _"}) == []
    assert "once" in " ".join(frames.pattern_problems("th", {"text": "อยากเจอ", "roman": "x _"}))
    assert frames.pattern_problems("th", {"text": "อยากเจอ_"}) == ["The romanization is missing."]
    assert frames.pattern_problems("ja", {"text": "_に会いたい"}) == ["The reading in kana is missing."]
    assert "same place" in " ".join(frames.pattern_problems("th", {"text": "อยากเจอ_", "roman": "no gap"}))
    assert frames.pattern_problems("xx", {"text": "_"})[0].endswith("is not a language Franki has.")
    assert frames.pattern_problems("es", {"text": "Quiero ver _"}) == []
    assert "em dash" in " ".join(frames.pattern_problems("es", {"text": "Quiero — _"}))


def test_a_frame_is_held_to_the_apps_rules():
    ok = {"id": "u-want-to-see", "theme": "people", "english": "I want to see {}.", "slot": ["person"], "kind": "statement", "patterns": {"th": {"text": "อยากเจอ_", "roman": "yàak jəəi _"}}}
    assert frames.frame_problems(ok, set()) == []
    bad = frames.frame_problems({"id": "no", "theme": "x", "english": "no gap", "slot": [], "kind": "maybe", "patterns": {}}, set())
    joined = " ".join(bad)
    for part in ("id is", "theme is one of", "English needs", "one to four kinds", "question or a statement", "at least one language"):
        assert part in joined
    assert "already used" in frames.frame_problems(ok, {"u-want-to-see"})[0]
    assert "from the list" in frames.frame_problems({**ok, "slot": ["planet"]}, set())[0]


def test_an_id_is_made_from_the_english_as_the_app_makes_it():
    # The same inputs and answers as tests/tools/userFrames.test.ts.
    assert frames.make_id("I want to see {}.", set()) == "u-i-want-to-see"
    assert frames.make_id("Où est ___?", set()) == "u-ou-est"
    assert frames.make_id("I want to see {}.", {"u-i-want-to-see", "u-i-want-to-see-2"}) == "u-i-want-to-see-3"
    assert frames.make_id("{}", set()) == "u-frame"
    assert len(frames.make_id("x" * 80 + " {}", set())) <= 40


def test_what_fails_the_rules_is_left_out_with_a_line_saying_why():
    ok = {"id": "u-x", "theme": "go", "english": "To {}.", "slot": ["place"], "kind": "question", "patterns": {"th": {"text": "ไป_", "roman": "bpai _", "evil": 1}}, "extra": 1}
    clean, problems = frames.parse({"frames": [ok, {**ok, "id": "bad id"}, {**ok, "id": "go-to"}], "patterns": {"go-to": {"th": {"text": "ไป_", "roman": "bpai _"}, "xx": {"text": "_"}}, "nope": {}}})
    assert [f["id"] for f in clean["frames"]] == ["u-x"]
    assert "extra" not in clean["frames"][0] and "evil" not in clean["frames"][0]["patterns"]["th"]
    assert clean["patterns"] == {"go-to": {"th": {"text": "ไป_", "roman": "bpai _"}}}
    assert len(problems) == 4
    assert frames.parse(None) == ({"frames": [], "patterns": {}}, []) == frames.parse("x")


async def test_lists_the_apps_frames_and_what_a_language_lacks(client):
    out = await call(client, "list_frames")
    assert out["themes"]["people"] == "People and feelings" and "person" in out["kinds_of_word"]
    assert any(f["id"] == "go-to" and not f["user"] and "th" in f["patterns"] for f in out["frames"])
    th = await call(client, "list_frames", language="thai")
    assert th["language"] == "th"
    go = next(f for f in th["frames"] if f["id"] == "go-to")
    assert go["pattern"]["text"] == "อยากไป_"
    # A frame Japanese lacks says so with no pattern.
    assert next(f for f in (await call(client, "list_frames", language="ja"))["frames"] if f["id"] == "help")["pattern"] is None
    assert "not a language" in await call_error(client, "list_frames", language="klingon")


async def test_adds_a_frame_from_what_a_person_writes_and_lists_it(client):
    out = await call(client, "add_frames", frames=[SEE])
    assert out["saved"] == ["u-i-want-to-see"] and out["replaced"] == [] and out["frames_total"] == 1
    assert "Add now" in out["next"]
    th = await call(client, "list_frames", language="th")
    mine = next(f for f in th["frames"] if f["user"])
    assert mine["id"] == "u-i-want-to-see" and mine["english"] == "I want to see {}."
    assert mine["pattern"] == {"text": "อยากเจอ_", "roman": "yàak jəəi _"}
    # The same id replaces it, and a second frame gets its own id.
    again = await call(client, "add_frames", frames=[{**SEE, "id": "u-i-want-to-see", "kind": "question"}, {**SEE, "english": "I miss ___."}])
    assert again["replaced"] == ["u-i-want-to-see"] and again["saved"] == ["u-i-want-to-see", "u-i-miss"] and again["frames_total"] == 2


async def test_saves_nothing_when_any_frame_is_wrong_and_says_what_to_fix(client):
    err = await call_error(client, "add_frames", frames=[SEE, {**SEE, "english": "no gap here", "slot": ["planet"]}])
    assert "Nothing was saved" in err and "Frame 2" in err and "English needs" in err and "from the list" in err
    assert not any(f["user"] for f in (await call(client, "list_frames"))["frames"])
    assert "Give frames, patterns, or both" in await call_error(client, "add_frames")


async def test_replaces_or_adds_a_pattern_for_one_of_the_apps_frames_and_removes_it_again(client):
    out = await call(client, "add_frames", patterns={"looking-for": {"th": {"text": "ตามหา___", "roman": "dtaam hǎa ___"}, "es": {"text": "Estoy buscando ___"}}})
    assert out["patterns_saved"] == ["looking-for"] and out["saved"] == []
    th = await call(client, "list_frames", language="th")
    assert next(f for f in th["frames"] if f["id"] == "looking-for")["pattern"] == {"text": "ตามหา_", "roman": "dtaam hǎa _", "replaced": True}
    es = await call(client, "list_frames", language="es")
    assert next(f for f in es["frames"] if f["id"] == "looking-for")["pattern"] == {"text": "Estoy buscando _"}
    assert "not one of the app's frames" in await call_error(client, "add_frames", patterns={"nope": {"th": {"text": "_", "roman": "_"}}})
    # Removing one language's pattern leaves the other; removing the rest brings the app's own back.
    await call(client, "remove_frames", ids=["looking-for"], language="es")
    assert next(f for f in (await call(client, "list_frames", language="es"))["frames"] if f["id"] == "looking-for")["pattern"] is None
    await call(client, "remove_frames", ids=["looking-for"])
    # Back to the app's own pattern, which carries a lesson of its own.
    back = next(f for f in (await call(client, "list_frames", language="th"))["frames"] if f["id"] == "looking-for")["pattern"]
    assert (back["text"], back["roman"]) == ("หา_อยู่", "hǎa _ yùu") and back["lesson"]


async def test_removes_a_frame_by_id_or_just_one_language_of_it(client):
    two = {**SEE, "patterns": {**SEE["patterns"], "ja": {"text": "___に会いたい", "roman": "___にあいたい"}}}
    await call(client, "add_frames", frames=[two])
    await call(client, "remove_frames", ids=["u-i-want-to-see"], language="ja")
    assert next(f for f in (await call(client, "list_frames", language="ja"))["frames"] if f["id"] == "u-i-want-to-see")["pattern"] is None
    assert next(f for f in (await call(client, "list_frames", language="th"))["frames"] if f["id"] == "u-i-want-to-see")["pattern"] is not None
    out = await call(client, "remove_frames", ids=["u-i-want-to-see"])
    assert out["removed"] == ["u-i-want-to-see"] and out["frames_total"] == 0
    assert "Nothing was removed" in await call_error(client, "remove_frames", ids=["go-to"])
    assert "Nothing was removed" in await call_error(client, "remove_frames", ids=["u-gone"])


def _phrase_deck(desktop) -> None:
    note = lambda **f: json.dumps(f)  # noqa: E731
    fields = "Entry,Meaning,Context,ContextTranslation,Register,Language,PartOfSpeech,GenerateReverse"
    desktop.run(
        "add-notetype", "Omnilanguage", fields,
        "+", "add-fields-note", "Omnilanguage", "Thai", note(
            Entry="ไม่ใส่ผักชี", Meaning="without cilantro", Context="<b>ไม่ใส่ผักชี</b>ครับ", ContextTranslation="No cilantro, please.",
            Register="neutral", Language="thai", PartOfSpeech="phrase"),
        "+", "add-fields-note", "Omnilanguage", "Thai", note(
            Entry="แมว", Meaning="cat", Context="<b>แมว</b>ตัวนี้", ContextTranslation="This cat.", Register="neutral", Language="thai", PartOfSpeech="noun"),
        "+", "sync",
    )


async def test_offers_a_languages_phrase_notes_and_how_to_write_a_frame(client, desktop):
    _phrase_deck(desktop)
    out = await call(client, "suggest_frames", language="th")
    assert out["language"] == "th" and out["phrase_notes_total"] == 1
    assert out["phrase_notes"][0]["entry"] == "ไม่ใส่ผักชี" and out["phrase_notes"][0]["meaning"] == "without cilantro" and "ไม่ใส่ผักชี" in out["phrase_notes"][0]["example"]
    assert any(f["id"] == "go-to" and f["pattern"] == "อยากไป_" for f in out["frames"])
    assert "Show the learner the" in out["guide"] and "cat::" in out["guide"]
    assert "not a language" in await call_error(client, "suggest_frames", language="klingon")
    assert out["from_lessons"] == []


async def test_lists_the_sentences_the_learner_said_are_odd_with_the_note_to_mend(client, desktop):
    assert await call(client, "odd_sentences") == {"total": 0, "sentences": []}
    _phrase_deck(desktop)
    cat, phrase = [(await call(client, "find_notes", query=f"Entry:{w}"))["notes"][0]["note_id"] for w in ("แมว", "ไม่ใส่ผักชี")]
    # A tag's case doesn't matter, and a sentence the app no longer has is still listed, with no English.
    await call(client, "update_notes", updates=[{"note_id": cat, "add_tags": ["odd::go-to", "Odd::gone"]}])
    out = await call(client, "odd_sentences", language="thai")
    assert out["total"] == 2 and {s["note_id"] for s in out["sentences"]} == {cat} and phrase not in {s["note_id"] for s in out["sentences"]}
    go = next(s for s in out["sentences"] if s["odd_tag"] == "odd::go-to")
    assert go["entry"] == "แมว" and go["meaning"] == "cat" and go["language"] == "th" and "{}" in go["english"] and go["pattern"] == "อยากไป_"
    gone = next(s for s in out["sentences"] if s["odd_tag"] == "odd::gone")
    assert gone["english"] is None and gone["pattern"] is None
    assert (await call(client, "odd_sentences", language="pl"))["total"] == 0
    assert "not a language" in await call_error(client, "odd_sentences", language="klingon")


async def test_looks_first_at_what_came_up_in_the_latest_lessons(client, cm):
    def cram(id_, name, created, **rest):
        return {"id": id_, "name": name, "date": created[:10], "createdAt": created, **rest}

    await cm.write(lambda col: col.set_config(crams.CRAMS_KEY, {
        "a": cram("a", "Thai lesson", "2026-11-20T09:00", language="th", captured=["ยังไม่ไป"], lessonNotes="  ยังไม่ + verb: not yet  "),
        "b": cram("b", "Later Thai lesson", "2026-11-27T09:00", language="th", captured=["ไม่เป็นไร", 3]),
        "c": cram("c", "Thai, nothing jotted", "2026-11-28T09:00", language="th", lessonNotes="   "),
        "d": cram("d", "Polish lesson", "2026-11-29T09:00", language="pl", captured=["jeszcze nie"]),
    }))
    out = await call(client, "suggest_frames", language="th")
    assert out["from_lessons"] == [
        {"cram": "Later Thai lesson", "date": "2026-11-27", "jotted": ["ไม่เป็นไร"], "notes": ""},
        {"cram": "Thai lesson", "date": "2026-11-20", "jotted": ["ยังไม่ไป"], "notes": "ยังไม่ + verb: not yet"},
    ]


def test_a_frame_says_how_english_words_the_slot_and_which_form_of_a_japanese_verb():
    ok = {"text": "_ています", "roman": "_ています", "form": "te-form · plain"}
    assert frames.pattern_problems("ja", ok) == []
    assert any("form is one of" in m for m in frames.pattern_problems("ja", {**ok, "form": "dictionary"}))
    assert any("form is only for a language whose verb notes have forms" in m for m in frames.pattern_problems("th", {"text": "x_", "roman": "x _", "form": "te-form · plain"}))
    base = {"id": "u-test", "theme": "grammar", "english": "I'm {}.", "slot": ["action"], "kind": "statement", "patterns": {"th": {"text": "กำลัง_", "roman": "gam-lang _"}}}
    assert frames.frame_problems({**base, "inflect": "gerund"}, set()) == []
    assert any("inflect is one of" in m for m in frames.frame_problems({**base, "inflect": "dual"}, set()))
    parsed, _ = frames.parse({"frames": [{**base, "participle": True}]})
    assert parsed["frames"][0]["inflect"] == "participle"


def test_a_pattern_can_be_practice_for_a_grammar_point_of_its_own_language():
    ok = {"text": "Он уже _", "roman": "On uzhe _", "form": "past · он", "point": "ru.past"}
    assert frames.pattern_problems("ru", ok) == []
    assert frames.pattern_problems("ru", {**ok, "later": True}) == []
    assert frames._clean_pattern({**ok, "later": True, "extra": 1}) == {**ok, "later": True}
    assert "later" not in frames._clean_pattern({**ok, "later": False})
    assert any("grammar points: ru." in m for m in frames.pattern_problems("ru", {**ok, "point": "pl.past"}))
    assert any("grammar points" in m for m in frames.pattern_problems("ru", {**ok, "point": "ru.nope"}))
    assert frames.pattern_problems("ru", {"text": "Он _", "roman": "On _", "later": True}) == ["later is yes or no, and only with a point."]
    # A form is a line of that language's own verb notes, and a language with none takes no form.
    assert any(m.startswith("form is one of: present · я") for m in frames.pattern_problems("ru", {**ok, "form": "preterite · yo"}))
    assert frames.pattern_problems("de", {"text": "Ich _", "form": "past · ich"}) == []
    assert any(m.startswith("form is only for") for m in frames.pattern_problems("th", {"text": "x_", "roman": "x _", "form": "past · ich"}))
    assert frames.pattern_problems("es", {"text": "Ya _", "form": "preterite · yo", "point": "es.preterite"}) == []
