"""The note queue: the checks on what Claude fills in, the passes that fill and retry, and its endpoints."""

import asyncio
import json
import random
import sqlite3
from datetime import datetime, timedelta
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient
from franki_speech.icons import drawing_names, drawing_of
from franki_speech.shared_pictures import CardPicture
from test_app import AUTH, started
from test_generator import FakeClient, finish, response

from franki_reader import store
from franki_reader.app import create_app
from franki_reader.engine import Engine
from franki_reader.gateway import AnkiUnavailable
from franki_reader.generator import Usage
from franki_reader.note_queue import (
    BATCH,
    CATEGORIES,
    MAX_ALTERNATIVES,
    MAX_ATTEMPTS,
    MODEL,
    RETRY_AFTER,
    SCHEMA,
    FillFailed,
    Spelled,
    check,
    checked,
    claude_notes,
    fields_now,
    fill_pending,
    keep_of,
    request_message,
    retrying,
    romanization_draft,
    spelled,
)

NOW = datetime(2026, 11, 13, 9, 0)
DECK = "Languages::Français"
COST = Usage(1_000_000, 0, 0, 0, "claude-sonnet-5-6")  # $2.00


def filled(entry: str, **over: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "entry": entry,
        "meaning": "to snigger",
        "context": f"Il <b>{entry}</b> dans son coin.",
        "translation": "He sniggers in his corner.",
        "romanization": "",
        "transliteration": "",
        "register": "neutral",
        "part_of_speech": "verb",
        "notes": "",
        "classifier": "",
        "gender": "",
        "plural": "",
        "genitive": "",
    }
    return {**base, **over}


class Writer:
    """Answers each call with `answer(language, asked)`, or raises what it's given."""

    def __init__(
        self, answer: Any = None, fail: str | None = None, billed: Usage | None = None
    ) -> None:
        self.answer = answer or (lambda language, asked: [filled(e) for e, _ in asked])
        self.fail = fail
        self.billed = billed  # what a failed call was billed for, when Claude answered
        self.calls: list[tuple[str, list[tuple[str, str]]]] = []
        self.learners: list[str | None] = []  # whose words each call was asked for
        self.wanikani: list[frozenset[str]] = []  # the WaniKani words each call was asked about

    async def __call__(
        self,
        language: Any,
        asked: list[tuple[str, str]],
        learner: str | None = None,
        wanikani: frozenset[str] = frozenset(),
    ) -> Any:
        self.calls.append((language, asked))
        self.learners.append(learner)
        self.wanikani.append(wanikani)
        if self.fail:
            raise FillFailed(self.fail, self.billed)
        return self.answer(language, asked), COST


def conn_with(*entries: tuple[str, str], language: Any = "fr") -> sqlite3.Connection:
    conn = store.connect(":memory:")
    store.add_queued(conn, language, DECK, list(entries), NOW)
    return conn


# ---- the checks ----


def test_a_good_answer_gives_the_fields_by_their_anki_names() -> None:
    assert check(filled("ricane"), {"ricane": ""}, "fr") == (
        "ricane",
        {
            "Meaning": "to snigger",
            "Context": "Il <b>ricane</b> dans son coin.",
            "ContextTranslation": "He sniggers in his corner.",
            "Register": "neutral",
            "Language": "french",
            "GenerateReverse": "y",
            "PartOfSpeech": "verb",
        },
    )


def test_production_and_listening_cards_follow_whether_the_word_is_said_or_heard() -> None:
    def switches(**over: str) -> tuple[bool, bool]:
        got = check(filled("ricane", **over), {"ricane": ""}, "fr")
        assert got is not None
        return "GenerateReverse" in got[1], "GenerateAudioCard" in got[1]

    assert switches(say="yes", hear="yes") == (True, True)
    assert switches(say="no", hear="yes") == (False, True)
    assert switches(say="no", hear="no") == (False, False)
    # With no answer, as before: a reverse card and no audio card.
    assert switches() == (True, False)


SQUIRREL = "#d9772b~2.4 M10,10H110V110Z|~3 M40,10V60"


def test_a_picture_is_one_of_frankis_drawings_by_name_or_the_one_drawn_for_the_word() -> None:
    def icon(**over: object) -> str | None:
        got = check(filled("ricane", **over), {"ricane": ""}, "fr")
        assert got is not None
        return got[1].get("Icon")

    laugh = drawing_of("to-laugh")
    assert laugh
    # The name is stored as the drawing itself, which is what the app draws.
    assert icon(picture="to-laugh") == laugh
    assert icon(picture=" drawing:To Laugh ") == laugh
    assert icon(picture="draw", drawing=f" {SQUIRREL} ") == SQUIRREL
    # Franki's own wins: the owner has seen it.
    assert icon(picture="to-laugh", drawing=SQUIRREL) == laugh
    for none in ("", "draw", "to-snigger", "\U0001f418", None):
        assert icon(picture=none) is None
    for bad in ("\U0001f418", "M3 12h18|M12 3v18", "a squirrel", "", None):
        assert icon(picture="draw", drawing=bad) is None


def test_the_request_names_every_drawing_there_is() -> None:
    message = request_message("fr", [("ricane", "")])
    assert ", ".join(drawing_names()) in message
    # "draw" asks for a new one, so it can't be one's name.
    assert "draw" not in drawing_names()


class Answers:
    """A client that gives each call its own answer: the fields first, then the pictures."""

    def __init__(self, *answers: Any) -> None:
        self.answers = list(answers)
        self.calls: list[dict[str, Any]] = []
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self.create))

    async def create(self, **kwargs: Any) -> Any:
        self.calls.append(kwargs)
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer


def answer(body: dict[str, Any], model: str = MODEL) -> Any:
    return SimpleNamespace(**{**vars(response("end_turn", json.dumps(body))), "model": model})


def pictures(*drawn: str) -> dict[str, Any]:
    return {"pictures": [{"number": n, "picture": p} for n, p in enumerate(drawn, 1)]}


def test_only_the_words_with_no_drawing_of_their_own_are_drawn() -> None:
    notes = [
        filled("cheval", meaning="horse", part_of_speech="noun", picture="horse"),
        filled("idée", meaning="idea", part_of_speech="noun", picture=""),
        filled("écureuil", meaning="squirrel", part_of_speech="noun", picture="draw"),
        # A name there isn't says the same as "draw".
        filled("phare", meaning="lighthouse", part_of_speech="noun", picture="lighthouse-tower"),
        filled("一億円", keep="no", picture="draw"),
    ]
    fake = Answers(answer({"notes": notes}), answer(pictures(SQUIRREL, SQUIRREL)))
    got, used = finish(claude_notes(fake)("fr", [(n["entry"], "") for n in notes], None))  # type: ignore[arg-type]
    assert [n.get("drawing") for n in got] == [None, None, SQUIRREL, SQUIRREL, None]
    asked = fake.calls[1]["messages"][0]["content"]
    assert asked.endswith(
        "1. squirrel (French: écureuil, noun)\n2. lighthouse (French: phare, noun)"
    )
    # Both calls are in what the words cost.
    assert used.output_tokens == 1800


def on_cards(**pictures: str) -> Any:
    """What the cards have a picture of, as the collection is read for it."""

    async def read() -> dict[str, list[CardPicture]]:
        return {t.replace("_", " "): [CardPicture(1, t, "german", p)] for t, p in pictures.items()}

    return read


def test_a_word_takes_the_picture_a_card_for_the_same_thing_has() -> None:
    card = "#4fa35a~2.4 M30,30H90V90Z"
    notes = [
        filled("ecureuil", spelling="écureuil", meaning="a squirrel; rodent", picture="draw"),
        # The owner's own meaning is the one the note will have, so it's the one looked for.
        filled("phare", meaning="headlight", part_of_speech="noun", picture="draw"),
        # The color, and not the fruit on a card.
        filled("orange", meaning="orange", part_of_speech="adjective", picture="draw"),
        filled("cheval", meaning="horse", part_of_speech="noun", picture="horse"),
    ]
    asked = [("ecureuil", ""), ("phare", "lighthouse"), ("orange", ""), ("cheval", "")]
    fake = Answers(answer({"notes": notes}), answer(pictures(SQUIRREL)))
    read = on_cards(squirrel=card, lighthouse=card, orange=card, horse=card)
    got, used = finish(claude_notes(fake, read)("fr", asked, None))  # type: ignore[arg-type]
    assert [n.get("drawing") for n in got] == [card, card, SQUIRREL, None]
    assert fake.calls[1]["messages"][0]["content"].endswith("1. orange (French: orange, adjective)")
    assert used.output_tokens == 1800


