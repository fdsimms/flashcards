"""The Omnilanguage house style: what the rules call a problem, what the fixes change, and what a write is refused for."""

from __future__ import annotations

import re
from pathlib import Path

from franki_mcp import omnilanguage as o
from franki_speech.icons import drawing_of, icon_drawing

GERMAN_NOUN = {
    "Entry": "Einstellung", "Meaning": "setting; attitude", "Language": "german", "Register": "neutral",
    "PartOfSpeech": "noun", "Gender": "f", "Plural": "Einstellungen",
    "Context": "Die <b>Einstellungen</b> sind im Menü.", "ContextTranslation": "The settings are in the menu.",
}  # fmt: skip


def problems(fields, tags=()):
    """`o.problems` for a note that has been through the category check, so each test stays about its own rule (the category rules have tests of their own below)."""
    tags = list(tags)
    return o.problems(fields, tags if any(t.startswith("cat::") for t in tags) else [*tags, "cat::none"])


def rules(fields: dict[str, str], tags: list[str] | None = None) -> set[str]:
    return {p.rule for p in problems(fields, tags or [])}


def test_a_note_in_the_house_style_has_no_problems():
    assert problems(GERMAN_NOUN) == []


def test_every_rule_reported_is_described_and_every_fixable_rule_exists():
    assert o.FIXABLE <= set(o.RULES)
    messy = {**GERMAN_NOUN, "Entry": "<b>die Einstellung</b>", "Meaning": "1. a setting<br>2. attitude / stance",
             "Register": "informal", "PartOfSpeech": "", "GenerateReverse": "yes", "Genitive": "der Einstellung",
             "Context": "<i>Die Einstellungen sind im Menü</i>", "Notes": "already known — see above"}  # fmt: skip
    assert rules(messy, ["noun"]) <= set(o.RULES)


def test_the_fixes_run_one_after_another_until_none_is_left():
    messy = {**GERMAN_NOUN, "Entry": "<strong>die Einstellung</strong>", "Meaning": "<b>1. a setting<br>2. attitude / stance</b>",
             "Register": "Informal", "PartOfSpeech": "", "GenerateReverse": "yes", "Genitive": "der Einstellung"}  # fmt: skip
    fixed = o.fix(messy, ["noun", "travel"])
    assert fixed.fields["Entry"] == "Einstellung"
    assert fixed.fields["Meaning"] == "1. setting<br>2. attitude; stance"
    assert fixed.fields["Register"] == "casual"
    assert fixed.fields["PartOfSpeech"] == "noun" and fixed.tags == ["travel"]
    assert fixed.fields["GenerateReverse"] == "y" and fixed.fields["Genitive"] == ""
    # What is left needs a writer: the second sense has no example yet.
    assert [(p.rule, p.field, p.level) for p in problems(fixed.fields, fixed.tags)] == [("meaning-examples", "Context", "required")]


def test_distinct_senses_are_numbered_lines_and_one_sense_has_no_number():
    base = {**GERMAN_NOUN, "Entry": "Zug", "Gender": "m", "Plural": "Züge", "Genitive": "des Zuges"}
    meaning = lambda value, tags=(): o.fix({**base, "Meaning": value}, list(tags)).fields["Meaning"]  # noqa: E731
    assert meaning("1. train<br>2. move (in a game)") == "1. train<br>2. move (in a game)"
    # A lone number comes off, numbers along one line become lines, and a miscount is recounted.
    assert meaning("1. bait") == "bait"
    assert meaning("1. hook 2. catch, snag 3. checkmark") == "1. hook<br>2. catch; snag<br>3. checkmark"
    assert meaning("2) train<br>5) move") == "1. train<br>2. move"
    assert meaning("<div>1. train</div><div>2. a move / a turn</div>") == "1. train<br>2. move; turn"
    # Anki's editor writes the second line as "first<div>second</div>", with no tag closing the first.
    assert meaning("1. to kill<div>2. to commit suicide (reflexive)</div>") == "1. to kill<br>2. to commit suicide (reflexive)"
    assert o.plain("one<div>two</div><div><br></div>three") == "one\ntwo\nthree"
    # Lines with no numbers are taken as senses; glosses on one line stay one sense.
    assert meaning("train<br>move") == "1. train<br>2. move"
    assert meaning("fame; glory") == "fame; glory"
    # A number that isn't a sense's number is left alone.
    assert meaning("twenty-five (25)") == "twenty-five (25)" and meaning("3.5 liters") == "3.5 liters"
    assert o.senses("1. to receive<br>2. to preserve; to maintain") == ["to receive", "to preserve; to maintain"]
    assert o.write_senses(["train"]) == "train" and o.write_senses(["a < b", "c"]) == "1. a &lt; b<br>2. c"

    two = {**base, "Meaning": "1. train<br>2. move (in a game)"}
    assert rules(two) == {"meaning-examples"}
    examples = {"Context": "Der <b>Zug</b> kommt um acht.<br>Das war ein guter <b>Zug</b>.",
                "ContextTranslation": "The train comes at eight.<br>That was a good move.", "ContextLabels": "train<br>move"}  # fmt: skip
    assert problems({**two, **examples}) == []
    assert "meaning-examples" in rules({**two, **examples, "Meaning": "1. train<br>2. move<br>3. draft (of air)"})
    # Four senses is a dictionary entry, not a card; so is a sense with four glosses.
    assert "meaning-many" in rules({**base, "Meaning": "1. train<br>2. move<br>3. draft<br>4. platoon"})
    assert "meaning-many" in rules({**base, "Meaning": "train; move; draft; platoon"})
    assert "meaning-many" not in rules({**base, "Meaning": "1. train; railway train; rail service<br>2. move"})


