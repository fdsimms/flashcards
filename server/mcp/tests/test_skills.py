"""Skill cards: the settings Franki and the MCP share, adding the cards by tool and by the hourly job, and pausing, against a real Anki server."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from anki.collection import Collection  # noqa: F401 - first, for the anki package's imports
from conftest import call, call_error
from franki_mcp import frames, omnilanguage, skills, tools

pytestmark = pytest.mark.anyio

# The frames cards the app's skillDrafts writes, for the app's frames and for a learner's own (tests/tools/skillCatalog.test.ts writes them).
VECTORS = json.loads((Path(__file__).parents[3] / "tests" / "fixtures" / "skill-frame-vectors.json").read_text(encoding="utf-8"))
NO_FRAMES = frames.parse(None)[0]
THAI = skills.CATALOG["languages"]["th"]
# Thai's groups with the app's own frames, a theme each, as a deck with no frames of the learner's has them.
THAI_GROUPS = skills._groups("th", NO_FRAMES)
ALL = sum(len(g["notes"]) for g in THAI_GROUPS)
LATER = sum(1 for g in THAI_GROUPS for n in g["notes"] if n["suspended"])
WORDS = len({w["fields"]["Entry"] for g in THAI_GROUPS for w in g["words"]})  # a hundred serves numbers and money
# Anki's `tag:skill` also matches `skill::words`, so a count of the skill cards leaves the words out.
CARDS = "tag:skill -tag:skill::words"
# A skill card that's live once added (Thai's drills all wait for words first), found by its front: setting it aside is what keeps it suspended.
LIVE_FRONT = next(n["front"] for g in THAI_GROUPS for n in g["notes"] if not n["suspended"])


def test_a_deck_name_means_the_language_the_app_reads_from_it():
    # The examples and the app's answers come from the catalog (`deckExamples`), so the two readings can't drift.
    examples = skills.CATALOG["deckExamples"]
    assert examples
    assert [(n, skills.language_of_deck(n)) for n, _ in examples] == [(n, lang) for n, lang in examples]


def test_every_skill_word_is_written_in_the_house_style():
    # The words the hourly job adds are checked by nobody else: add_missing writes them straight into the collection, so a word the catalog
    # gives without its example sentence, or with a Meaning the house style refuses, would be a note lint_notes flags the moment it's added.
    bad = []
    for code, language in skills.CATALOG["languages"].items():
        for group in language["groups"]:
            for word in group["words"]:
                found = omnilanguage.problems(word["fields"], word["tags"])
                bad += [f"{code} {word['fields']['Entry']}: {p.rule}" for p in found if p.level != "review"]
    assert not bad, bad


def test_words_are_compared_as_the_app_compares_them():
    # src/tools/skillWords.ts's `norm`: ё as е and Greek's tone marks off; other accents are letters of their own.
    assert skills._norm_word("Четвёртый") == skills._norm_word("четвертый")
    assert skills._norm_word("μία") == skills._norm_word("μια") == "μια"
    assert skills._norm_word("ΜΊΑ") == "μια"
    assert skills._norm_word("luty") != skills._norm_word("łuty")
    assert skills._norm_word("señor") == "señor"


def test_settings_are_read_as_the_app_reads_them():
    s = skills._settings_of({"auto": True, "off": ["money", "nope", 3]})
    assert s == skills.Settings(on=True, auto=True, off=("money",))
    assert skills._settings_of("junk") == skills.Settings() == skills._settings_of(None)


def test_every_frames_theme_can_be_switched_off_in_a_language_the_app_has_no_frames_for_in_one():
    # A language can have none of the app's own in a theme, but the learner can write some in any, and Franki shows each theme's switch.
    own = {lang: {g["id"] for g in skills._groups(lang, NO_FRAMES)} for lang in skills.FRAME_LANGUAGES}
    assert any(set(skills.FRAME_GROUPS) - ids for ids in own.values())
    assert all(set(skills.FRAME_GROUPS) <= skills.skill_ids(lang, NO_FRAMES) for lang in own)
    assert skills._settings_of({"off": ["frames-go"]}).off == ("frames-go",)


def test_builds_the_frames_cards_the_app_writes_for_its_frames_and_the_learners():
    # The same vectors the app's skillCatalog.test.ts writes from `skillDrafts`, so Add now and the hourly job write one card per frame.
    assert [c["name"] for c in VECTORS["cases"]] == ["none", "learner"]
    for case in VECTORS["cases"]:
        learner, _ = frames.parse(case["frames"])
        for language in skills.CATALOG["languages"]:
            built = [*skills.grammar_groups(language, learner), *skills.frame_groups(language, learner)]
            assert built == case["groups"].get(language, []), (case["name"], language)


def test_english_has_skill_cards_only_from_the_learners_own_frames():
    learner, _ = frames.parse(VECTORS["cases"][1]["frames"])
    assert skills.skill_ids("en", NO_FRAMES) == set()
    assert skills.skill_ids("en", learner) == {"frames-order"}
    # Every frames card waits for its words, the learner's in a language the app has frames in too: a resume leaves them suspended.
    assert "skill::drill::frames-th-u-can-i-have-any" in skills._frame_steps(learner)
    assert "skill::drill::frames-ru-go-to" in skills._frame_steps(learner)
    # A point only the learner's frame names has a card that waits too, and Grammar is a skill of a deck to switch off.
    assert "skill::drill::grammar-pl.modals" in skills._frame_steps(learner)
    assert "skill::drill::grammar-pl.modals" not in skills._frame_steps(NO_FRAMES)
    assert "grammar" in skills.skill_ids("ja", NO_FRAMES)


async def count(cm, query: str) -> int:
    return await cm.read(lambda col: len(col.find_cards(query)))


@pytest.fixture
def thai(desktop):
    desktop.run("add-deck", "Thai", "+", "add-notetype", "Omnilanguage", "Entry,Meaning,Language,PartOfSpeech,GenerateReverse", "+", "sync")


async def test_lists_the_decks_with_skills_and_what_each_lacks(client, thai):
    out = await call(client, "skill_cards")
    # The fixture has a Thai deck of its own under "Languages"; its parent names no language, so it's a top deck too.
    assert [d["deck"] for d in out["decks"]] == ["Thai", "👅 Languages::🐘 ภาษาไทย"]
    d = out["decks"][0]
    assert (d["on"], d["auto"], d["missing"]) == (True, False, ALL)
    assert {s["id"] for s in d["skills"]} == {g["id"] for g in THAI_GROUPS}
    assert "no language" in await call_error(client, "skill_cards", deck="Default")


async def test_adding_previews_then_writes_with_later_steps_suspended(client, cm, thai):
    preview = await call(client, "add_skill_cards", deck="Thai")
    assert preview["written"] == 0 and await count(cm, "tag:skill") == 0
    done = await call(client, "add_skill_cards", deck="Thai", dry_run=False)
    assert done == {"deck": "Thai::Skills", "added": ALL, "words": WORDS, "words_skipped": 0, "skipped": 0, "upgraded": 0}
    assert await count(cm, f'"deck:Thai::Skills" {CARDS}') == ALL
    assert await count(cm, CARDS + " is:suspended") == LATER
    again = await call(client, "add_skill_cards", deck="Thai", dry_run=False)
    assert again["added"] == 0 and again["words"] == 0
    state = (await call(client, "skill_cards", deck="Thai"))["decks"][0]
    assert (state["missing"], state["words_missing"]) == (0, 0)


async def test_pausing_suspends_every_card_and_resuming_leaves_a_later_step_waiting(client, cm, thai, desktop):
    await call(client, "add_skill_cards", deck="Thai", dry_run=False)
    paused = await call(client, "set_skill_cards", deck="Thai", on=False)
    assert paused["on"] is False and paused["cards_changed"] == ALL - LATER
    assert await count(cm, CARDS + " is:suspended") == ALL
    # The words are the deck's own, not skill cards: pausing leaves them to be studied.
    assert await count(cm, "tag:skill::words is:suspended") == 0
    assert "paused" in await call_error(client, "add_skill_cards", deck="Thai")
    resumed = await call(client, "set_skill_cards", deck="Thai", on=True)
    assert resumed["cards_changed"] == ALL - LATER
    assert await count(cm, CARDS + " is:suspended") == LATER
    # The setting reaches Anki on the other device, under the key Franki reads.
    desktop.run("sync")
    col = Collection(str(desktop.path))
    try:
        assert col.get_config(skills.SKILL_CARDS_KEY, None) == {}  # the defaults leave no entry
    finally:
        col.close()


async def test_resuming_leaves_a_step_set_aside_suspended(client, cm, thai):
    # Franki tags a step the learner stopped, or one a later step covers, and keeps its card suspended: a resume mustn't bring it back.
    await call(client, "add_skill_cards", deck="Thai", dry_run=False)
    def stop(col):
        for nid in col.find_notes(f'"Front:{skills.search_text(LIVE_FRONT)}"'):
            note = col.get_note(nid)
            note.tags.append(skills.CATALOG["setAsideTags"][0])
            col.update_note(note)
            col.sched.suspend_cards(note.card_ids())

    await cm.write(stop)
    await call(client, "set_skill_cards", deck="Thai", on=False)
    resumed = await call(client, "set_skill_cards", deck="Thai", on=True)
    assert resumed["cards_changed"] == ALL - LATER - 1
    assert await count(cm, f"tag:{skills.CATALOG['setAsideTags'][0]} is:suspended") == 1


async def test_settings_are_saved_in_the_collection_for_franki(client, desktop, thai):
    await call(client, "set_skill_cards", deck="Thai", auto=True, skills_off=["money"])
    desktop.run("sync")
    col = Collection(str(desktop.path))
    try:
        saved = col.get_config(skills.SKILL_CARDS_KEY, None)
        assert saved == {str(col.decks.id_for_name("Thai")): {"on": True, "auto": True, "off": ["money"]}}
    finally:
        col.close()
    assert "no skill 'nope'" in await call_error(client, "set_skill_cards", deck="Thai", skills_off=["nope"])
    # A frames theme the app has no frames in for a language is still one the learner's own frames can fill.
    desktop.run("add-deck", "Russian", "+", "sync")
    out = await call(client, "set_skill_cards", deck="Russian", skills_off=["frames-people"])
    assert out["deck"] == "Russian"


def test_a_card_counts_as_added_with_or_without_its_audio_tag_and_whatever_it_looks_like():
    old = '<div style="font-size:64px">ก</div><div>Which class?</div>'
    new = '<div style="font-size:64px">ก</div><div>[anki:tts lang=th_TH]กอ ไก่[/anki:tts]</div><div>Which class?</div>'
    assert skills.front_key(new) == "ก"
    assert skills.front_key(old) == "ก"


async def test_a_drill_card_added_under_an_older_title_is_not_added_again(client, cm, thai):
    await call(client, "set_skill_cards", deck="Thai", auto=True)
    assert await skills.auto_add(cm) > 0

    def rename(col):
        nid = col.find_notes('tag:skill::drill::* "deck:Thai"')[0]
        note = col.get_note(nid)
        note["Front"] = "<div><b>Thai · Grammar: An older title</b></div><div>Say each one.</div>"
        col.update_note(note)

    await cm.write(rename)
    assert await skills.auto_add(cm) == 0


def test_a_drill_card_is_known_by_its_step_and_its_language():
    tags = ["skill", "skill::drill::grammar-el.tha", "Skill::Lang::el"]
    assert skills.drill_key(tags) == "skill::drill::grammar-el.tha skill::lang::el"
    assert skills.drill_key(["skill", "skill::drill::grammar-el.tha", "skill::lang::th"]) != skills.drill_key(tags)
    assert skills.drill_key(["skill", "skill::consonants", "skill::lang::th"]) is None


async def test_a_card_from_before_the_restyle_is_rewritten_once(client, cm, thai):
    old_front = '<div style="font-size:64px">ก</div><div>[anki:tts lang=th_TH]กอ ไก่[/anki:tts]</div><div>Which class?</div>'

    def seed(col):
        note = col.new_note(col.models.by_name(skills.NOTE_TYPE))
        note["Front"], note["Back"] = old_front, "<div><b>old</b></div>"
        note.tags = ["skill", "skill::consonants", "skill::lang::th"]
        col.add_note(note, col.decks.id_for_name("Thai") or col.decks.id("Thai"))

    await cm.write(seed)
    await call(client, "set_skill_cards", deck="Thai", auto=True)
    assert await skills.auto_add(cm) > 0

    def check(col):
        notes = [col.get_note(n) for n in col.find_notes("tag:skill::consonants")]
        ko = [n for n in notes if skills.front_key(n["Front"]) == "ก"]
        assert len(ko) == 1  # rewritten in place, not added a second time
        assert "Which class?" in ko[0]["Front"] and "border-radius" in ko[0]["Front"] and "border-radius" in ko[0]["Back"]

    await cm.read(check)
    assert await skills.auto_add(cm) == 0


async def test_the_hourly_job_adds_only_for_decks_that_are_on_and_automatic(client, cm, thai):
    assert await skills.auto_add(cm) == 0  # automatic is off by default
    await call(client, "set_skill_cards", deck="Thai", auto=True, skills_off=["money"])
    money = len(next(g for g in THAI_GROUPS if g["id"] == "money")["notes"])
    # The words of the skills that are on: money's currency waits for money.
    others = {w["fields"]["Entry"] for g in THAI_GROUPS if g["id"] != "money" for w in g["words"]}
    assert await skills.auto_add(cm) == ALL - money + len(others)
    assert await skills.auto_add(cm) == 0
    # Switching the skill on is all it takes for its cards to come.
    await call(client, "set_skill_cards", deck="Thai", skills_off=[])
    assert await skills.auto_add(cm) == money + (WORDS - len(others))
    # A paused deck gets nothing, and nothing is added to a deleted card's place after pausing.
    await call(client, "set_skill_cards", deck="Thai", on=False)
    await cm.write(lambda col: col.remove_notes(col.find_notes("tag:skill::consonants")))
    assert await skills.auto_add(cm) == 0
    await call(client, "set_skill_cards", deck="Thai", on=True)
    assert await skills.auto_add(cm) > 0


async def test_a_language_being_maintained_gets_no_skill_cards_by_itself(client, cm, thai):
    await call(client, "set_skill_cards", deck="Thai", auto=True)
    # As Franki's Languages page writes it (src/anki/maintaining.ts). Anything that isn't a day is left out, as the app does.
    await cm.write(lambda col: col.set_config(tools.MAINTAINING_KEY, {"th": "2026-12-22", "pl": "2026-12-01", "ja": 1}))
    assert await skills.auto_add(cm) == 0
    assert (await call(client, "get_progress_gates"))["maintaining"] == {"th": "2026-12-22", "pl": "2026-12-01"}
    state = (await call(client, "skill_cards", deck="Thai"))["decks"][0]
    assert (state["maintaining"], state["auto"], state["missing"]) == (True, True, ALL)
    # Back to Learning, and the switch that was on all along does what it did.
    await cm.write(lambda col: col.set_config(tools.MAINTAINING_KEY, {"pl": "2026-12-01"}))
    assert (await call(client, "skill_cards", deck="Thai"))["decks"][0]["maintaining"] is False
    assert await skills.auto_add(cm) == ALL + WORDS


async def test_the_words_a_skill_needs_are_added_as_notes_in_the_skills_subdeck(client, cm, thai):
    await call(client, "add_skill_cards", deck="Thai", dry_run=False)
    month = await cm.read(lambda col: col.get_note(col.find_notes('"note:Omnilanguage" Entry:มกราคม')[0]))
    assert (month["Meaning"], month["Language"], month["PartOfSpeech"], month["GenerateReverse"]) == ("January", "thai", "noun", "y")
    assert month.tags == ["skill::words"]
    assert await count(cm, '"deck:Thai::Skills" tag:skill::words') == WORDS
    # The first dates step waits for the words to be studied, as the later ones wait for the step before.
    waiting = await cm.read(lambda col: [col.get_note(n).tags for n in col.find_notes(CARDS + " is:suspended")])
    assert any("skill::drill::dates-day" in tags for tags in waiting)


async def test_a_word_the_deck_already_has_is_not_added_again(client, cm, desktop):
    fields = json.dumps({"Entry": "มกราคม", "Meaning": "January", "Language": "thai"})
    desktop.run(
        "add-notetype", "Omnilanguage", "Entry,Meaning,Language,PartOfSpeech,GenerateReverse", "+",
        "add-fields-note", "Omnilanguage", "Thai::Tier 1", fields, "+", "sync",
    )
    # In another subdeck of the language's deck, studied or not, it counts as the deck having it.
    assert (await call(client, "skill_cards", deck="Thai"))["decks"][0]["words_missing"] == WORDS - 1
    done = await call(client, "add_skill_cards", deck="Thai", dry_run=False)
    assert done["words"] == WORDS - 1
    assert await count(cm, "Entry:มกราคม") == 1


async def test_without_the_note_type_for_words_the_cards_are_added_and_the_words_reported(client, cm, desktop):
    desktop.run("add-deck", "Thai", "+", "sync")  # no Omnilanguage note type here
    done = await call(client, "add_skill_cards", deck="Thai", dry_run=False)
    assert (done["added"], done["words"], done["words_skipped"]) == (ALL, 0, WORDS)
    assert await count(cm, "note:Omnilanguage") == 0
    # The hourly job has nothing it could write, so it doesn't wake the collection every hour.
    await call(client, "set_skill_cards", deck="Thai", auto=True)
    assert await skills.auto_add(cm) == 0
    assert await cm.read(skills._work) == []


async def test_a_word_another_language_spells_the_same_is_still_added(client, cm, desktop):
    # "mars" in French and Norwegian: Anki allows the duplicate, and the Norwegian deck still lacks its word.
    fields = json.dumps({"Entry": "มกราคม", "Meaning": "January", "Language": "other"})
    desktop.run(
        "add-notetype", "Omnilanguage", "Entry,Meaning,Language,PartOfSpeech,GenerateReverse", "+",
        "add-fields-note", "Omnilanguage", "Elsewhere", fields, "+", "add-deck", "Thai", "+", "sync",
    )
    assert (await call(client, "skill_cards", deck="Thai"))["decks"][0]["words_missing"] == WORDS
    assert (await call(client, "add_skill_cards", deck="Thai", dry_run=False))["words"] == WORDS
    assert await count(cm, "Entry:มกราคม") == 2


LEARNER = VECTORS["cases"][1]


async def test_the_hourly_job_adds_the_learners_own_frames_as_add_now_does(client, cm, desktop):
    desktop.run("add-deck", "Russian", "+", "add-notetype", "Omnilanguage", "Entry,Meaning,Language,PartOfSpeech,GenerateReverse", "+", "sync")
    await cm.write(lambda col: col.set_config(frames.USER_FRAMES_KEY, LEARNER["frames"]))
    want = [n for g in LEARNER["groups"]["ru"] for n in g["notes"]]
    state = (await call(client, "skill_cards", deck="Russian"))["decks"][0]
    # The learner's frames give Russian its themes, and Grammar for the point one of them names.
    frame_skills = [s for s in state["skills"] if s["id"].startswith("frames-") or s["id"] == "grammar"]
    assert [(s["id"], s["missing"]) for s in frame_skills] == [(g["id"], len(g["notes"])) for g in LEARNER["groups"]["ru"]]
    # Only the frames on, so the count is theirs: Russian's other skills stay off.
    others = [g["id"] for g in skills.CATALOG["languages"]["ru"]["groups"]]
    await call(client, "set_skill_cards", deck="Russian", auto=True, skills_off=others)
    assert await skills.auto_add(cm) == len(want)
    assert await skills.auto_add(cm) == 0

    def written(col):
        notes = [col.get_note(n) for n in col.find_notes(f'"deck:Russian::Skills" {CARDS}')]
        return sorted(({"front": n["Front"], "back": n["Back"], "tags": sorted(n.tags)} for n in notes), key=lambda n: n["front"])

    expected = sorted(({"front": n["front"], "back": n["back"], "tags": sorted(n["tags"])} for n in want), key=lambda n: n["front"])
    assert await cm.read(written) == expected
    # Each waits, suspended, for five known words of its slot's kind, and a resume leaves it waiting.
    assert await count(cm, f'"deck:Russian::Skills" {CARDS} is:suspended') == len(want)
    await call(client, "set_skill_cards", deck="Russian", on=False)
    assert (await call(client, "set_skill_cards", deck="Russian", on=True))["cards_changed"] == 0
    assert await count(cm, f'"deck:Russian::Skills" {CARDS} is:suspended') == len(want)


async def test_a_learners_frame_counts_as_missing_beside_the_apps_own(client, cm, thai):
    await call(client, "add_skill_cards", deck="Thai", dry_run=False)
    await cm.write(lambda col: col.set_config(frames.USER_FRAMES_KEY, LEARNER["frames"]))
    have = {skills.drill_key(n["tags"]) for g in VECTORS["cases"][0]["groups"]["th"] for n in g["notes"]}
    new = [(g["id"], n) for g in LEARNER["groups"]["th"] for n in g["notes"] if skills.drill_key(n["tags"]) not in have]
    assert new  # one of the app's said another way is the same card, asked the learner's way
    assert (await call(client, "skill_cards", deck="Thai"))["decks"][0]["missing"] == len(new)
    # A theme switched off stops its cards, the learner's included.
    await call(client, "set_skill_cards", deck="Thai", skills_off=sorted({gid for gid, _ in new}))
    assert (await call(client, "skill_cards", deck="Thai"))["decks"][0]["missing"] == 0
    await call(client, "set_skill_cards", deck="Thai", skills_off=[])
    done = await call(client, "add_skill_cards", deck="Thai", dry_run=False)
    assert (done["added"], done["skipped"]) == (len(new), 0)


async def test_an_english_deck_has_skill_cards_once_the_learner_writes_a_frame_for_it(client, cm, desktop):
    desktop.run("add-deck", "English", "+", "sync")
    assert "no skill cards to offer yet" in await call_error(client, "skill_cards", deck="English")
    assert "English" not in [d["deck"] for d in (await call(client, "skill_cards"))["decks"]]
    await cm.write(lambda col: col.set_config(frames.USER_FRAMES_KEY, LEARNER["frames"]))
    state = (await call(client, "skill_cards", deck="English"))["decks"][0]
    assert [(s["id"], s["missing"]) for s in state["skills"]] == [("frames-order", 1)]


async def test_takes_cards_are_added_suspended_and_unchecked_and_a_resume_leaves_them_waiting(client, cm, thai):
    def word(col):
        col.decks.id("German")
        note = col.new_note(col.models.by_name("Basic"))
        note["Front"] = "einfallen"
        col.add_note(note, col.decks.id_for_name("German"))
        nt = col.models.new("Word")
        for name in ("Entry", "Meaning", "KeyForms"):
            col.models.add_field(nt, col.models.new_field(name))
        template = col.models.new_template("Card 1")
        template["qfmt"], template["afmt"] = "{{Entry}}", "{{Meaning}}"
        col.models.add_template(nt, template)
        col.models.add(nt)
        word = col.new_note(col.models.by_name("Word"))
        word["Entry"], word["Meaning"], word["KeyForms"] = "gefallen", "to please", "past: gefiel<br>takes: dative object (es gefällt mir)"
        col.add_note(word, col.decks.id_for_name("German"))
        card = word.cards()[0]
        card.type, card.queue, card.ivl, card.due = 2, 2, 30, 1
        col.update_card(card)
        return word.id

    nid = await cm.write(word)
    found = await call(client, "takes_words", deck="German")
    assert [(w["note_id"], w["entry"], w["takes"]) for w in found["words"]] == [(nid, "gefallen", "dative object (es gefällt mir)")]
    sentences = [{"english": f"I like it {i}.", "sentence": f"Es gefällt <b>mir</b> {i}."} for i in range(3)]
    plain = [{**s, "sentence": "Es gefällt mir."} for s in sentences]
    assert "<b></b>" in await call_error(client, "add_takes_cards", deck="German", cards=[{"note_id": nid, "sentences": plain}])
    cards = [{"note_id": nid, "sentences": sentences}]
    assert (await call(client, "add_takes_cards", deck="German", cards=cards))["written"] == 0
    assert (await call(client, "add_takes_cards", deck="German", cards=cards, dry_run=False))["added"] == 1
    assert await count(cm, f'"deck:German::Skills" tag:skill::takes::{nid} tag:skill::unchecked is:suspended') == 1
    assert (await call(client, "takes_words", deck="German"))["words"] == []

    def checked(col):
        for found_nid in col.find_notes("tag:skill::unchecked"):
            note = col.get_note(found_nid)
            note.remove_tag("skill::unchecked")
            col.update_note(note)

    await cm.write(checked)
    await call(client, "set_skill_cards", deck="German", on=False)
    await call(client, "set_skill_cards", deck="German", on=True)
    assert await count(cm, f"tag:skill::takes::{nid} is:suspended") == 1