def test_nothing_is_asked_for_when_every_picture_is_on_a_card() -> None:
    fake = Answers(answer({"notes": [filled("écureuil", meaning="squirrel", picture="draw")]}))
    write = claude_notes(fake, on_cards(squirrel=SQUIRREL))  # type: ignore[arg-type]
    got, used = finish(write("fr", [("écureuil", "")], None))
    assert got[0]["drawing"] == SQUIRREL
    assert len(fake.calls) == 1 and used.output_tokens == 900


def test_a_word_is_drawn_when_the_cards_cant_be_read() -> None:
    async def down() -> dict[str, list[CardPicture]]:
        raise AnkiUnavailable("the sync server didn't answer")

    fake = Answers(
        answer({"notes": [filled("écureuil", meaning="squirrel", picture="draw")]}),
        answer(pictures(SQUIRREL)),
    )
    got, _ = finish(claude_notes(fake, down)("fr", [("écureuil", "")], None))  # type: ignore[arg-type]
    assert got[0]["drawing"] == SQUIRREL


def test_the_cards_arent_read_when_no_word_is_to_draw() -> None:
    async def unread() -> dict[str, list[CardPicture]]:
        raise AssertionError("the collection was read for nothing")

    fake = Answers(answer({"notes": [filled("cheval", picture="horse")]}))
    finish(claude_notes(fake, unread)("fr", [("cheval", "")], None))  # type: ignore[arg-type]


def test_nothing_is_drawn_when_no_word_needs_it() -> None:
    fake = Answers(answer({"notes": [filled("ricane", picture="to-laugh")]}))
    finish(claude_notes(fake)("fr", [("ricane", "")], None))  # type: ignore[arg-type]
    assert len(fake.calls) == 1


def test_a_word_filled_in_when_pictures_were_emoji_is_shown_without_one() -> None:
    conn = conn_with(("ricane", ""), ("bouder", ""))
    first, second = store.queued_notes(conn)
    old, new = {"Meaning": "horse", "Icon": "\U0001f434"}, {"Meaning": "horse", "Icon": SQUIRREL}
    store.save_queue_result(conn, first.id, "fr", old, "", NOW, 0)
    store.save_queue_result(conn, second.id, "fr", new, "", NOW, 0)
    assert [fields_now(n) for n in store.queued_notes(conn)] == [{"Meaning": "horse"}, new]


def test_the_owners_meaning_is_kept() -> None:
    got = check(filled("ricane"), {"ricane": "sniggers"}, "fr")
    assert got is not None and got[1]["Meaning"] == "sniggers"


def test_a_register_is_kept_lowercase_and_a_plain_word_is_neutral() -> None:
    got = check(filled("ricane", register="Informal"), {"ricane": ""}, "fr")
    assert got is not None and got[1]["Register"] == "informal"
    got = check(filled("ricane", register=""), {"ricane": ""}, "fr")
    assert got is not None and got[1]["Register"] == "neutral"


def test_notes_naming_another_meaning_are_left_out() -> None:
    for notes in ("Also means to scoff.", "Also: to scoff.", "Literally: to bray."):
        got = check(filled("ricane", notes=notes), {"ricane": ""}, "fr")
        assert got is not None and "Notes" not in got[1], notes


def test_notes_and_part_of_speech_are_kept_and_a_bad_one_is_left_out() -> None:
    got = check(filled("ricane", notes="rire is the plain word"), {"ricane": ""}, "fr")
    assert got is not None and got[1]["Notes"] == "rire is the plain word"
    got = check(filled("ricane", notes="a | b", part_of_speech="thing"), {"ricane": ""}, "fr")
    assert got is not None and "Notes" not in got[1] and "PartOfSpeech" not in got[1]


def got_fields(language: Any, entry: str, asked: str = "", **over: Any) -> dict[str, str]:
    got = check(filled(entry, **over), {entry: asked}, language)
    assert got is not None
    return got[1]


def test_a_thai_noun_gets_its_classifier_and_only_a_noun() -> None:
    thai: dict[str, Any] = {
        "context": "<b>ผ้า</b>นี้นุ่ม",
        "romanization": "phâa nîi núm",
        "transliteration": "phâa",
        "classifier": "ผืน",
    }
    noun = got_fields("th", "ผ้า", part_of_speech="noun", **thai)
    assert noun["Classifier"] == "ผืน" and noun["Language"] == "thai"
    assert "Classifier" not in got_fields("th", "ผ้า", part_of_speech="verb", **thai)


def test_a_german_noun_gets_gender_plural_and_genitive() -> None:
    fields = got_fields(
        "de", "die Einstellung", part_of_speech="noun", gender="F", plural="Einstellungen",
        genitive="der Einstellung",
    )  # fmt: skip
    assert (fields["Gender"], fields["Plural"], fields["Genitive"]) == (
        "f",
        "Einstellungen",
        "der Einstellung",
    )
    assert "Gender" not in got_fields("de", "die Einstellung", part_of_speech="noun", gender="x")


def test_a_german_verb_gets_class_auxiliary_and_key_forms() -> None:
    fields = got_fields(
        "de", "abwerfen", part_of_speech="verb", verb_class="Strong", auxiliary="haben",
        pattern="Strong verb. The prefix ab splits off.", form_past="warf ab",
        form_perfect="hat abgeworfen", gender="m", plural="x",
    )  # fmt: skip
    assert fields["VerbClass"] == "strong" and fields["Auxiliary"] == "haben"
    # Each form is a line under the name of what it is, the pattern first.
    assert fields["KeyForms"] == (
        "pattern: Strong verb. The prefix ab splits off.<br>past: warf ab<br>perfect: hat abgeworfen"
    )
    assert "Gender" not in fields and "Plural" not in fields
    # A form that doesn't pass is left out; the rest of the lines are kept.
    partly = got_fields(
        "de",
        "abwerfen",
        part_of_speech="verb",
        form_past="warf | ab",
        form_perfect="hat abgeworfen",
    )
    assert partly["KeyForms"] == "perfect: hat abgeworfen"
    assert "KeyForms" not in got_fields("de", "abwerfen", part_of_speech="verb")
    assert "Auxiliary" not in got_fields("de", "abwerfen", part_of_speech="verb", auxiliary="have")


def test_polish_gender_may_also_be_pl_or_mpl_for_a_plural_only_noun() -> None:
    for value in ("m", "pl", "mpl"):
        assert got_fields("pl", "spodnie", part_of_speech="noun", gender=value)["Gender"] == value
    assert "Gender" not in got_fields("pl", "spodnie", part_of_speech="noun", gender="plural")
    # The other Latin-script languages keep m, f and n only.
    assert "Gender" not in got_fields("fr", "le boulot", part_of_speech="noun", gender="pl")


def test_french_gender_is_m_or_f_and_russian_gender_is_m_f_or_n() -> None:
    assert got_fields("fr", "le boulot", part_of_speech="noun", gender="m")["Gender"] == "m"
    assert "Gender" not in got_fields("fr", "le boulot", part_of_speech="noun", gender="n")
    ru: dict[str, Any] = {"romanization": "oblik", "transliteration": "oblik"}
    assert got_fields("ru", "облик", part_of_speech="noun", gender="m", **ru)["Gender"] == "m"
    assert "Gender" not in got_fields("ru", "облик", part_of_speech="noun", gender="ж", **ru)


def test_a_russian_verb_gets_its_aspect_partner_and_first_person() -> None:
    ru: dict[str, Any] = {"romanization": "dobivatsya", "transliteration": "dobivatsya"}
    fields = got_fields(
        "ru",
        "добиваться",
        part_of_speech="verb",
        aspect_partner="добиться",
        form_i="добиваюсь",
        form_genitive="x",
        **ru,
    )
    assert fields["AspectPartner"] == "добиться" and fields["KeyForms"] == "I: добиваюсь"