def test_an_article_stays_when_it_disagrees_with_the_gender_on_purpose():
    agua = {"Entry": "el agua", "Meaning": "water", "Language": "spanish", "Register": "neutral", "PartOfSpeech": "noun", "Gender": "f"}
    assert "entry-article" not in rules(agua)
    # With no Gender to go by, "el" before a stressed a could be either: said, but not fixed.
    unknown = [p for p in problems({**agua, "Gender": ""}) if p.rule == "entry-article"]
    assert unknown and unknown[0].fix is None
    ficha = o.fix({**agua, "Entry": "la ficha", "Gender": ""})
    assert ficha.fields["Entry"] == "ficha" and ficha.fields["Gender"] == "f"
    # A phrase that happens to start with an article is left alone.
    assert "entry-article" not in rules({**agua, "Entry": "la verdad es que", "PartOfSpeech": "phrase", "Gender": ""})


def test_an_aspect_pair_moves_to_its_own_field_with_a_label_for_each_example():
    pair = {
        "Entry": "добавлять / добавить", "Meaning": "to add", "Language": "russian", "Register": "neutral", "PartOfSpeech": "verb",
        "Context": "Он <b>добавлял</b> соль.<br><br>Она <b>добавила</b> соль.", "ContextTranslation": "He was adding salt.<br><br>She added salt.",
        "KeyForms": "добавляю, добавляешь",
    }  # fmt: skip
    fixed = o.fix(pair).fields
    assert (fixed["Entry"], fixed["AspectPartner"]) == ("добавлять", "добавить")
    assert fixed["Context"] == "Он <b>добавлял</b> соль.<br>Она <b>добавила</b> соль."
    assert fixed["ContextTranslation"] == "He was adding salt.<br>She added salt."
    assert fixed["ContextLabels"] == "imperfective<br>perfective"
    assert fixed["KeyForms"] == "I: добавляю<br>you: добавляешь"
    assert [(p.rule, p.level) for p in problems(fixed)] == [("pattern-missing", "gap")]
    # A slash in another language's Entry, or in a Polish noun, is not an aspect pair.
    assert "entry-aspect-pair" not in rules({**pair, "PartOfSpeech": "noun"})


def test_commas_between_glosses_are_split_only_when_that_is_plainly_what_they_are():
    base = {"Entry": "x", "Language": "greek", "Register": "neutral", "Context": "<b>x</b>.", "ContextTranslation": "x."}
    assert o.fix({**base, "PartOfSpeech": "verb", "Meaning": "to invite, to call"}).fields["Meaning"] == "to invite; to call"
    assert o.fix({**base, "PartOfSpeech": "adjective", "Meaning": "calm, quiet (of the sea, of a person)"}).fields["Meaning"] == "calm; quiet (of the sea, of a person)"
    for unsure in ({"PartOfSpeech": "phrase", "Meaning": "well, yes"}, {"PartOfSpeech": "verb", "Meaning": "can, to be able"},
                   {"PartOfSpeech": "adjective", "Meaning": "done (cooked), complete, or as an intensifier"}):  # fmt: skip
        found = [p for p in problems({**base, **unsure}) if p.rule.startswith("meaning-commas")]
        assert [(p.rule, p.level, p.fix) for p in found] == [("meaning-commas-check", "review", None)]


def test_a_wanikani_meaning_is_lowercased_but_keeps_its_names():
    note = {"Entry": "月曜日", "Meaning": "Monday, First Day Of The Week", "Language": "japanese", "Register": "neutral", "PartOfSpeech": "noun"}
    assert o.fix(note, ["wanikani"]).fields["Meaning"] == "Monday; first day of the week"
    assert o.fix({**note, "Meaning": "Alone, One Person"}, ["wanikani"]).fields["Meaning"] == "alone; one person"
    assert o.fix({**note, "Meaning": "French Person, Frenchman"}, ["wanikani"]).fields["Meaning"] == "French person; Frenchman"
    assert o.fix({**note, "Meaning": "British Person, Brit"}, ["wanikani"]).fields["Meaning"] == "British person; Brit"


def test_japanese_notes_need_a_reading_and_a_kanji_breakdown_of_their_own_kanji():
    note = {"Entry": "割り込む", "Meaning": "to cut in", "Language": "japanese", "Register": "neutral", "PartOfSpeech": "verb",
            "KanaReading": "わりこむ", "Hanzi": "割(わ)divide; 込(こ)go into", "VerbClass": "godan",
            "Context": "列に<b>割り込む</b>のはよくない", "ContextTranslation": "It's not good to cut in line."}  # fmt: skip
    assert rules(note) == {"context-end-punctuation"}
    assert o.fix(note).fields["Context"].endswith("のはよくない。")
    assert "kana-missing" in rules({**note, "KanaReading": ""})
    assert "kana-format" in rules({**note, "KanaReading": "waricomu"})
    two = {**note, "Entry": "辛い", "Hanzi": "辛(から)spicy", "Meaning": "1. painful<br>2. spicy", "PartOfSpeech": "adjective"}
    assert "kana-format" not in rules({**two, "KanaReading": "つらい (1)<br>からい (2)"})
    assert "kana-format" in rules({**two, "KanaReading": "つらい<br>からい"})  # several readings need numbers
    assert "kana-format" in rules({**two, "KanaReading": "つらい (1)<br>からい (1)"})  # every meaning covered once
    assert "kanji-breakdown" in rules({**note, "Hanzi": "割(わ)divide; 掛(か)hang"})
    assert o.fix({**note, "Hanzi": "neutral"}).fields["Hanzi"] == ""
    # A kana-only word has nothing to read out.
    assert "kana-missing" not in rules({**note, "Entry": "びっくり", "KanaReading": "", "Hanzi": ""})