def test_a_polish_verb_gets_its_aspect_partner() -> None:
    fields = got_fields("pl", "krzyczeć", part_of_speech="verb", aspect_partner="krzyknąć")
    assert fields["AspectPartner"] == "krzyknąć"
    assert "AspectPartner" not in got_fields("pl", "dom", part_of_speech="noun", aspect_partner="x")


def test_a_russian_or_polish_verb_is_asked_for_its_aspect_and_tagged_with_it() -> None:
    for language in ("ru", "pl"):
        assert "- aspect:" in request_message(language, [("x", "")])
        assert (
            spelled({"part_of_speech": "verb", "aspect": "imperfective"}, "x", language).aspect
            == "imperfective"
        )
    # Never for a noun, for an answer that isn't one of the two, or for a language without pairs.
    assert "- aspect:" not in request_message("de", [("x", "")])
    assert spelled({"part_of_speech": "verb", "aspect": "imperfective"}, "x", "de").aspect == ""
    assert spelled({"part_of_speech": "noun", "aspect": "perfective"}, "x", "pl").aspect == ""
    assert spelled({"part_of_speech": "verb", "aspect": "both"}, "x", "pl").aspect == ""


def test_polish_key_forms_are_for_nouns_and_verbs_alike() -> None:
    forms: dict[str, Any] = {
        "form_genitive": "mężczyzny", "form_plural": "mężczyźni", "form_i": "mam", "form_you": "masz",
    }  # fmt: skip
    noun = got_fields(
        "pl", "ten mężczyzna", part_of_speech="noun", gender="m",
        pattern="Masculine personal, declined like a feminine noun in -a.", **forms,
    )  # fmt: skip
    assert noun["Gender"] == "m" and noun["KeyForms"] == (
        "pattern: Masculine personal, declined like a feminine noun in -a.<br>genitive: mężczyzny<br>plural: mężczyźni"
    )
    assert (
        got_fields("pl", "mieć", part_of_speech="verb", **forms)["KeyForms"]
        == "I: mam<br>you: masz"
    )
    assert "KeyForms" not in got_fields(
        "pl", "ale", part_of_speech="conjunction", pattern="x", **forms
    )


def test_a_greek_verb_gets_its_class_and_aorist_and_a_greek_noun_only_its_gender() -> None:
    el: dict[str, Any] = {"romanization": "x", "transliteration": "x"}
    verb = got_fields(
        "el", "αντιπαθώ", part_of_speech="verb", verb_class="active", form_past="αντιπάθησα", **el
    )
    assert verb["VerbClass"] == "active" and verb["KeyForms"] == "past: αντιπάθησα"
    noun = got_fields("el", "ο γραμματέας", part_of_speech="noun", gender="m", form_past="x", **el)
    assert noun["Gender"] == "m" and not {"KeyForms", "VerbClass"} & noun.keys()


def test_a_japanese_word_gets_its_kanji_in_hanzi() -> None:
    fields = got_fields(
        "ja", "服装", transliteration="ふくそう", hanzi="服(フク)clothing; 装(ソウ)adorn/dress"
    )
    assert fields["Hanzi"] == "服(フク)clothing; 装(ソウ)adorn/dress"


def test_languages_with_no_extras_get_only_the_common_fields() -> None:
    for language in ("en",):
        fields = got_fields(
            language, "x", part_of_speech="noun", gender="m", form_past="x", classifier="x"
        )
        assert set(fields) == {
            "Meaning", "Context", "Register", "Language", "GenerateReverse", "PartOfSpeech",
        }  # fmt: skip
        assert fields["Language"] == "english"


def test_toki_pona_words_are_written_like_english_ones_with_the_decks_language_name() -> None:
    # No romanization, no extra fields, and the Language field the owner's toki pona notes carry.
    fields = got_fields("tok", "jan", part_of_speech="noun", gender="m", classifier="x")
    assert fields["Language"] == "toki pona"
    assert set(fields) == {
        "Meaning", "Context", "ContextTranslation", "Register", "Language", "GenerateReverse",
        "PartOfSpeech",
    }  # fmt: skip
    message = request_message("tok", [("jan", "person")])
    assert "written in Toki Pona" in message and "1. jan (the learner's meaning: person)" in message


def test_a_spanish_or_norwegian_noun_gets_its_gender() -> None:
    assert got_fields("es", "agua", part_of_speech="noun", gender="f")["Gender"] == "f"
    assert got_fields("nb", "bil", part_of_speech="noun", gender="m")["Gender"] == "m"
    assert got_fields("nb", "hus", part_of_speech="noun", gender="n")["Gender"] == "n"


def test_every_extra_is_a_field_of_the_note_type_and_asked_for_in_its_language() -> None:
    from franki_reader.note_queue import EXTRAS

    fields = {
        "Gender", "Plural", "Genitive", "Classifier", "KeyForms", "VerbClass", "Auxiliary",
        "AspectPartner", "Hanzi",
    }  # fmt: skip
    for language, extras in EXTRAS.items():
        message = request_message(language, [("x", "")])
        for extra in extras:
            assert extra.field in fields and f"- {extra.key}: {extra.ask}" in message


def test_a_word_that_wasnt_asked_for_is_dropped() -> None:
    assert check(filled("autre"), {"ricane": ""}, "fr") is None
    assert check("ricane", {"ricane": ""}, "fr") is None


def test_the_sentence_needs_the_word_in_bold() -> None:
    assert check(filled("ricane", context="Il <b>ricane dans."), {"ricane": ""}, "fr") is None
    # No tags at all and the word isn't in the sentence: nothing to bold, so it fails.
    assert check(filled("ricane", context="Il rit dans son coin."), {"ricane": ""}, "fr") is None


def test_a_sentence_with_no_tags_gets_the_word_bolded_in_code() -> None:
    got = check(filled("ricane", context="Il ricane dans son coin."), {"ricane": ""}, "fr")
    assert got is not None and got[1]["Context"] == "Il <b>ricane</b> dans son coin."
    # Thai has no spaces, so the word is found inside the running text.
    thai = filled(
        "เป้า",
        context="เขายิงเป้าได้แม่น",
        romanization="khǎo ying bpâo dâi mâaen",
        transliteration="bpâo",
    )
    got = check(thai, {"เป้า": ""}, "th")
    assert got is not None and got[1]["Context"] == "เขายิง<b>เป้า</b>ได้แม่น"


def test_bolding_in_code_matches_whole_words_in_a_spaced_language() -> None:
    # "ricane" only appears inside "ricaner": that's a different word, so it isn't guessed at.
    asked = {"ricane": ""}
    assert check(filled("ricane", context="Il ricanerait dans son coin."), asked, "fr") is None
    # Claude's own tags are never moved.
    got = check(filled("ricane", context="Il ricane et <b>ricane</b>."), asked, "fr")
    assert got is not None and got[1]["Context"] == "Il ricane et <b>ricane</b>."


def test_other_markup_and_stray_characters_are_refused() -> None:
    asked = {"ricane": ""}
    assert check(filled("ricane", context="Il <i><b>ricane</b></i>."), asked, "fr") is None
    assert check(filled("ricane", translation="He <b>sniggers</b>."), asked, "fr") is None
    assert check(filled("ricane", translation="He sniggers | laughs."), asked, "fr") is None
    assert check(filled("ricane", translation="He sniggers — quietly."), asked, "fr") is None


def test_a_missing_field_fails_the_word() -> None:
    assert check(filled("ricane", translation=""), {"ricane": ""}, "fr") is None
    assert check(filled("ricane", meaning=""), {"ricane": ""}, "fr") is None
    # Unless the owner gave the meaning.
    assert check(filled("ricane", meaning=""), {"ricane": "sniggers"}, "fr") is not None


GREEK = {
    "context": "Ο δάσκαλος <b>φωνάζει</b>.",
    "romanization": "O dáskalos fonázei.",
    "transliteration": "fonázo",
}


def test_a_word_queued_in_an_inflected_form_gets_the_dictionary_forms_meaning() -> None:
    # Add to deck in a text sends the word as it stands in the line with its gloss there.
    asked = {"φωνάζει": "shouts", "byt": "to exist", "ricane": "sniggers"}

    def meaning(raw: dict[str, Any], language: Any) -> str:
        got = check(raw, asked, language)
        assert got is not None
        return got[1]["Meaning"]

    form = filled("φωνάζει", spelling="φωνάζω", meaning="to shout", **GREEK)
    assert meaning(form, "el") == "to shout"
    # With no meaning of Claude's, the one it came with is still better than none.
    assert meaning({**form, "meaning": ""}, "el") == "shouts"
    # A word typed the way it sounds was typed with the meaning the owner meant.
    typed = filled(
        "byt",
        spelling="быть",
        meaning="to be",
        context="Я хочу <b>быть</b> дома.",
        romanization="Ya khochu byt' doma.",
        transliteration="byt'",
    )
    assert meaning(typed, "ru") == "to exist"
    # And a word queued as its own dictionary form keeps the owner's meaning.
    assert meaning(filled("ricane"), "fr") == "sniggers"
    message = request_message("el", [("φωνάζει", "shouts")])
    assert "unless the entry is a form of the spelling" in message


def test_a_queued_form_is_saved_with_the_dictionary_forms_meaning() -> None:
    conn = store.connect(":memory:")
    store.add_queued(conn, "el", "Languages::Ελληνικά", [("φωνάζει", "shouts")], NOW)

    def answer(language: Any, asked: list[tuple[str, str]]) -> list[dict[str, Any]]:
        return [filled(e, spelling="φωνάζω", meaning="to shout", **GREEK) for e, _ in asked]

    assert run(conn, Writer(answer)) == 1
    (note,) = store.queued_notes(conn)
    assert (note.spelling, note.fields["Meaning"]) == ("φωνάζω", "to shout")


def test_romanized_languages_need_both_romanizations() -> None:
    asked = {"ขอบคุณ": ""}
    thai = filled("ขอบคุณ", romanization="khàawp-khun mâak", transliteration="khàawp-khun")
    got = check(thai, asked, "th")
    assert got is not None
    assert got[1]["ContextRomanized"] == "khàawp-khun mâak"
    assert got[1]["Transliteration"] == "khàawp-khun"
    assert check(filled("ขอบคุณ"), asked, "th") is None
    # Latin-letter languages never carry them, even if Claude wrote some.
    latin = check(filled("ricane", romanization="x", transliteration="y"), {"ricane": ""}, "fr")
    assert latin is not None and "ContextRomanized" not in latin[1]


def test_a_thai_draft_without_tones_or_outside_the_scheme_is_refused() -> None:
    asked = {"ภูเขา": ""}
    ok = {
        "romanization": "chiang-mài mii phuu-khǎo sǔung láe aa-gàat yen sà-baai",
        "transliteration": "phuu-khǎo",
    }
    assert checked(filled("ภูเขา", **ok), asked, "th")[0] is not None
    # What the queue used to save: no tone marks on the sentence.
    bare = {
        "romanization": "chiang mai mi phukhao sung lae akat yen sabai",
        "transliteration": "phukhao",
    }
    assert checked(filled("ภูเขา", **bare), asked, "th") == (
        None,
        "the romanization had no tone marks",
    )
    # Letters the scheme doesn't have (IPA's ŋ, an unaspirated p, t or k).
    ipa = {**ok, "romanization": "khǎo dtà-goon rîak phûean khâam thà-nǒoŋ"}
    assert checked(filled("ภูเขา", **ipa), asked, "th") == (
        None,
        "the romanization wasn't in the deck's scheme (\"nǒoŋ\")",
    )
    plain = {**ok, "transliteration": "pak-ka"}
    assert checked(filled("ภูเขา", **plain), asked, "th") == (
        None,
        'the romanization wasn\'t in the deck\'s scheme ("pak", "ka")',
    )
    # An initial ก is g even after a final k: the refusal names the syllable, and the scheme says so.
    cookie = {**ok, "romanization": "khúk-kíi", "transliteration": "khúk-kíi"}
    assert checked(filled("คุกกี้", **cookie), {"คุกกี้": ""}, "th") == (
        None,
        "the romanization wasn't in the deck's scheme (\"kíi\")",
    )
    assert "khúk-gíi" in request_message("th", [("คุกกี้", "")])


def test_a_thai_drafts_ipa_vowels_are_written_the_schemes_way() -> None:
    raw = filled("ครอบครัว", romanization="gɔ̂ khrɔ̂ɔp-khrua", transliteration="khrɔ̂ɔp-khrua")
    got, reason = checked(raw, {"ครอบครัว": ""}, "th")
    assert got is not None, reason
    assert got[1]["ContextRomanized"] == "gâw khrâawp-khrua"
    assert got[1]["Transliteration"] == "khrâawp-khrua"


def test_the_thai_request_gives_the_scheme_with_its_tones() -> None:
    message = request_message("th", [("ภูเขา", "")])
    assert "Tones: mid no mark, low à, falling â, high á, rising ǎ" in message
    assert "In romanization the Entry is spelled exactly as in transliteration" in message
    assert "Tones:" not in request_message("ru", [("дом", "")])


def test_a_japanese_word_gets_its_reading_in_kana_reading() -> None:
    asked = {"劇団": ""}
    got = check(filled("劇団", transliteration="げきだん", romanization="x"), asked, "ja")
    assert got is not None
    assert got[1]["KanaReading"] == "げきだん"
    assert "Transliteration" not in got[1] and "ContextRomanized" not in got[1]
    # Katakana is a reading too; kanji, Latin letters or none at all aren't.
    assert check(filled("劇団", transliteration="コーヒー"), asked, "ja") is not None
    assert check(filled("劇団", transliteration="げき団"), asked, "ja") is None
    assert check(filled("劇団", transliteration="gekidan"), asked, "ja") is None
    assert check(filled("劇団"), asked, "ja") is None
    assert "reading in hiragana" in request_message("ja", [("劇団", "")])


def test_the_request_lists_entries_with_the_owners_meanings() -> None:
    message = request_message("fr", [("ricane", ""), ("bouder", "to sulk")])
    assert "1. ricane\n" in message
    assert "2. bouder (the learner's meaning: to sulk)" in message


# ---- the passes ----


def run(conn: sqlite3.Connection, writer: Writer, now: datetime = NOW) -> int:
    return asyncio.run(fill_pending(conn, writer, lambda: now))


def test_waiting_words_become_ready_with_their_fields_and_share_the_cost() -> None:
    conn = conn_with(("ricane", ""), ("bouder", "to sulk"))
    writer = Writer()
    assert run(conn, writer) == 2
    assert len(writer.calls) == 1  # one call for the batch, not one a word
    a, b = store.queued_notes(conn)
    assert (a.state, a.fields["Meaning"]) == ("ready", "to snigger")
    assert (b.state, b.fields["Meaning"]) == ("ready", "to sulk")
    assert store.queue_spending(conn, NOW - timedelta(days=1)) == {"fr": (2, 2.0)}


def test_words_go_a_language_and_a_batch_at_a_time() -> None:
    conn = store.connect(":memory:")
    store.add_queued(conn, "fr", DECK, [(f"mot{i}", "") for i in range(BATCH + 1)], NOW)
    store.add_queued(conn, "pl", "Languages::Polski", [("odpuścić", "")], NOW)
    writer = Writer()
    assert run(conn, writer) == BATCH + 2
    assert [(lang, len(asked)) for lang, asked in writer.calls] == [
        ("fr", BATCH),
        ("fr", 1),
        ("pl", 1),
    ]


def test_a_man_a_woman_and_not_said_go_in_separate_calls() -> None:
    conn = store.connect(":memory:")
    store.add_queued(conn, "pl", "Languages::Polski", [("być", "")], NOW, "female")
    store.add_queued(conn, "pl", "Languages::Polski", [("iść", "")], NOW, "male")
    store.add_queued(conn, "pl", "Languages::Polski", [("mieć", "")], NOW, "female")
    store.add_queued(conn, "pl", "Languages::Polski", [("jeść", "")], NOW)
    writer = Writer()
    run(conn, writer)
    assert [
        (asked, who) for (_, asked), who in zip(writer.calls, writer.learners, strict=True)
    ] == [
        ([("być", ""), ("mieć", "")], "female"),
        ([("iść", "")], "male"),
        ([("jeść", "")], None),
    ]
    assert [n.learner for n in store.queued_notes(conn)] == ["female", "male", "female", None]