def test_thai_romanization_is_held_to_one_scheme():
    note = {"Entry": "เดินทาง", "Meaning": "to travel", "Language": "thai", "Register": "neutral", "PartOfSpeech": "verb",
            "Transliteration": "dəən-thaang", "Context": "เขา<b>เดินทาง</b>บ่อย", "ContextRomanized": "khǎo dəən-thaang bàwi",
            "ContextTranslation": "He travels often."}  # fmt: skip
    assert problems(note) == []
    for wrong in ("dəən-taang", "dɤɤn-thaang", "Dəən-thaang", "dəən-thɯang", "pai", "kin"):
        assert "romanization-letters" in rules({**note, "Transliteration": wrong}), wrong
    assert "romanization-missing" in rules({**note, "ContextRomanized": ""})
    # A sentence with no tone mark at all was romanized without tones.
    assert "romanization-toneless" in rules({**note, "ContextRomanized": "khao dəən-thaang bawi"})
    # The Transliteration's marks must agree with the Pronunciation's tone letters.
    toned = {**note, "Pronunciation": "/dɤːn˧.tʰaːŋ˧/"}
    assert "romanization-tone-mismatch" not in rules(toned)
    assert "romanization-tone-mismatch" in rules({**toned, "Pronunciation": "/dɤːn˧.tʰaːŋ˩˩˦/"})
    assert "romanization-tone-mismatch" not in rules({**note, "Pronunciation": ""})
    # Russian and Greek notes carry none.
    assert "romanization-unneeded" in rules({"Entry": "дом", "Language": "russian", "Transliteration": "dom"})


def test_a_literal_line_must_pair_with_each_example():
    two = {**GERMAN_NOUN, "Sense": "a setting, or an attitude", "Context": "Die <b>Einstellungen</b> sind im Menü.<br>Seine <b>Einstellung</b> ist gut.",
           "ContextTranslation": "The settings are in the menu.<br>His attitude is good.", "ContextLabels": "setting<br>attitude"}  # fmt: skip
    assert "context-labels" not in rules({**two, "ContextLiteral": "The settings are in the menu.<br>His attitude is good."})
    assert "context-labels" in rules({**two, "ContextLiteral": "The settings are in the menu."})


def test_a_literal_that_repeats_the_translation_is_cleared():
    same = {**GERMAN_NOUN, "ContextLiteral": "the settings are in the menu"}
    assert "literal-redundant" in rules(same)
    assert "literal-redundant" not in rules({**GERMAN_NOUN, "ContextLiteral": "The settings are in the menu there."})


def test_several_examples_need_a_label_each():
    two = {**GERMAN_NOUN, "Sense": "a setting, or an attitude", "Context": "Die <b>Einstellungen</b> sind im Menü.<br>Seine <b>Einstellung</b> ist gut.",
           "ContextTranslation": "The settings are in the menu.<br>His attitude is good."}  # fmt: skip
    assert "context-labels" in rules(two)
    assert "context-labels" not in rules({**two, "ContextLabels": "setting<br>attitude"})
    assert "context-labels" in rules({**two, "ContextLabels": "setting<br>attitude<br>extra"})


def test_a_sense_that_says_which_gloss_it_means_is_two_senses_to_number():
    verb = {"Entry": "ziehen", "Meaning": "to pull; to move", "Language": "german", "Register": "neutral", "PartOfSpeech": "verb",
            "Context": "Er <b>zieht</b> die Tür zu.", "ContextTranslation": "He pulls the door shut."}  # fmt: skip
    found = lambda fields: [(p.rule, p.field, p.level) for p in problems(fields) if p.rule == "sense-names-gloss"]  # noqa: E731
    warned = [("sense-names-gloss", "Sense", "review")]
    assert found({**verb, "Sense": "move as in relocate"}) == warned
    assert found({**verb, "Sense": "to change where you live"}) == []
    assert found({**verb, "Sense": "this means changing homes"}) == warned
    # A bracket on the gloss doesn't hide it, and a gloss inside a longer word is not a quote of it.
    assert found({**verb, "Meaning": "to pull; to move (house)", "Sense": "move: to another city"}) == warned
    assert found({**verb, "Sense": "by removing a cover"}) == []
    # One gloss narrowed is what Sense is for.
    assert found({**verb, "Entry": "leke", "Language": "norwegian", "Meaning": "to play", "Sense": "to play for fun, as children do"}) == []
    # A warning for a person to read: it never refuses a write.
    assert o.prepare({**verb, "Sense": "move as in relocate"}).refused == []
    assert o.prepare({"Sense": "move as in relocate"}, existing=verb).refused == []


def test_a_sense_never_holds_the_word_the_reverse_card_asks_for():
    noun = {"Entry": "ducha", "Meaning": "shower", "Language": "spanish", "Register": "neutral", "PartOfSpeech": "noun", "Gender": "f",
            "Context": "La <b>ducha</b> está fría.", "ContextTranslation": "The shower is cold."}  # fmt: skip
    found = lambda fields: [(p.rule, p.level) for p in problems(fields) if p.field == "Sense"]  # noqa: E731
    assert found({**noun, "Sense": "a bathroom shower, not rain"}) == []
    # An Entry that could be an English word is for a person to read; any other is refused on write.
    assert found({**noun, "Sense": "a Ducha in the bathroom, not rain"}) == [("sense-has-entry", "review")]
    assert found({**noun, "Entry": "red", "Meaning": "net", "Sense": "a net for fishing, not a red one"}) == [("sense-has-entry", "review")]
    greek = {**noun, "Entry": "πίνακας", "Language": "greek", "Gender": "m", "Plural": "πίνακες", "Meaning": "painting",
             "Context": "Ο <b>πίνακας</b> είναι ωραίος.", "ContextTranslation": "The painting is nice."}  # fmt: skip
    assert found({**greek, "Sense": "a πίνακας on the wall"}) == [("sense-has-entry", "format")]
    assert "without the word" in " ".join(o.prepare({"Sense": "a πίνακας on the wall"}, existing=greek).refused)
    assert o.prepare({"Sense": "a framed picture, not a photo"}, existing=greek).refused == []


def test_a_sense_contrast_is_one_english_sense_and_its_word_per_line():
    noun = {"Entry": "ducha", "Meaning": "shower", "Sense": "a bathroom shower, not rain", "Language": "spanish", "Register": "neutral",
            "PartOfSpeech": "noun", "Gender": "f", "Context": "La <b>ducha</b> está fría.", "ContextTranslation": "The shower is cold."}  # fmt: skip
    found = lambda value: [(p.rule, p.level) for p in problems({**noun, "SenseContrast": value}) if p.field == "SenseContrast"]  # noqa: E731
    refused = [("contrast-format", "format")]
    assert found("rain shower = aguacero") == []
    assert found("rain shower = aguacero; chubasco<br>baby shower = fiesta de bebé") == []
    # No "=", a side left empty, three words, or the note's own word.
    for bad in ("aguacero", "rain shower =", "= aguacero", "rain shower = aguacero; ", "rain = aguacero; chubasco; lluvia", "shower = Ducha"):
        assert found(bad) == refused, bad
    assert "One pair per line" in " ".join(o.prepare({"SenseContrast": "aguacero"}, existing=noun).refused)
    assert "SenseContrast: only beside a Sense" in o.guide("spanish")["every_note"]


def test_grammar_a_finished_note_carries_is_a_gap_not_a_refusal():
    verb = {"Entry": "werfen", "Meaning": "to throw", "Language": "german", "Register": "neutral", "PartOfSpeech": "verb",
            "Context": "Er <b>wirft</b> den Ball.", "ContextTranslation": "He throws the ball."}  # fmt: skip
    gaps = {p.field for p in problems(verb) if p.level == "gap"}
    assert gaps == {"KeyForms", "VerbClass", "Auxiliary"}
    ready = o.prepare(verb, ["cat::none"])
    assert ready.refused == [] and len(ready.gaps) == 3 and "a pattern: line" in ready.gaps[0]
    assert "verbclass-unknown" in rules({**verb, "VerbClass": "irregular"})
    assert "auxiliary-unknown" in rules({**verb, "Auxiliary": "werden"})
    masculine = {**GERMAN_NOUN, "Entry": "Tisch", "Gender": "m", "Plural": "Tische"}
    assert {p.field for p in problems(masculine) if p.level == "gap"} == {"Genitive"}


def test_a_source_tag_is_the_title_in_lowercase_words_joined_by_hyphens():
    assert o.source_tag("The Last_Train") == "source::the-last-train"
    assert o.source_tag("deep::down  -- here") == "source::deep-down-here"
    assert rules(GERMAN_NOUN, ["source::the-last-train", "travel"]) == set()
    assert rules(GERMAN_NOUN, ["Source::The_Last_Train"]) == {"source-tag"}
    # Each one is fixed and the other tags kept, in order.
    fixed = o.fix(GERMAN_NOUN, ["travel", "source::Night_Bus", "SOURCE::Big-Game"])
    assert fixed.tags == ["travel", "source::night-bus", "source::big-game"]
    # A tag that only starts with the word isn't one.
    assert rules(GERMAN_NOUN, ["sourcebook::Rare_Words"]) == set()


def test_a_source_is_the_line_its_translation_and_where_with_the_word_in_bold():
    line = "Hast du die <b>Einstellungen</b> gesehen? — Nein!"
    good = {**GERMAN_NOUN, "Source": f"{line}<br>Did you see the settings? No!<br>The Last Train, chapter 4"}
    # The line keeps its own punctuation, a dash included.
    assert rules(good) == set()
    assert rules({**good, "Source": f"{line}<br>The Last Train"}) == {"source-lines"}
    assert rules({**good, "Source": "Hast du die Einstellungen gesehen?<br>Did you see them?<br>The Last Train"}) == {"source-no-bold"}
    # The English deck's notes have no translation line.
    english = {"Entry": "lugubrious", "Meaning": "Looking or sounding sad and dismal.", "Language": "english", "Register": "literary",
               "PartOfSpeech": "adjective", "Context": "A <b>lugubrious</b> tune.", "Source": "A <b>lugubrious</b> silence fell.<br>Night Bus"}  # fmt: skip
    assert "source-lines" not in rules(english)
    assert "source-lines" in rules({**english, "Source": "A <b>lugubrious</b> silence fell.<br>A sad silence.<br>Night Bus"})
    # Stray markup is tidied; a note with no Source is fine.
    fixed = o.fix({**good, "Source": f"<div><i>{line}</i></div><div>Did you see the settings? No!</div><div>The Last Train</div>"})
    assert fixed.fields["Source"] == f"{line}<br>Did you see the settings? No!<br>The Last Train"
    assert rules({**GERMAN_NOUN, "Source": ""}) == set()