def test_the_card_prompt_says_whose_words_the_sentence_is_written_as() -> None:
    reply = json.dumps({"notes": []})

    def system(language: str, learner: str | None) -> str:
        fake = FakeClient(response("end_turn", reply))
        finish(claude_notes(fake)(language, [("x", "")], learner))  # type: ignore[arg-type]
        return str(fake.calls[0]["system"])

    assert "The learner is a man" in system("th", "male") and "ผม" in system("th", "male")
    assert "The learner is a woman" in system("th", "female")
    assert "ดิฉัน" in system("th", "female")
    # Thai with no choice made is written as a man's, as it was before the setting.
    assert "ผม" in system("th", None)
    assert "feminine forms" in system("fr", "female") and "ดิฉัน" not in system("fr", "female")
    assert "masculine forms" in system("pl", "male")
    assert "no form that changes with the speaker's gender" in system("ru", None)
    # A language whose forms don't change says nothing about it.
    assert "The learner is a" not in system("de", "female")
    assert "may be a man or a woman" not in system("de", None)


def test_the_same_word_queued_twice_is_asked_for_once() -> None:
    conn = conn_with(("ricane", ""), ("ricane", "sniggers"))
    writer = Writer()
    assert run(conn, writer) == 2
    assert len(writer.calls[0][1]) == 1
    first, second = store.queued_notes(conn)
    assert (first.fields["Meaning"], second.fields["Meaning"]) == ("to snigger", "sniggers")


def test_a_word_that_fails_the_checks_is_failed_with_a_reason_and_the_rest_are_kept() -> None:
    conn = conn_with(("ricane", ""), ("bouder", ""))
    writer = Writer(lambda lang, asked: [filled("ricane"), filled("bouder", context="Il boude.")])
    assert run(conn, writer) == 1
    ricane, bouder = store.queued_notes(conn)
    assert ricane.state == "ready"
    assert bouder.state == "failed" and "didn't pass the checks" in bouder.error
    assert "bold" in bouder.error


def thai_answer(entry: str, **over: Any) -> dict[str, Any]:
    base = {
        "meaning": "so, therefore",
        "context": f"เขาเหนื่อย<b>{entry}</b>นอน",
        "romanization": "khǎo nùeai <b>jueng</b> naawn",
        "transliteration": "jueng",
    }
    return filled(entry, **{**base, **over})


def test_a_word_refused_only_for_its_romanization_keeps_the_rest_as_a_draft() -> None:
    conn = conn_with(("จึง", ""), language="th")
    # Stray markup in the romanization, and a bolded copy of it that tripped the check before.
    bad = thai_answer("จึง", romanization="khǎo nùeai <i>jueng</i> naawn")
    assert check(bad, {"จึง": ""}, "th") is None
    assert run(conn, Writer(lambda lang, asked: [bad])) == 0
    (note,) = store.queued_notes(conn)
    assert (note.state, note.fields) == ("failed", {})
    assert note.draft is not None
    fields = note.draft["fields"]
    assert fields["Meaning"] == "so, therefore" and fields["Transliteration"] == "jueng"
    assert fields["ContextRomanized"] == "khǎo nùeai <i>jueng</i> naawn"
    # It waits for the owner instead of being asked again by itself.
    assert not retrying(note)
    writer = Writer()
    run(conn, writer, NOW + RETRY_AFTER * 5)
    assert writer.calls == []


def test_bold_tags_copied_into_the_romanization_are_taken_off_not_refused() -> None:
    got = check(thai_answer("จึง"), {"จึง": ""}, "th")
    assert got is not None
    assert got[1]["ContextRomanized"] == "khǎo nùeai jueng naawn"
    assert got[1]["Transliteration"] == "jueng"


def test_a_word_refused_for_anything_else_gets_no_draft() -> None:
    asked = {"จึง": ""}
    assert romanization_draft(thai_answer("จึง", meaning=""), asked, "th") is None
    assert romanization_draft(filled("ricane"), {"ricane": ""}, "fr") is None
    got = romanization_draft(thai_answer("จึง", transliteration=""), asked, "th")
    assert got is not None and got[1]["Transliteration"] == ""


def test_using_a_draft_makes_the_note_ready_and_trying_again_lets_it_go() -> None:
    conn = conn_with(("จึง", ""), language="th")
    bad = thai_answer("จึง", romanization="Khao jueng")
    run(conn, Writer(lambda lang, asked: [bad]))
    (note,) = store.queued_notes(conn)
    assert store.accept_draft(conn, note.id)
    (ready,) = store.queued_notes(conn)
    assert (ready.state, ready.draft, ready.error) == ("ready", None, "")
    assert ready.fields["ContextRomanized"] == "Khao jueng"
    assert not store.accept_draft(conn, note.id)  # nothing left to use
    # Trying again instead: the draft is let go and Claude writes it afresh.
    other = conn_with(("จึง", ""), language="th")
    run(other, Writer(lambda lang, asked: [bad]))
    (drafted,) = store.queued_notes(other)
    assert store.retry_queued(other, drafted.id)
    (waiting,) = store.queued_notes(other)
    assert (waiting.state, waiting.draft) == ("waiting", None)


def test_the_queue_shows_a_draft_for_use_or_a_retry() -> None:
    c = queue_client(Writer(lambda lang, asked: [thai_answer("จึง", romanization="Khao jueng")]))
    add(c, {"entry": "จึง"}, language="th")
    (item,) = items(c)
    assert (item["state"], item["retrying"]) == ("failed", False)
    assert item["draft"] == {"romanization": "Khao jueng", "transliteration": "jueng"}
    assert c.post(f"/api/note-queue/{item['id']}/use-draft", headers=AUTH).status_code == 200
    (ready,) = items(c)
    assert (ready["state"], ready["draft"]) == ("ready", None)
    assert ready["fields"]["ContextRomanized"] == "Khao jueng"
    assert c.post(f"/api/note-queue/{ready['id']}/use-draft", headers=AUTH).status_code == 404


def test_a_failed_call_fails_its_words_without_ending_the_pass() -> None:
    conn = conn_with(("ricane", ""))
    writer = Writer(fail="Claude didn't answer (APIError).")
    assert run(conn, writer) == 0
    (note,) = store.queued_notes(conn)
    assert (note.state, note.attempts, note.error) == (
        "failed",
        1,
        "Claude didn't answer (APIError).",
    )
    assert len(writer.calls) == 1  # not asked again within the same pass


def test_a_failed_word_waits_then_is_tried_again_up_to_the_limit() -> None:
    conn = conn_with(("ricane", ""))
    failing = Writer(fail="no")
    run(conn, failing)
    assert retrying(store.queued_notes(conn)[0])  # tries left: the app shows it as trying again
    run(conn, failing, NOW + RETRY_AFTER - timedelta(seconds=1))
    assert len(failing.calls) == 1  # still waiting
    later = NOW
    for _ in range(MAX_ATTEMPTS - 1):
        later += RETRY_AFTER
        run(conn, failing, later)
    assert len(failing.calls) == MAX_ATTEMPTS
    assert not retrying(store.queued_notes(conn)[0])  # out of tries: the owner has to ask
    run(conn, Writer(), later + RETRY_AFTER)  # out of tries: stays failed
    assert store.queued_notes(conn)[0].state == "failed"


def test_a_retry_after_failing_fills_the_word() -> None:
    conn = conn_with(("ricane", ""))
    run(conn, Writer(fail="no"))
    assert run(conn, Writer(), NOW + RETRY_AFTER) == 1
    assert store.queued_notes(conn)[0].state == "ready"


def test_a_failed_call_claude_answered_shares_its_cost_among_its_words() -> None:
    conn = conn_with(("ricane", ""), ("bouder", ""))
    run(conn, Writer(fail="Claude didn't write these (refusal).", billed=COST))
    assert [n.state for n in store.queued_notes(conn)] == ["failed", "failed"]
    assert store.queue_spending(conn, NOW - timedelta(days=1)) == {"fr": (2, 2.0)}
    # The retry's cost adds to it, and the words are filled.
    assert run(conn, Writer(), NOW + RETRY_AFTER) == 2
    assert store.queue_spending(conn, NOW - timedelta(days=1)) == {"fr": (2, 4.0)}