def test_a_new_note_is_tidied_and_refused_for_what_only_its_writer_can_fix():
    ready = o.prepare({"Entry": "la ficha", "Meaning": "a token / an index card", "Language": "Spanish", "Gender": "F",
                       "PartOfSpeech": "noun", "Register": "Neutral", "Context": "Dame <strong>la ficha</strong>.",
                       "ContextTranslation": "Give me the token.", "GenerateReverse": "yes"}, ["noun", "travel"])  # fmt: skip
    assert ready.refused == []
    assert ready.fields["Entry"] == "ficha" and ready.fields["Meaning"] == "token; index card"
    assert ready.fields["Context"] == "Dame <b>la ficha</b>." and ready.fields["GenerateReverse"] == "y"
    assert ready.tags == ["travel"] and len(ready.tidied) == 6
    # Two senses with one example between them: refused, with the count.
    senses = o.prepare({**ready.fields, "Meaning": "1. token<br>2. index card"}, ["travel"])
    assert "2 senses, 1 example" in " ".join(senses.refused)

    bad = o.prepare({"Entry": "ficha", "Meaning": "token", "Language": "spanish", "PartOfSpeech": "thing", "Register": "posh",
                     "Context": "Dame la ficha.", "Notes": "a token — not a file", "Pronunciation": "ˈfitʃa"})  # fmt: skip
    said = " ".join(bad.refused)
    for expected in ("PartOfSpeech is one value from", "Register is one of", "Put the word in <b></b>", "No em dashes",
                     "Translate the example", "A Spanish noun needs Gender" if False else "between slashes"):  # fmt: skip
        assert expected in said, expected


def test_an_update_is_checked_only_for_the_fields_it_writes():
    old = {"Entry": "<b>halten von</b>", "Meaning": "1. to think of", "Language": "german", "Register": "", "PartOfSpeech": "",
           "Context": "Ich halte viel von Dieter", "ContextTranslation": ""}  # fmt: skip
    # Correcting the translation of a note that breaks other rules goes through, and touches nothing else.
    ready = o.prepare({"ContextTranslation": "I think a lot of Dieter."}, existing=old)
    assert ready.refused == [] and ready.fields == {"ContextTranslation": "I think a lot of Dieter."}
    # The field it does write is held to its rule, and tidied where that needs no judgment.
    assert o.prepare({"Meaning": "to think of / to rate"}, existing=old).fields == {"Meaning": "to think of; to rate"}
    assert "Register is one of" in " ".join(o.prepare({"Register": "posh"}, existing=old).refused)
    assert "Put the word in <b></b>" in " ".join(o.prepare({"Context": "Er hält nichts davon."}, existing=old).refused)


def test_a_fix_never_writes_a_field_the_note_type_lacks():
    names = ["Entry", "Meaning", "Language", "PartOfSpeech"]
    ready = o.prepare({"Entry": "добавлять / добавить", "Meaning": "to add", "Language": "russian", "PartOfSpeech": "verb"}, field_names=names)
    assert "AspectPartner" not in ready.fields and ready.fields["Entry"] == "добавлять / добавить"
    # Rules about fields it lacks (Register, Context) don't refuse it either.
    assert all(line.split(":")[0] in names for line in ready.refused)


def test_the_english_deck_keeps_its_definitions():
    word = {"Entry": "plangent", "Meaning": "Loud and resonant, with a mournful tone.", "Language": "english", "Register": "literary",
            "PartOfSpeech": "adjective", "Context": "The <b>plangent</b> toll of the bell carried across the square."}  # fmt: skip
    assert problems(word) == []
    hidden = {**word, "Notes": "In music it means a dying fall."}
    assert "notes-other-sense" in rules(hidden)
    # Numbered definitions are kept as written, each with its own example.
    two = {**word, "Meaning": "1. Loud and resonant, with a mournful tone.<br>2. In music, falling in pitch."}
    assert rules(two) == {"meaning-examples"}


def test_the_guide_gives_a_languages_rules_values_and_a_finished_note():
    thai = o.guide("Thai")
    assert thai["language"] == "thai" and "dt" in thai["this_language"] and "Register" in thai["values"]
    german = o.guide("deutsch")
    assert german["values"]["VerbClass"] == ["mixed", "strong", "weak"] and german["values"]["Auxiliary"] == ["haben", "sein"]
    # Every finished note the guide shows passes its own rules.
    for name, example in {**o.EXAMPLES, "several senses": o.SEVERAL_SENSES}.items():
        assert [p for p in problems(example) if p.level != "gap"] == [], name
    assert german["example_with_several_senses"]["Meaning"].startswith("1. ")
    # Sense flags a word that covers only some of its gloss's senses, and is not written beside numbered senses.
    assert "Sense: only when the word covers some, not all" in german["every_note"]
    assert "Sense is no longer written" not in german["every_note"]
    # The guide says how to tell two senses from two glosses, and when a bracket in Meaning does Sense's job.
    for said in ("could translate the word in the same example sentence", "would have to say which gloss it is about",
                 "Never the word itself or a form of it", "When a bracket can, use it"):  # fmt: skip
        assert said in german["every_note"], said
    assert "No rules beyond the common ones" in o.guide("italian")["this_language"]


POLISH_TABLE = ("nominative · singular: ogród<br>nominative · plural: ogrody<br>genitive · singular: ogrodu<br>"
                "genitive · plural: ogrodów<br>locative · singular: ogrodzie<br>instrumental · plural: ogrodami")  # fmt: skip


def test_every_key_form_says_which_form_it_is():
    noun = {"Entry": "ogród", "Meaning": "garden", "Language": "polish", "Register": "neutral", "PartOfSpeech": "noun", "Gender": "m",
            "Context": "W <b>ogrodzie</b> rosną jabłka.", "ContextTranslation": "Apples grow in the garden.", "Forms": POLISH_TABLE}  # fmt: skip
    labeled = {**noun, "KeyForms": "pattern: Masculine inanimate. The ó becomes o.<br>genitive: ogrodu<br>plural: ogrody<br>takes: w + locative (w ogrodzie)"}
    assert problems(labeled) == []
    # A bare form is refused; a label nobody defined is too; a note with no pattern line is told so, not refused.
    assert "keyforms-unlabeled" in rules({**noun, "KeyForms": "ogrodu"})
    assert "keyforms-label" in rules({**noun, "KeyForms": "pattern: x<br>second case: ogrodu"})
    missing = [p for p in problems({**noun, "KeyForms": "genitive: ogrodu<br>plural: ogrody"}) if p.rule == "pattern-missing"]
    assert [p.level for p in missing] == ["gap"]
    assert "pattern-missing" not in rules({"Entry": "กลับ", "Language": "thai", "PartOfSpeech": "verb"})