def test_a_word_taken_off_the_queue_keeps_what_filling_it_cost() -> None:
    conn = conn_with(("ricane", ""), ("bouder", ""))
    run(conn, Writer())
    saved, _ = store.queued_notes(conn)
    assert store.delete_queued(conn, saved.id)
    assert store.queue_spending(conn, NOW - timedelta(days=1)) == {"fr": (2, 2.0)}


def test_a_word_removed_while_it_was_filled_keeps_the_cost_of_its_turn() -> None:
    conn = conn_with(("ricane", ""), ("bouder", ""))

    class RemovesOne(Writer):
        async def __call__(
            self,
            language: Any,
            asked: list[tuple[str, str]],
            learner: str | None = None,
            wanikani: frozenset[str] = frozenset(),
        ) -> Any:
            store.delete_queued(conn, store.queued_notes(conn)[0].id)  # removed mid-call
            return await super().__call__(language, asked, learner, wanikani)

    run(conn, RemovesOne())
    assert len(store.queued_notes(conn)) == 1
    assert store.queue_spending(conn, NOW - timedelta(days=1)) == {"fr": (2, 2.0)}


def test_a_call_claude_never_answered_costs_nothing() -> None:
    conn = conn_with(("ricane", ""))
    run(conn, Writer(fail="Claude didn't answer (APIError)."))
    assert store.queue_spending(conn, NOW - timedelta(days=1)) == {"fr": (1, 0.0)}


@pytest.mark.parametrize(
    ("stop_reason", "text"),
    [("refusal", None), ("max_tokens", '{"notes"'), ("end_turn", None), ("end_turn", "not json")],
)
def test_claude_notes_keeps_the_usage_of_an_answer_it_cant_use(
    stop_reason: str, text: str | None
) -> None:
    write = claude_notes(FakeClient(response(stop_reason, text)))  # type: ignore[arg-type]
    with pytest.raises(FillFailed) as failed:
        finish(write("fr", [("ricane", "")], "male"))
    assert failed.value.usage.output_tokens == 900  # the call is still paid for


def test_a_ready_word_is_not_asked_for_again() -> None:
    conn = conn_with(("ricane", ""))
    run(conn, Writer())
    writer = Writer()
    assert run(conn, writer, NOW + timedelta(days=1)) == 0
    assert writer.calls == []


# ---- the endpoints ----


def queue_client(writer: Writer | None) -> TestClient:
    conn = store.connect(":memory:")
    now = [NOW]
    engine = Engine(conn, None, None, lambda: now[0], random.Random(1))
    c = started(create_app(engine, "open sesame", write_notes=writer))
    c.conn = conn  # type: ignore[attr-defined]
    c.now = now  # type: ignore[attr-defined]
    return c


def add(c: TestClient, *entries: dict[str, str], language: str = "fr") -> Any:
    return c.post(
        "/api/note-queue",
        headers=AUTH,
        json={"language": language, "deck": DECK, "entries": list(entries)},
    )


def items(c: TestClient) -> list[dict[str, Any]]:
    return c.get("/api/note-queue", headers=AUTH).json()["items"]  # type: ignore[no-any-return]


def test_queueing_a_word_returns_it_waiting_and_the_next_ask_has_it_ready() -> None:
    c = queue_client(Writer())
    r = add(c, {"entry": "ricane"}, {"entry": "bouder", "meaning": "to sulk"})
    assert r.status_code == 202
    assert [(i["entry"], i["state"]) for i in r.json()["items"]] == [
        ("ricane", "waiting"),
        ("bouder", "waiting"),
    ]
    got = items(c)
    assert [i["state"] for i in got] == ["ready", "ready"]
    assert got[0]["deck"] == DECK
    assert got[0]["fields"]["Context"] == "Il <b>ricane</b> dans son coin."
    assert got[1]["fields"]["Meaning"] == "to sulk"


def test_a_word_heard_in_a_text_keeps_its_line_as_source_and_says_where_its_clip_is() -> None:
    c = queue_client(Writer())
    source = "Il <b>ricane</b> encore.<br>He sniggers again.<br>Le Podcast: Épisode 3"
    where = {"source": source, "text_id": 7, "line": 2, "tag": "source::le-podcast"}
    heard = {"entry": "ricane", "heard": where}
    video = {"entry": "bouder", "heard": {"source": "Il boude.<br>Une vidéo", "text_id": 9}}
    assert add(c, heard, video, {"entry": "hibou"}).status_code == 202  # type: ignore[arg-type]
    got = items(c)
    assert got[0]["heard"] == where
    assert got[0]["fields"]["Source"] == source
    # No line, no clip: the source is kept on its own.
    assert got[1]["heard"] == {
        "source": "Il boude.<br>Une vidéo",
        "text_id": None,
        "line": None,
        "tag": "",
    }
    assert got[2]["heard"] is None and "Source" not in got[2]["fields"]


def test_entries_are_trimmed_and_repeats_in_one_request_are_dropped() -> None:
    c = queue_client(Writer())
    r = add(c, {"entry": "  ricane  "}, {"entry": "ricane"}, {"entry": "   "})
    assert [i["entry"] for i in r.json()["items"]] == ["ricane"]


def test_the_speaker_decides_whose_words_a_queued_word_is_written_as() -> None:
    c = queue_client(Writer())
    for body in (
        {"language": "th", "particle": "kha", "entries": [{"entry": "ไป"}]},
        {"language": "th", "particle": "khrap", "entries": [{"entry": "กิน"}]},
        {"language": "th", "entries": [{"entry": "นอน"}]},
        # `speaker` wins over an older app's `particle`.
        {"language": "th", "speaker": "masculine", "particle": "kha", "entries": [{"entry": "ดู"}]},
        {"language": "pl", "speaker": "feminine", "entries": [{"entry": "być"}]},
        # The particle is Thai's alone: it says nothing about a French word.
        {"language": "fr", "particle": "kha", "entries": [{"entry": "ricane"}]},
    ):
        assert (
            c.post("/api/note-queue", headers=AUTH, json={"deck": DECK, **body}).status_code == 202
        )
    assert [n.learner for n in store.queued_notes(c.conn)] == [  # type: ignore[attr-defined]
        "female",
        "male",
        None,
        "male",
        "female",
        None,
    ]


def test_nothing_to_queue_is_refused() -> None:
    c = queue_client(Writer())
    assert add(c, {"entry": "   "}).status_code == 422
    assert add(c).status_code == 422


def test_without_claude_the_queue_refuses_with_the_reason() -> None:
    c = queue_client(None)
    r = add(c, {"entry": "ricane"})
    assert r.status_code == 503 and "isn't set up" in r.json()["detail"]
    assert c.get("/api/note-queue", headers=AUTH).json() == {"available": False, "items": []}


def test_a_word_that_failed_can_be_retried_and_a_missing_one_is_a_404() -> None:
    c = queue_client(Writer(fail="Claude didn't answer."))
    add(c, {"entry": "ricane"})
    (failed,) = items(c)
    assert (failed["state"], failed["error"]) == ("failed", "Claude didn't answer.")
    c.post(f"/api/note-queue/{failed['id']}/retry", headers=AUTH)
    assert c.post("/api/note-queue/999/retry", headers=AUTH).status_code == 404


def test_a_word_comes_off_the_queue_and_removing_it_twice_is_fine() -> None:
    c = queue_client(Writer())
    add(c, {"entry": "ricane"})
    (note,) = items(c)
    assert c.delete(f"/api/note-queue/{note['id']}", headers=AUTH).status_code == 204
    assert c.delete(f"/api/note-queue/{note['id']}", headers=AUTH).status_code == 204
    assert items(c) == []


def test_a_restart_with_words_still_waiting_fills_them_on_the_next_ask() -> None:
    c = queue_client(Writer())
    store.add_queued(c.conn, "fr", DECK, [("ricane", "")], NOW)  # type: ignore[attr-defined]
    assert items(c)[0]["state"] == "waiting"  # this ask starts the pass
    assert items(c)[0]["state"] == "ready"


def test_the_queue_needs_the_passphrase() -> None:
    c = queue_client(Writer())
    assert c.get("/api/note-queue").status_code in (401, 403)
    assert c.post("/api/note-queue", json={}).status_code in (401, 403)
    assert c.delete("/api/note-queue/1").status_code in (401, 403)


def test_the_costs_report_the_queue() -> None:
    c = queue_client(Writer())
    add(c, {"entry": "ricane"}, {"entry": "bouder"})
    items(c)
    block = c.get("/api/costs", headers=AUTH).json()["note_queue"]
    assert block["notes"] == 2 and block["cost_usd"] == 2.0
    assert block["languages"] == [{"language": "fr", "name": "French", "notes": 2, "cost_usd": 2.0}]


def test_the_costs_report_a_failed_call_on_the_queue() -> None:
    c = queue_client(Writer(fail="Claude didn't write these (max_tokens).", billed=COST))
    add(c, {"entry": "ricane"})
    assert items(c)[0]["state"] == "failed"
    block = c.get("/api/costs", headers=AUTH).json()["note_queue"]
    assert block["notes"] == 1 and block["cost_usd"] == 2.0


def test_a_word_sent_twice_is_queued_once() -> None:
    conn = store.connect(":memory:")
    first = store.add_queued(conn, "fr", DECK, [("ricaner", ""), ("le hibou", "owl")], NOW)
    again = store.add_queued(conn, "fr", DECK, [("le hibou", "owl"), ("la chouette", "")], NOW)
    assert again[0] == first[1]
    assert [q.entry for q in store.queued_notes(conn)] == ["ricaner", "le hibou", "la chouette"]
    # The same word for another deck is another word.
    store.add_queued(conn, "fr", "Languages::Other", [("ricaner", "")], NOW)
    assert len(store.queued_notes(conn)) == 4


# ---- a word typed the way it sounds ----


def test_a_spelling_that_differs_from_the_entry_is_kept_and_one_that_doesnt_is_empty() -> None:
    assert spelled({"spelling": "торговаться"}, "torgovatsya", "ru") == Spelled("торговаться", [])
    assert spelled({"spelling": "ricane"}, "ricane", "ru") == Spelled("", [])
    # Missing or unusable: the entry as typed stands.
    assert spelled({}, "ricane", "ru") == Spelled("", [])
    assert spelled({"spelling": "a | b"}, "ricane", "ru") == Spelled("", [])
    assert spelled({"spelling": "<i>x</i>"}, "ricane", "ru") == Spelled("", [])


def test_alternatives_are_checked_without_repeats_and_capped() -> None:
    raw = {
        "spelling": "быть",
        "alternatives": [
            {"spelling": "бить", "meaning": "to beat"},
            {"spelling": "бить", "meaning": "to hit"},  # a repeat
            {"spelling": "быть", "meaning": "to be"},  # the spelling itself
            {"spelling": "bit", "meaning": "the entry"},  # the entry as typed
            {"spelling": "вить", "meaning": ""},  # no meaning to show
            {"spelling": "пить", "meaning": "to drink"},
            "not an object",
            {"spelling": "бит", "meaning": "a bit (computing)"},
            {"spelling": "быт", "meaning": "everyday life"},
        ],
    }
    got = spelled(raw, "bit", "ru")
    assert got.spelling == "быть"
    assert got.alternatives == [
        {"spelling": "бить", "meaning": "to beat"},
        {"spelling": "пить", "meaning": "to drink"},
        {"spelling": "бит", "meaning": "a bit (computing)"},
    ]
    assert len(got.alternatives) == MAX_ALTERNATIVES


def test_the_request_asks_for_the_spelling_and_the_other_words_it_could_be() -> None:
    message = request_message("ru", [("torgovatsya", "")])
    assert "- spelling:" in message
    assert "- alternatives:" in message
    assert "the spelling alone in Latin letters" in message


def test_the_request_asks_for_the_word_in_its_dictionary_form() -> None:
    # A Greek verb is noted in the first person singular of the present, not the form typed or met.
    greek = request_message("el", [("ταξιδέψουμε", "travel")])
    assert "dictionary form: a verb in the first person singular of the present" in greek
    assert "ταξιδεύω, not ταξιδέψουμε" in greek
    assert "a verb in the infinitive (hablar" in request_message("es", [("hablé", "")])
    # A language that doesn't inflect still asks for the dictionary form, with no rules to follow.
    thai = request_message("th", [("วิ่ง", "")])
    assert "its dictionary form." in thai


def test_a_filled_word_keeps_its_spelling_and_alternatives_unless_the_owner_gave_a_meaning() -> (
    None
):
    conn = store.connect(":memory:")
    store.add_queued(conn, "ru", "Languages::Русский", [("bit", ""), ("byt", "to be")], NOW)

    def answer(language: Any, asked: list[tuple[str, str]]) -> list[dict[str, Any]]:
        return [
            filled(
                e,
                spelling="быть",
                alternatives=[{"spelling": "бить", "meaning": "to beat"}],
                context="Я хочу <b>быть</b> дома.",
                romanization="Ya khochu byt' doma.",
                transliteration="byt'",
            )
            for e, _ in asked
        ]

    assert run(conn, Writer(answer)) == 2
    a, b = store.queued_notes(conn)
    assert (a.spelling, a.alternatives) == ("быть", [{"spelling": "бить", "meaning": "to beat"}])
    # "to be" says which word was meant, so there's nothing to choose.
    assert (b.spelling, b.alternatives) == ("быть", [])


def test_the_queue_endpoint_shows_a_ready_words_spelling_and_alternatives() -> None:
    def answer(language: Any, asked: list[tuple[str, str]]) -> list[dict[str, Any]]:
        return [
            filled(
                e, spelling="ricanait", alternatives=[{"spelling": "riait", "meaning": "laughed"}]
            )
            for e, _ in asked
        ]

    c = queue_client(Writer(answer))
    with c:
        add(c, {"entry": "ricane"})
        got = items(c)
    assert (got[0]["state"], got[0]["spelling"], got[0]["alternatives"]) == (
        "ready",
        "ricanait",
        [{"spelling": "riait", "meaning": "laughed"}],
    )


def test_a_nouns_or_verbs_category_is_kept_for_the_app_to_tag_and_nothing_else_is() -> None:
    conn = store.connect(":memory:")
    store.add_queued(
        conn,
        "fr",
        "Languages::Français",
        [
            ("a", ""),
            ("b", ""),
            ("c", ""),
            ("d", ""),
            ("e", ""),
            ("f", ""),
            ("g", ""),
            ("h", ""),
            ("i", ""),
        ],
        NOW,
    )
    said = {
        "a": filled("a", part_of_speech="noun", category="place"),
        # Not one of the categories, a part of speech no frame takes, or no answer: left empty, not repaired.
        "b": filled("b", part_of_speech="noun", category="building"),
        "c": filled("c", part_of_speech="adjective", category="thing"),
        "d": filled("d", part_of_speech="verb", category="Action"),
        "e": filled("e", part_of_speech="noun", category="none"),
        # An adjective can be a quality or a feeling, and only those; a noun or a verb cannot be either.
        "f": filled("f", part_of_speech="adjective", category="quality"),
        "g": filled("g", part_of_speech="noun", category="quality"),
        "h": filled("h", part_of_speech="adjective", category="feeling"),
        "i": filled("i", part_of_speech="verb", category="feeling"),
    }

    def answer(language: Any, asked: list[tuple[str, str]]) -> list[dict[str, Any]]:
        return [said[e] for e, _ in asked]

    assert run(conn, Writer(answer)) == 9
    assert [n.category for n in store.queued_notes(conn)] == [
        "place",
        "",
        "",
        "action",
        "none",
        "quality",
        "",
        "feeling",
        "",
    ]


def test_the_category_is_asked_for_in_the_schema_and_the_queue_endpoint_shows_it() -> None:
    item = SCHEMA["properties"]["notes"]["items"]
    assert item["properties"]["category"]["enum"] == list(CATEGORIES)
    assert "category" in item["required"]
    assert CATEGORIES == (
        "place",
        "thing",
        "food",
        "activity",
        "action",
        "person",
        "quality",
        "time",
        "task",
        "feeling",
        "none",
    )

    def answer(language: Any, asked: list[tuple[str, str]]) -> list[dict[str, Any]]:
        return [filled(e, part_of_speech="noun", category="food") for e, _ in asked]

    c = queue_client(Writer(answer))
    with c:
        add(c, {"entry": "ricane"})
        got = items(c)
    assert got[0]["category"] == "food"