def test_an_older_notes_key_forms_are_labeled_from_its_own_table_or_its_languages_order():
    def relabel(language, pos, text, gender="", table=""):
        return o.label_key_forms(o.LANGUAGES[language], pos, gender, [text], table)

    # A Polish noun: each form the note chose is found in its table, and the genitive and plural lead.
    assert relabel("polish", "noun", "ogrodu", "m", POLISH_TABLE) == "genitive: ogrodu<br>plural: ogrody"
    assert relabel("polish", "noun", "ogrodu, ogrodzie, ogrody", "m", POLISH_TABLE) == "genitive: ogrodu<br>plural: ogrody<br>locative: ogrodzie"
    assert relabel("polish", "noun", "ogrodów", "m", POLISH_TABLE) == "genitive: ogrodu<br>plural: ogrody<br>genitive plural: ogrodów"
    assert relabel("polish", "noun", "spodni", "pl", "nominative · plural: spodnie<br>genitive · plural: spodni") == "genitive: spodni"
    # A form its table doesn't have, or a noun with no table, waits for a reader.
    assert relabel("polish", "noun", "ogrodu, ogrodem", "m", POLISH_TABLE) is None
    assert relabel("polish", "noun", "inżyniera, inżynierowie", "m") is None
    # Verbs go by the order their language's notes were written in.
    assert relabel("german", "verb", "warf ab") == "past: warf ab"
    assert relabel("german", "verb", "fuhr los, ist losgefahren") == "past: fuhr los<br>perfect: ist losgefahren"
    assert relabel("german", "verb", "bat / gebeten") == "past: bat<br>participle: gebeten"
    assert relabel("greek", "verb", "αντιπάθησα") == "past: αντιπάθησα"
    assert relabel("norwegian", "verb", "tømmer / tømte / tømt") == "present: tømmer<br>past: tømte<br>participle: tømt"
    assert relabel("norwegian", "phrase", "går seg vill / gikk seg vill / gått seg vill") == "present: går seg vill<br>past: gikk seg vill<br>participle: gått seg vill"
    assert relabel("norwegian", "phrase", "god dag") is None
    assert relabel("polish", "verb", "jem, jesz, zjem") == "I: jem<br>you: jesz<br>perfective I: zjem"
    assert relabel("russian", "verb", "выгляжу, выглядишь") == "I: выгляжу<br>you: выглядишь"
    assert relabel("russian", "verb", "различаю / различу") == "I: различаю<br>perfective I: различу"
    assert relabel("russian", "verb", "добиваюсь") == "I: добиваюсь"
    for unsure in (("polish", "verb", "idę, idziesz, pójdę, szedł"), ("russian", "verb", "сокращу (pfv., т→щ)"), ("russian", "verb", "послышится"),
                   ("russian", "verb", "пеку, печёшь, пекут"), ("polish", "pronoun", "kogoś, kimś")):  # fmt: skip
        assert relabel(*unsure) is None, unsure
    # Through the fixes, and a labeled field is left as it is.
    fixed = o.fix({"Entry": "abwerfen", "Language": "german", "PartOfSpeech": "verb", "KeyForms": "warf ab, hat abgeworfen"}, rules=["keyforms-unlabeled"])
    assert fixed.fields["KeyForms"] == "past: warf ab<br>perfect: hat abgeworfen"
    assert o.fix(fixed.fields, rules=["keyforms-unlabeled"]).applied == []


def test_quick_add_labels_its_key_forms_with_labels_from_the_list():
    # Read & Listen's note queue writes KeyForms too (server/reader), in another package: its labels are read off its source.
    source = (Path(__file__).parents[2] / "reader" / "src" / "franki_reader" / "note_queue.py").read_text()
    labels = set(re.findall(r'_form\(\s*"\w+",\s*"([^"]+)"', source)) | set(re.findall(r'label="([^"]+)"', source))
    assert {"pattern", "past", "genitive", "I"} <= labels
    assert {label.lower() for label in labels} <= set(o.FORM_LABELS)


def test_a_norwegian_verb_is_stored_bare_and_a_phrase_keeps_its_marker():
    verb = {"Entry": "å huske", "Meaning": "to remember", "Language": "norwegian", "Register": "neutral", "PartOfSpeech": "verb"}
    assert o.fix(verb, rules=["entry-infinitive-marker"]).fields["Entry"] == "huske"
    # The card puts å back before a verb only, so a phrase's stays in its Entry.
    assert "entry-infinitive-marker" not in rules({**verb, "Entry": "å gå seg vill", "PartOfSpeech": "phrase"})
    assert "entry-infinitive-marker" not in rules({**verb, "PartOfSpeech": ""})


def test_an_example_sentence_keeps_its_own_dashes_and_a_note_about_the_word_does_not():
    note = {"Entry": "исход", "Meaning": "outcome", "Language": "russian", "Register": "neutral", "PartOfSpeech": "noun", "Gender": "m",
            "Context": "Наиболее вероятный <b>исход</b> — это компромисс.", "ContextTranslation": "The most likely outcome — a compromise."}  # fmt: skip
    assert "em-dash" not in rules(note)
    assert "em-dash" in rules({**note, "Notes": "formal — mostly written"})
    assert "em-dash" in rules({**note, "Meaning": "outcome — result"})