def test_a_queue_from_before_spellings_gets_the_columns(tmp_path: Any) -> None:
    path = tmp_path / "reader.db"
    old = sqlite3.connect(path)
    old.execute(
        "CREATE TABLE note_queue (id INTEGER PRIMARY KEY, language TEXT NOT NULL, deck TEXT NOT NULL,"
        " entry TEXT NOT NULL, meaning TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'waiting',"
        " fields TEXT NOT NULL DEFAULT '{}', error TEXT NOT NULL DEFAULT '', attempts INTEGER NOT NULL"
        " DEFAULT 0, created_at TEXT NOT NULL, tried_at TEXT, cost_usd REAL NOT NULL DEFAULT 0)"
    )
    old.execute(
        "INSERT INTO note_queue (language, deck, entry, created_at) VALUES ('fr', ?, 'ricane', ?)",
        (DECK, NOW.isoformat()),
    )
    old.commit()
    old.close()
    (word,) = store.queued_notes(store.connect(path))
    assert (word.entry, word.spelling, word.alternatives) == ("ricane", "", [])


def test_a_failed_word_with_tries_left_is_marked_retrying_until_they_run_out() -> None:
    c = queue_client(Writer(fail="Claude didn't answer (APIError)."))
    add(c, {"entry": "ricane"})
    (first,) = items(c)
    assert (first["state"], first["retrying"]) == ("failed", True)
    store.save_queue_result(c.conn, first["id"], "fr", None, "no", NOW, 0.0)  # type: ignore[attr-defined]
    for _ in range(MAX_ATTEMPTS):
        store.save_queue_result(c.conn, first["id"], "fr", None, "no", NOW, 0.0)  # type: ignore[attr-defined]
    assert items(c)[0]["retrying"] is False


# ---- words handed off from WaniKani ----

GIVEN = {
    "Meaning": "boxed lunch; bento",
    "KanaReading": "べんとう",
    "Context": "<b>弁当</b>を持ってきた。",
    "ContextTranslation": "I brought a boxed lunch.",
    "Audio": "[sound:wanikani-2830-1.mp3]",
}


def japanese(entry: str, **over: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "context": f"毎日<b>{entry}</b>を食べる。",
        "transliteration": "べんとう",
        "say": "yes",
        "hear": "yes",
    }
    return filled(entry, **{**base, **over})


def test_only_a_wanikani_word_is_asked_whether_its_worth_a_card() -> None:
    plain = request_message("ja", [("弁当", "")])
    assert "- keep:" not in plain and "from WaniKani" not in plain
    message = request_message("ja", [("弁当", "boxed lunch"), ("自炊", "")], frozenset({"弁当"}))
    assert "- keep:" in message and "- keep_reason:" in message
    assert "1. 弁当 (the learner's meaning: boxed lunch) (from WaniKani)" in message
    assert "2. 自炊\n" in message + "\n" and "2. 自炊 (from WaniKani)" not in message


def test_a_wanikani_word_needs_a_verdict_and_another_word_doesnt() -> None:
    asked = {"弁当": ""}
    wk = frozenset({"弁当"})
    assert checked(japanese("弁当"), asked, "ja", wk) == (
        None,
        "it didn't say whether the word is worth a card",
    )
    assert check(japanese("弁当", keep="maybe"), asked, "ja", wk) is None
    assert check(japanese("弁当", keep="kanji"), asked, "ja", wk) is not None
    assert check(japanese("弁当"), asked, "ja") is not None
    assert keep_of({"keep": "No", "keep_reason": "Just 一億 and 円."}) == (
        "no",
        "Just 一億 and 円.",
    )
    assert keep_of({"keep": "word", "keep_reason": "x" * 400}) == ("word", "")


def wanikani_queue(*entries: tuple[str, dict[str, str]]) -> sqlite3.Connection:
    conn = store.connect(":memory:")
    store.add_queued(
        conn,
        "ja",
        "日本語",
        [(e, given.get("Meaning", "")) for e, given in entries],
        NOW,
        wanikani=[store.QueuedWaniKani(2830 + i, given) for i, (_, given) in enumerate(entries)],
    )
    return conn


def test_wanikanis_fields_win_and_the_verdict_decides_the_cards() -> None:
    conn = wanikani_queue(("弁当", GIVEN), ("伯爵", {}), ("一億円", {}))
    verdicts = {
        "弁当": ("word", "An everyday word."),
        "伯爵": ("kanji", "Rare, but the clearest word for 伯."),
        "一億円": ("no", "Just 一億 and 円."),
    }
    writer = Writer(
        lambda language, asked: [
            japanese(e, keep=verdicts[e][0], keep_reason=verdicts[e][1]) for e, _ in asked
        ]
    )
    assert run(conn, writer) == 3
    assert writer.wanikani == [frozenset(verdicts)]
    bento, count, oku = store.queued_notes(conn)
    assert bento.wanikani == store.QueuedWaniKani(2830, GIVEN)
    assert {k: bento.fields[k] for k in GIVEN} == GIVEN  # WaniKani's, not Claude's
    assert bento.fields["GenerateReverse"] == bento.fields["GenerateAudioCard"] == "y"
    assert (bento.keep, bento.keep_reason) == verdicts["弁当"]
    # Kept for its kanji, or not worth keeping: the front card alone, if it's kept at all.
    for note in (count, oku):
        assert "GenerateReverse" not in note.fields and "GenerateAudioCard" not in note.fields
        assert (note.keep, note.keep_reason) == verdicts[note.entry]


def test_a_verdict_on_a_word_not_from_wanikani_is_ignored() -> None:
    conn = conn_with(("自炊", ""), language="ja")
    run(conn, Writer(lambda language, asked: [japanese(e, keep="no") for e, _ in asked]))
    (note,) = store.queued_notes(conn)
    assert (note.state, note.keep, note.wanikani) == ("ready", "", None)
    assert note.fields["GenerateReverse"] == "y"


def test_a_wanikani_word_already_queued_as_a_typed_one_takes_its_row_over() -> None:
    conn = store.connect(":memory:")
    (typed,) = store.add_queued(conn, "ja", "日本語", [("弁当", "")], NOW)
    again = store.add_queued(
        conn, "ja", "日本語", [("弁当", "")], NOW, wanikani=[store.QueuedWaniKani(2830)]
    )
    assert again == [typed]
    (note,) = store.queued_notes(conn)
    assert note.wanikani == store.QueuedWaniKani(2830)


def test_the_queue_takes_a_wanikani_word_and_refuses_a_field_wanikani_doesnt_give() -> None:
    c = queue_client(Writer(lambda language, asked: [japanese(e, keep="word") for e, _ in asked]))
    body = {"language": "ja", "deck": "日本語"}
    word = {
        "entry": "弁当",
        "meaning": "boxed lunch",
        "wanikani": {"subject_id": 2830, "given": GIVEN},
    }
    assert (
        c.post("/api/note-queue", headers=AUTH, json={**body, "entries": [word]}).status_code == 202
    )
    (got,) = items(c)
    assert (got["wanikani_id"], got["keep"], got["fields"]["Audio"]) == (
        2830,
        "word",
        GIVEN["Audio"],
    )
    bad = {**word, "wanikani": {"subject_id": 2830, "given": {"GenerateReverse": "y"}}}
    r = c.post("/api/note-queue", headers=AUTH, json={**body, "entries": [bad]})
    assert r.status_code == 422 and "GenerateReverse" in r.json()["detail"]


def test_a_wanikani_words_ipa_follows_its_main_reading_not_a_guess() -> None:
    four = {**GIVEN, "KanaReading": "よっか、よんにち"}
    conn = wanikani_queue(("四日", four), ("ホテル", {"Meaning": "hotel"}))
    # Claude guesses the counter-day wrong; WaniKani's reading wins, and the IPA follows it.
    readings = {"四日": "よんにち", "ホテル": "ほてる"}
    writer = Writer(
        lambda language, asked: [
            japanese(e, keep="word", transliteration=readings[e]) for e, _ in asked
        ]
    )
    run(conn, writer)
    day, hotel = store.queued_notes(conn)
    assert (day.fields["KanaReading"], day.fields["Pronunciation"]) == (
        "よっか、よんにち",
        "/jokka/",
    )
    # A word written in kana has no reading from WaniKani, and is read as written.
    assert hotel.fields["Pronunciation"] == "/hoteɾɯ/"