def test_a_word_with_no_such_form_says_so_with_a_dash():
    ruhm = {**GERMAN_NOUN, "Entry": "Ruhm", "Meaning": "fame", "Gender": "m", "Plural": o.NO_FORM, "Genitive": "des Ruhmes",
            "Context": "Sein <b>Ruhm</b> ist groß.", "ContextTranslation": "His fame is great."}  # fmt: skip
    assert problems(ruhm) == []
    assert "grammar-gap" in rules({**ruhm, "Plural": ""})
    assert 'holds "-"' in o.guide("german")["every_note"]


def test_a_sense_that_restates_the_meaning_is_flagged_and_one_that_excludes_is_not():
    # Real Senses from the collection: each restates its Meaning in other words.
    restating = {
        "itchy; to itch; classifier for vehicles": "itchy, or counter for vehicles",
        "lost; disappeared; to recover (from illness)": "lost or gone, or recover from illness",
        'part; portion; as for': 'part or portion, or "as for"',
        "cheap; correct; passive marker (for something bad done to you)": "cheap, correct, or marks something bad done to you",
        "to hold; carry (in the hand); to regard as": "hold or carry, or regard as",
        "furthermore; in addition": "furthermore: formal, adds a further point",
        "when": "when, as a question",
    }
    for meaning, sense in restating.items():
        assert o.sense_restates_meaning(meaning, sense), (meaning, sense)
        assert "sense-restates-meaning" in rules({**GERMAN_NOUN, "Meaning": meaning, "Sense": sense}), sense
    # A Sense that says what the word does not cover, or is empty, is left alone.
    for meaning, sense in {"hot": "hot in temperature, not spicy", "hair": "hair on the head, not body hair",
                           "to play": "to play for fun, not an instrument or a sport", "long": "long in time, not in length"}.items():
        assert not o.sense_restates_meaning(meaning, sense), sense
    assert not o.sense_restates_meaning("hot", "")
    assert "sense-restates-meaning" not in rules(GERMAN_NOUN)
    # It is a review rule: lint reports it, and a write saves the note and says why.
    flagged = {**GERMAN_NOUN, "Meaning": "part; portion", "Sense": "part or portion, or as for"}
    assert [(p.rule, p.level) for p in problems(flagged) if p.rule == "sense-restates-meaning"] == [("sense-restates-meaning", "review")]
    ready = o.prepare(flagged)
    assert not ready.refused and len(ready.review) == 1 and ready.review[0].startswith("Sense:")


def test_an_update_that_leaves_sense_and_meaning_alone_does_not_repeat_the_warning():
    stored = {**GERMAN_NOUN, "Meaning": "part; portion", "Sense": "part or portion, or as for"}
    assert o.prepare({"Notes": "takes the genitive"}, existing=stored).review == []
    assert len(o.prepare({"Sense": "part or portion, or as for"}, existing=stored).review) == 1


def test_an_icon_is_one_emoji_a_tabler_icon_a_drawing_or_nothing():
    umbrella = icon_drawing("umbrella")
    assert "icon-format" not in rules({**GERMAN_NOUN, "Icon": "☂️"})
    assert "icon-format" not in rules({**GERMAN_NOUN, "Icon": ""})
    assert "icon-format" in rules({**GERMAN_NOUN, "Icon": "umbrella"})
    assert "icon-format" in rules({**GERMAN_NOUN, "Icon": "☂️ umbrella"})
    assert "icon-format" in rules({**GERMAN_NOUN, "Icon": '<svg><path d="M0 0"/></svg>'})
    assert o.is_emoji("🐘") and o.is_emoji("👨‍⚕️") and o.is_emoji("🇹🇭")
    # A Tabler icon is stored as its path data; written as its name, a fix stores it that way.
    assert "icon-format" not in rules({**GERMAN_NOUN, "Icon": umbrella})
    assert "icon-name" in rules({**GERMAN_NOUN, "Icon": "tabler:umbrella"})
    assert "icon-name" in o.FIXABLE
    assert o.fix({**GERMAN_NOUN, "Icon": "Tabler:Umbrella"}).fields["Icon"] == umbrella
    # A drawing Claude made is path data as well, and more than the app draws is refused.
    assert "icon-format" not in rules({**GERMAN_NOUN, "Icon": "M3 12a9 9 0 0 1 18 0z|M12 12v7a2 2 0 0 1-4 0"})
    assert "icon-format" in rules({**GERMAN_NOUN, "Icon": "|".join(["M3 12h18"] * 9)})
    # One of Franki's own drawings too, and a name it doesn't have says so.
    assert o.prepare({"Icon": "drawing:horse"}, existing=GERMAN_NOUN).fields["Icon"] == drawing_of("horse")
    assert "icon-format" not in rules({**GERMAN_NOUN, "Icon": drawing_of("horse")})
    unknown = o.prepare({"Icon": "drawing:frying"}, existing=GERMAN_NOUN).refused
    assert len(unknown) == 1 and "Franki has no drawing of that name" in str(unknown[0]) and "frying-pan" in str(unknown[0])
    # An icon the set doesn't have says what to try instead of only that it is wrong.
    missing = [p for p in problems({**GERMAN_NOUN, "Icon": "tabler:running-track"}) if p.rule == "icon-format"]
    assert missing and "Names that contain it" in missing[0].message and "track" in missing[0].message
    assert not o.is_emoji("") and not o.is_emoji("️") and not o.is_emoji("🐘" * 9)


def test_a_noun_or_verb_says_which_sentence_frame_slot_it_fits_or_that_none_does():
    gap = lambda tags: [(p.rule, p.level) for p in o.problems(GERMAN_NOUN, tags) if p.rule.startswith("category")]  # noqa: E731
    assert gap([]) == [("category-missing", "gap")]
    assert gap(["travel"]) == [("category-missing", "gap")]
    for tag in o.CATEGORY_TAGS:
        assert gap([tag]) == []
    # Not a noun or a verb, or the app's own skill word: nothing to say.
    assert [p.rule for p in o.problems({**GERMAN_NOUN, "PartOfSpeech": "adjective", "Gender": ""}, []) if p.rule == "category-missing"] == []
    assert [p.rule for p in o.problems(GERMAN_NOUN, ["skill::words"]) if p.rule == "category-missing"] == []
    assert [p.rule for p in o.problems({**GERMAN_NOUN, "PartOfSpeech": "verb", "Gender": ""}, []) if p.rule == "category-missing"] == ["category-missing"]


def test_a_category_tag_is_one_of_the_frame_categories_and_a_wrong_case_is_fixed():
    assert gap_rules(["cat::places"]) == ["category-tag"]
    assert gap_rules(["cat::Place"]) == ["category-tag"]
    fixed = o.fix(GERMAN_NOUN, ["Cat::Place", "travel"])
    assert fixed.tags == ["cat::place", "travel"]
    # A spelling it cannot guess is refused on a new note, with the list to choose from.
    bad = o.prepare(GERMAN_NOUN, ["cat::places"])
    assert any("cat::place" in r for r in bad.refused)
    # A new noun with no tag is told what is still to fill, and is saved all the same.
    ready = o.prepare(GERMAN_NOUN, [])
    assert ready.refused == [] and any("cat::none" in g for g in ready.gaps)


def gap_rules(tags):
    return [p.rule for p in o.problems(GERMAN_NOUN, tags) if p.rule.startswith("category")]


def test_notes_that_give_another_meaning_are_flagged_for_review():
    note = {**GERMAN_NOUN, "Entry": "Dampf", "Meaning": "steam; vapor", "Plural": "Dämpfe", "Gender": "m",
            "Context": "Der <b>Dampf</b> steigt auf.", "ContextTranslation": "The steam rises."}  # fmt: skip
    for notes in ['Also means "to cough" (same spelling, same tone).', "can also mean smoke", "Another meaning: fumes",
                  "Also: smoke (from a pipe).", "Literally: fumes."]:
        assert "notes-other-sense" in rules({**note, "Notes": notes}), notes
    # Usage, a collocation or a contrast is what Notes is for.
    for notes in ["Takes the dative.", "Common compounds: Wasserdampf steam, Abgas exhaust fumes.", "Also used in compounds.", ""]:
        assert "notes-other-sense" not in rules({**note, "Notes": notes}), notes
    # A review rule: lint reports it, and a write saves the note and says why.
    flagged = {**note, "Notes": 'Also means "fumes".'}
    assert [(p.rule, p.level) for p in problems(flagged) if p.rule == "notes-other-sense"] == [("notes-other-sense", "review")]
    ready = o.prepare(flagged)
    assert not ready.refused and any(r.startswith("Notes:") for r in ready.review)


def test_only_a_verbs_first_sense_has_to_start_with_to():
    note = {**GERMAN_NOUN, "PartOfSpeech": "verb", "Context": "Ich <b>fliege</b>.<br>Das <b>Flugzeug</b> landet.",
            "ContextTranslation": "I fly.<br>The plane lands.", "ContextLabels": "fly<br>airplane"}  # fmt: skip
    assert "meaning-verb-to" not in rules({**note, "Meaning": "1. to fly<br>2. airplane"})
    assert "meaning-verb-to" in rules({**note, "Meaning": "1. flies<br>2. airplane"})


def test_kana_readings_parse_and_lint():
    assert o.kana_readings("つらい (1)<br>からい (2, 3)") == [("つらい", [1]), ("からい", [2, 3])]
    assert o.first_reading("つらい、からい (1)") == "つらい"
    assert o.all_readings("つらい (1)<br>からい (2, 3)") == ["つらい", "からい"]
    assert o.first_reading("") == ""


def test_a_noun_a_frame_could_take_is_asked_how_it_behaves_in_english() -> None:
    def rules(tags: list[str], meaning: str = "table") -> list[str]:
        fields = {**GERMAN_NOUN, "Meaning": meaning}
        return [p.rule for p in o.problems(fields, tags) if p.rule == "english-noun-missing"]

    assert rules(["cat::thing"]) == ["english-noun-missing"]
    assert rules(["cat::thing", "EN::Count"]) == []
    assert rules(["cat::activity"], "to swim") == []
    assert rules(["cat::none"]) == []
    assert rules(["cat::quality"]) == []


def test_an_entry_with_an_ampersand_is_written_as_html_holds_it():
    for stored in ("R&amp;B", "R&B"):
        ready = o.prepare({**GERMAN_NOUN, "Entry": stored}, ["cat::none"])
        assert (ready.fields["Entry"], ready.tidied, ready.refused) == (stored, [], [])
    ready = o.prepare({**GERMAN_NOUN, "Entry": "<b>R&amp;B</b>"}, ["cat::none"])
    assert ready.fields["Entry"] == "R&amp;B" and len(ready.tidied) == 1 and not ready.refused


def test_a_meaning_with_an_ampersand_is_left_as_it_is():
    for meaning in ("research &amp; development", "1. R&amp;B<br>2. salt &amp; pepper"):
        assert not {r for r in rules({**GERMAN_NOUN, "Meaning": meaning}) if r.startswith("meaning-") and r != "meaning-examples"}


def test_a_fix_that_changes_nothing_is_not_offered():
    for name in ("Context", "Source"):
        text = "Die <b>Einstellungen</b> sind im <ruby>Menü</ruby>."
        note = {**GERMAN_NOUN, name: text}
        (found,) = [p for p in problems(note) if p.rule == f"{name.lower()}-markup"]
        assert found.fix is None
        ready = o.prepare(note, ["cat::none"])
        assert ready.tidied == [] and any("takes only <b> and <br>" in line for line in ready.refused)
