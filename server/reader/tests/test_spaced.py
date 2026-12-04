"""Spaced languages (every one but Thai): parsing, the checker, stretch words and rendering. Spanish
is tested most, as it was first; the deck entries are real ones from each deck (mostly advanced
words; everyday ones come from the common-words list)."""

import asyncio
import random
from typing import Any

import pytest
from fake_anki import FakeDeck, card, note

from franki_reader import store
from franki_reader.coverage import check, parse_line
from franki_reader.difficulty import Difficulty
from franki_reader.engine import Engine
from franki_reader.generator import Line, TextRequest, generate
from franki_reader.languages import LANGUAGES, SPEAKING_LANGUAGES
from franki_reader.lexicon import Entry, lexicon_from
from franki_reader.reader import render
from franki_reader.spaced import SpacedLexicon, common_words
from franki_reader.store import StoredText
from franki_reader.tts import Spoken

ENTRIES = [
    Entry(1, "el blindaje", "armor plating / shielding", "mature"),
    Entry(2, "mantener a raya", "to keep at bay / to keep in check", "young", reviewed=True),
    Entry(3, "a quemarropa", "point-blank", "mature"),
    Entry(4, "cerciorarse", "to make sure", "mature"),
    Entry(5, "diezmar", "to decimate", "young"),
    Entry(6, "la ojiva", "warhead", "mature"),
    Entry(7, "el enjambre", "swarm", "unreviewed"),
]
LEXICON = lexicon_from(ENTRIES, "es")


def statuses(text: str) -> dict[str, str]:
    return {t: LEXICON.status(t) for t in LEXICON.segment(text) if any(c.isalnum() for c in t)}


# ==== Parsing a model line ====


def test_bars_become_spaces_and_punctuation_stays_on_its_word() -> None:
    assert parse_line("¿Qué|quieres|*tomar*?", spaced=True) == ("¿Qué quieres tomar?", ["tomar"])
    assert parse_line("¡Hola|,|amigo|!", spaced=True)[0] == "¡Hola, amigo!"
    assert parse_line("¿|Vienes|?", spaced=True)[0] == "¿Vienes?"


def test_a_stretch_phrase_keeps_its_spaces() -> None:
    _, stretch = parse_line("Lo|*mantuvimos|a|raya*.", spaced=True)
    assert stretch == ["mantuvimos a raya"]


def test_thai_lines_are_parsed_as_before() -> None:
    assert parse_line("ฉัน|ต้องการ|*น้ำ*") == ("ฉันต้องการน้ำ", ["น้ำ"])


# ==== What counts as known ====


def test_common_words_count_as_known_in_any_form() -> None:
    assert "de" in common_words("es") and len(common_words("es")) == 10_000
    assert set(statuses("Hablaríamos con los niños mañana.").values()) == {"known"}


def test_deck_words_count_in_any_form_and_without_their_article() -> None:
    assert statuses("Las ojivas diezmaron la ciudad.") == {
        "Las": "known",
        "ojivas": "known",
        "diezmaron": "known",
        "la": "known",
        "ciudad": "known",
    }
    assert LEXICON.entry_of("ojivas") == "la ojiva"
    assert LEXICON.entry_of("blindaje") == "el blindaje"


def test_a_reflexive_verb_matches_its_forms_and_joined_pronouns_come_off() -> None:
    assert LEXICON.entry_of("cercioramos") == "cerciorarse"
    assert LEXICON.entry_of("cerciorándonos") == "cerciorarse"
    assert LEXICON.status("dámelo") == "known"  # dar, under me and lo


def test_a_pronoun_comes_off_a_verb_form_that_takes_one_only() -> None:
    deck = SpacedLexicon(
        "es", ["tomar", "ver", "estar", "correr", "poner", "dar", "ir", "te", "la"]
    )
    for word in ["tomarte", "tomándote", "verla", "ponlo", "dale", "irse"]:
        assert deck.status(word) == "known", word
    # Words that only end like a pronoun keep it: tomate isn't toma + te, nor estante estan + te.
    for word in ["tomate", "estante", "corrales", "tela", "vasos"]:
        assert deck.status(word) == "unknown", word


def test_a_rare_word_outside_the_deck_is_unknown() -> None:
    assert LEXICON.status("ornitorrinco") == "unknown"


def test_an_unreviewed_deck_word_is_not_known() -> None:
    assert LEXICON.status("enjambre") == "unknown"


def test_a_deck_phrase_is_one_token_even_inflected() -> None:
    pieces = LEXICON.segment("Los mantuvimos a raya, a quemarropa.")
    assert "mantuvimos a raya" in pieces
    assert "a quemarropa" in pieces
    assert LEXICON.entry_of("mantuvimos a raya") == "mantener a raya"
    assert LEXICON.status("mantuvimos a raya") == "known"


def test_a_rare_word_only_inside_a_deck_phrase_is_partial() -> None:
    assert LEXICON.status("quemarropa") == "partial"


def test_coverage_counts_a_phrase_once_and_flags_rare_words() -> None:
    coverage = check(["Los|mantuvimos|a|raya|con|un|ornitorrinco."], LEXICON)
    assert [t.text for t in coverage.tokens] == [
        "Los",
        "mantuvimos a raya",
        "con",
        "un",
        "ornitorrinco",
    ]
    assert coverage.words("unknown") == ["ornitorrinco"]
    assert coverage.ratio == 0.8


# ==== Stretch words ====


class Model:
    def __init__(self, *drafts: dict[str, Any]) -> None:
        self.drafts = list(drafts)

    async def __call__(self, messages: Any) -> Any:
        from franki_reader.generator import Usage

        return self.drafts.pop(0), [], Usage(1, 1, 0, 0)


def draft(*lines: str) -> dict[str, Any]:
    return {
        "title": "La noche",
        "roles": {"A": "Soldado", "B": "Capitán"},
        "genders": {"A": "male", "B": "female"},
        "lines": [
            {"speaker": "AB"[i % 2], "text": t, "english": "..."} for i, t in enumerate(lines)
        ],
        "glosses": [],
    }


def test_an_inflected_stretch_phrase_counts_as_the_entry_it_is_a_form_of() -> None:
    good = draft(
        "¿Lograron|*mantener|a|raya*|al|enemigo?",
        "Sí,|lo|*mantuvimos|a|raya*|toda|la|noche.",
    )
    request = TextRequest("guard duty", (ENTRIES[1], ENTRIES[4]), choose=1, language="es")
    result = asyncio.run(generate(Model(good), LEXICON, request))
    assert result.passed and result.floor_met
    assert result.stretch == ("mantener a raya",)
    assert result.glosses["mantener a raya"] == "to keep at bay / to keep in check"


# ==== Rendering ====


def test_a_spanish_text_renders_with_spaces_deck_flags_and_glosses_from_the_entry() -> None:
    text = StoredText(
        1,
        1,
        "t",
        (Line("A", "Las|*ojivas*|diezmaron|la|ciudad.", "..."),),
        {},
        ("la ojiva",),
        1.0,
        language="es",
    )
    out = render(text, LEXICON, {e.text: e.meaning for e in ENTRIES})
    words = out["lines"][0]["words"]
    assert "".join(w["text"] for w in words) == "Las ojivas diezmaron la ciudad."
    ojivas = next(w for w in words if w["text"] == "ojivas")
    assert ojivas == {
        "text": "ojivas",
        "status": "known",
        "gloss": "warhead",
        "parts": None,
        "lemma": "la ojiva",
        "translit": None,
        "ipa": None,
        "ipa_source": None,
        "stretch": True,
        "deck": True,
        "wanikani": False,
        "kanji": None,
        "rank": None,
        "grammar": None,
        "form": None,
        "contraction": None,
        "register": "",
    }
    ciudad = next(w for w in words if w["text"] == "ciudad")
    assert ciudad["deck"] is False and ciudad["status"] == "known"
    assert out["language"] == "es"


def test_a_reflexive_practice_word_also_marks_its_pronoun() -> None:
    text = StoredText(
        1,
        1,
        "t",
        (Line("A", "Diego|se|*cerciora*|y|se|va.", "..."),),
        {},
        ("cerciorarse",),
        1.0,
        language="es",
    )
    words = render(text, LEXICON, {})["lines"][0]["words"]
    marked = [w["text"] for w in words if w["stretch"]]
    # The "se" right before the verb, not the one before "va".
    assert marked == ["se", "cerciora"]
    assert [w["text"] for w in words if w["text"] == "se"] == ["se", "se"]


def test_a_pronoun_is_not_marked_for_a_practice_word_that_isnt_reflexive() -> None:
    text = StoredText(
        1,
        1,
        "t",
        (Line("A", "Ella|se|*diezma*.", "..."),),
        {},
        ("diezmar",),
        1.0,
        language="es",
    )
    words = render(text, LEXICON, {})["lines"][0]["words"]
    assert [w["text"] for w in words if w["stretch"]] == ["diezma"]


# ==== Snapshot, storage and the engine ====


def test_the_spanish_snapshot_reads_the_spanish_deck() -> None:
    from datetime import datetime

    conn = store.connect(":memory:")
    anki = FakeDeck([note(1, "el blindaje", "armor plating")], [card(1, 2, 30)])
    assert asyncio.run(store.refresh_if_stale(conn, anki, datetime(2026, 10, 26, 9), "es"))
    assert [(e.text, e.tier) for e in store.load_snapshot(conn, "es")[0]] == [
        ("el blindaje", "mature")
    ]
    assert anki.reads == [LANGUAGES["es"]]
    assert LANGUAGES["es"].notes_query == '"deck:👅 Languages::🌮 Español"'


def test_each_language_keeps_its_own_snapshot_and_difficulty() -> None:
    from datetime import datetime

    now = datetime(2026, 10, 26, 9, 0)
    conn = store.connect(":memory:")
    store.save_snapshot(conn, [Entry(100, "ฉัน", "I", "mature")], now)
    store.save_snapshot(conn, ENTRIES, now, "es")
    assert [e.text for e in store.load_snapshot(conn)[0]] == ["ฉัน"]
    assert len(store.load_snapshot(conn, "es")[0]) == len(ENTRIES)

    store.save_difficulty(conn, Difficulty(floor=0.97, stretch=1), "es")
    assert store.load_difficulty(conn) == Difficulty()
    assert store.load_difficulty(conn, "es") == Difficulty(floor=0.97, stretch=1)


SPANISH_DRAFT = draft(
    "¿Lograron|*mantener|a|raya*|al|enemigo?",
    "Sí,|lo|*mantuvimos|a|raya*|toda|la|noche.",
)


class ScriptedSpanish:
    def __init__(self) -> None:
        self.languages: list[str] = []

    def ask_for(self, entries: list[Entry], language: str, model: str | None = None) -> Any:
        self.languages.append(language)
        return Model(SPANISH_DRAFT, SPANISH_DRAFT, SPANISH_DRAFT)


def spanish_engine() -> tuple[Engine, ScriptedSpanish]:
    from datetime import datetime

    now = datetime(2026, 10, 26, 9, 0)
    conn = store.connect(":memory:")
    store.save_snapshot(conn, [Entry(100, "ฉัน", "I", "mature")], now)
    store.save_snapshot(conn, ENTRIES, now, "es")
    store.save_settings(conn, store.Settings(language="es"))
    model = ScriptedSpanish()
    return Engine(conn, model.ask_for, None, lambda: now, random.Random(1)), model


def test_with_spanish_chosen_a_topic_gets_a_spanish_text_and_thai_is_left_alone() -> None:
    e, model = spanish_engine()
    topic = store.add_topic(e.conn, "Guard duty", e.clock())

    text = asyncio.run(e.make_text(topic.id))

    assert text is not None and text.language == "es"
    assert model.languages == ["es"]
    assert store.list_topics(e.conn, "es")[0].ready == 1
    assert store.list_topics(e.conn, "th")[0].ready == 0


def test_a_poor_check_moves_the_difficulty_of_the_texts_language_only() -> None:
    e, _ = spanish_engine()
    topic = store.add_topic(e.conn, "Guard duty", e.clock())
    text = asyncio.run(e.make_text(topic.id))
    assert text is not None
    e.record_reading(
        text.id,
        store.Reading(None, True, (), (), None, False, 60, check_right=0, check_asked=8),
    )
    assert store.load_difficulty(e.conn, "es").floor == 0.97
    assert store.load_difficulty(e.conn, "th") == Difficulty()
    row = e.conn.execute("SELECT language FROM readings").fetchone()
    assert row[0] == "spanish"


def test_spanish_lines_are_spoken_in_a_mexican_voice(tmp_path: Any) -> None:
    from franki_reader.tts import AudioCache

    spoken: list[tuple[str, str]] = []
    languages: list[str] = []

    async def voice(text: str, name: str, language: str) -> Spoken:
        spoken.append((text, name))
        languages.append(language)
        return Spoken(b"ID3")

    e, _ = spanish_engine()
    e.synthesize, e.audio = voice, AudioCache(tmp_path)
    topic = store.add_topic(e.conn, "Guard duty", e.clock())
    asyncio.run(e.make_text(topic.id))
    assert spoken[0] == ("¿Lograron mantener a raya al enemigo?", "es-MX-JorgeNeural")
    assert spoken[1][1] == "es-MX-DaliaNeural"
    assert set(languages) == {"es-MX"}


def test_a_toki_pona_text_is_written_and_served_with_no_audio_even_with_a_voice_set_up(
    tmp_path: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    from datetime import datetime

    from franki_reader.tts import AudioCache

    now = datetime(2026, 11, 27, 9, 0)
    entries = [
        Entry(1, "jan", "person", "mature"),
        Entry(2, "lukin", "to see", "mature"),
        Entry(3, "moku", "food; to eat", "mature"),
        Entry(4, "pona", "good", "mature"),
        Entry(5, "toki", "language; to say", "young"),
    ]
    conn = store.connect(":memory:")
    store.save_snapshot(conn, entries, now, "tok")
    store.save_settings(conn, store.Settings(language="tok"))
    tok = draft("jan|li|*lukin*|e|moku.", "mi|*toki*|e|ni:|moku|li|pona.")
    spoken: list[str] = []

    async def voice(text: str, name: str, language: str) -> Spoken:
        spoken.append(text)
        return Spoken(b"ID3")

    class Scripted:
        def ask_for(self, entries: list[Entry], language: str, model: str | None = None) -> Any:
            return Model(tok, tok, tok)

    e = Engine(
        conn,
        Scripted().ask_for,
        None,
        lambda: now,
        random.Random(1),
        synthesize=voice,
        audio=AudioCache(tmp_path),
    )
    topic = store.add_topic(conn, "Food", now)

    text = asyncio.run(e.make_text(topic.id))

    assert text is not None and text.language == "tok"
    assert store.text_status(conn, text.id) == "ready"
    assert spoken == [] and not any(e.has_audio(text.id, i) for i in range(len(text.lines)))
    assert asyncio.run(e.line_audio(text, 0)) is None
    e.record_reading(text.id, store.Reading(None, True, (), (), None, False, 60))
    assert conn.execute("SELECT language FROM readings").fetchone()[0] == "toki pona"


def test_switching_language_through_the_api_keeps_topics_and_separates_everything_else() -> None:
    import time

    from fastapi.testclient import TestClient

    from franki_reader.app import create_app

    e, _ = spanish_engine()
    store.save_settings(e.conn, store.Settings(language="th"))
    auth = {"Authorization": "Bearer p"}
    with TestClient(create_app(e, "p")) as c:
        topic = c.post("/api/topics", json={"name": "Guard duty"}, headers=auth)
        topic_id = topic.json()["id"]

        assert (
            c.patch("/api/settings", json={"language": "es"}, headers=auth).json()["language"]
            == "es"
        )
        deadline = time.time() + 10
        response = c.post(f"/api/topics/{topic_id}/next", headers=auth)
        while response.status_code == 202 and time.time() < deadline:
            time.sleep(0.02)
            response = c.post(f"/api/topics/{topic_id}/next", headers=auth)
        text = response.json()
        assert text["language"] == "es"
        assert text["title"] == "La noche"

        body = {"rating": "about_right", "finished": True}
        assert (
            c.post(f"/api/texts/{text['id']}/reading", json=body, headers=auth).status_code == 204
        )
        assert c.get("/api/progress", headers=auth).json()["finished"] == 1
        assert len(c.get("/api/texts", headers=auth).json()) == 1

        c.patch("/api/settings", json={"language": "th"}, headers=auth)
        assert [t["name"] for t in c.get("/api/topics", headers=auth).json()] == ["Guard duty"]
        assert c.get("/api/progress", headers=auth).json()["finished"] == 0
        assert c.get("/api/texts", headers=auth).json() == []
        assert c.patch("/api/settings", json={"language": "ko"}, headers=auth).status_code == 422


# ==== The other languages (12 November 2026) ====


def lexicon_of(code: str, entries: list[str], common: int | None = None) -> Any:
    deck = [Entry(i, e, "meaning", "mature") for i, e in enumerate(entries, start=1)]
    return lexicon_from(deck, code, common)  # type: ignore[arg-type]


def word_statuses(lexicon: Any, text: str) -> dict[str, str]:
    return {t: lexicon.status(t) for t in lexicon.segment(text) if any(c.isalnum() for c in t)}


def test_every_language_but_thai_has_a_list_of_10000_common_words_and_voices() -> None:
    for code, language in SPEAKING_LANGUAGES.items():
        assert language.voices["male"] and language.voices["female"]
        if code != "th":
            assert language.counts_common and len(common_words(code)) == 10_000


def test_toki_pona_is_read_not_heard_and_counts_its_particles_in_full() -> None:
    from franki_reader.spaced import SpacedLexicon, lemma

    tok = LANGUAGES["tok"]
    assert not tok.speaks and tok.locale == "" and "tok" not in SPEAKING_LANGUAGES
    assert tok.common_fixed and not tok.lemmatizes
    assert len(common_words("tok")) <= tok.common
    assert lemma("Toki", "tok") == "toki"
    lexicon = SpacedLexicon("tok", ["toki", "pona"], tok.common)
    assert lexicon.status("Toki") == "known" and lexicon.status("sitelen") == "unknown"
    assert lexicon.status("li") == "known" and lexicon.status("e") == "known"


def test_greek_final_sigma_and_russian_yo_match_the_common_words() -> None:
    assert "όλος" in common_words("el")
    assert not [w for w in common_words("el") if len(w) > 1 and w.endswith("σ")]
    assert word_statuses(lexicon_of("ru", ["костёр"], 3000), "Они сидели у костра, ещё.") == {
        "Они": "known",
        "сидели": "known",
        "у": "known",
        "костра": "known",
        "ещё": "known",
    }


def test_how_many_common_words_count_is_the_setting() -> None:
    assert lexicon_of("de", [], 3000).status("Gipfel") == "unknown"
    assert lexicon_of("de", [], 10000).status("Gipfel") == "known"
    assert lexicon_of("de", [], 0).status("und") == "unknown"
    # Without a setting, the language's default.
    assert lexicon_of("de", []).common == lexicon_of("de", [], 3000).common


def test_german_entries_match_without_article_or_sich_and_by_each_alternative() -> None:
    lexicon = lexicon_of(
        "de",
        ["sich verlieben", "der/die Mitwirkende", "der Verräter / die Verräterin", "zweifeln (an)"],
    )
    assert lexicon.entry_of("verliebte") == "sich verlieben"
    assert lexicon.entry_of("Mitwirkenden") == "der/die Mitwirkende"
    assert lexicon.entry_of("Verräterin") == "der Verräter / die Verräterin"
    assert lexicon.entry_of("Verräter") == "der Verräter / die Verräterin"
    assert lexicon.entry_of("zweifelte") == "zweifeln (an)"
    # "der" in der/die is an article, not the entry.
    assert lexicon.entry_of("der") is None


def test_french_elisions_are_words_of_their_own_and_participles_find_their_verb() -> None:
    lexicon = lexicon_of("fr", ["l'amertume", "se balader", "cracher le morceau", "d'où"], 3000)
    assert lexicon.segment("L'amertume, c'est") == ["L'", "amertume", ",", " ", "c'", "est"]
    assert set(word_statuses(lexicon, "L'amertume de l'homme, c'est fini.").values()) == {"known"}
    assert lexicon.entry_of("amertume") == "l'amertume"
    assert lexicon.entry_of("balade") == "se balader"
    assert "craché le morceau" in lexicon.segment("Il a craché le morceau.")
    assert lexicon.entry_of("d'où") == "d'où"
    # A guess counts only against the deck: craché alone isn't a common word.
    assert lexicon_of("fr", [], 3000).status("craché") == "unknown"


def test_a_hyphenated_word_is_known_when_each_part_is() -> None:
    assert lexicon_of("ru", [], 3000).status("что-то") == "known"
    assert lexicon_of("fr", [], 3000).status("peut-être") == "known"


def test_greek_alternatives_are_each_an_entry() -> None:
    lexicon = lexicon_of("el", ["ποιος/ποια/ποιο", "φοβάμαι"], 3000)
    assert lexicon.entry_of("Ποια") == "ποιος/ποια/ποιο"
    assert lexicon.entry_of("φοβάται") == "φοβάμαι"
    assert lexicon.status("της") == "known"


def test_polish_with_no_common_words_counts_only_its_deck_and_the_gender_marker() -> None:
    lexicon = lexicon_of("pl", ["ta kobieta", "to dziecko", "pić / wypić", "i", "nie", "mały"], 0)
    assert word_statuses(lexicon, "Ta kobieta i małe dziecko nie piją.") == {
        "Ta": "known",
        "kobieta": "known",
        "i": "known",
        "małe": "known",
        "dziecko": "known",
        "nie": "known",
        "piją": "known",
    }
    assert lexicon.status("dom") == "unknown"  # common, but none are counted here


def test_polish_counts_its_250_most_common_words_by_default() -> None:
    lexicon = lexicon_of("pl", ["ta kobieta"])
    assert word_statuses(lexicon, "Ja nie mam na to psa.") == {
        "Ja": "known",
        "nie": "known",
        "mam": "known",
        "na": "known",
        "to": "known",
        "psa": "unknown",
    }


def test_norwegian_entries_match_without_their_article_or_infinitive_marker() -> None:
    lexicon = lexicon_of("nb", ["å vente", "en butikk", "å skynde seg"], 1000)
    assert set(word_statuses(lexicon, "Vi venter i butikken.").values()) == {"known"}
    assert lexicon.entry_of("skynder") == "å skynde seg"


def test_english_counts_deck_words_in_any_form_and_its_common_words() -> None:
    lexicon = lexicon_of("en", ["velleity", "abnegate", "numinous"], 5000)
    statuses = word_statuses(lexicon, "She abnegated her velleities near the numinous river.")
    assert statuses["abnegated"] == "known" and statuses["velleities"] == "known"
    assert statuses["numinous"] == "known" and statuses["river"] == "known"
    assert word_statuses(lexicon, "A chiliastic mood.")["chiliastic"] == "unknown"
    assert lexicon.entry_of("velleities") == "velleity"
    rare = lexicon_of("en", ["kenosis", "clerisy", "purlieu", "apricate", "arrogate"], 0)
    for form, entry in {
        "kenoses": "kenosis",
        "clerisies": "clerisy",
        "purlieus": "purlieu",
        "apricating": "apricate",
        "arrogated": "arrogate",
    }.items():
        assert rare.status(form) == "known" and rare.entry_of(form) == entry, form
    assert rare.status("river") == "unknown"  # a guess never makes an ordinary word known


def test_the_request_says_how_many_common_words_count() -> None:
    from franki_reader.generator import request_message, system_prompt

    german = request_message(TextRequest("t", language="de", common=3000))
    assert "the 3,000 most common German words" in german
    assert "common or from the list" in german
    polish = request_message(TextRequest("t", language="pl", common=0))
    assert "only the list" in polish and "words from the list." in polish
    thai = request_message(TextRequest("t"))
    assert "Known words" not in thai

    prompt = system_prompt(ENTRIES, "nb")
    assert prompt.startswith("You write short Norwegian texts") and "Write Bokmål." in prompt
    assert "Jeg|må|*skynde|meg*!" in prompt
    assert system_prompt(ENTRIES, "es").startswith("You write short Spanish texts")
    assert "Mexican Spanish" in system_prompt(ENTRIES, "es")
    english = system_prompt(ENTRIES, "en")
    assert english.startswith("You write short English texts") and "American English" in english


def test_the_engine_writes_with_the_chosen_common_count() -> None:
    e, _ = spanish_engine()
    store.save_settings(e.conn, store.Settings(language="es", common={"es": 2000}))
    lexicon = e.snapshot("es")[1]
    assert (
        isinstance(lexicon, SpacedLexicon) and lexicon.common == lexicon_of("es", [], 2000).common
    )
    assert e._request("t", ENTRIES, Difficulty(), "es").common == 2000
    assert e._request("t", [], Difficulty(), "th").common == 0


def test_vengo_is_venir_not_vengar() -> None:
    # simplemma takes vengo to vengar (to avenge), so a deck with vengar made "Ya vengo" a deck word
    lexicon = lexicon_from([Entry(8, "vengar", "to avenge", "mature")], "es")
    assert lexicon.entry_of("vengo") is None
    assert lexicon.entry_of("vengaré") == "vengar"


def test_an_entrys_own_spelling_beats_another_entrys_lemma() -> None:
    # simplemma takes έλα (come!) to έρχομαι, and έλα! sorts before έρχομαι: it used to claim the
    # key, so έρχομαι and its past forms (ήρθες, you came) were glossed "come! (imperative)".
    lexicon = lexicon_of("el", ["έλα!", "έρχομαι"], common=0)
    assert lexicon.entry_of("έρχομαι") == "έρχομαι"
    assert lexicon.entry_of("ήρθες") == "έρχομαι"
    assert lexicon.entry_of("έλα") == "έλα!"


def test_forms_simplemma_takes_to_the_wrong_verb() -> None:
    from franki_reader.spaced import lemma

    assert lemma("salgo", "es") == "salir"
    assert lemma("entraba", "es") == "entrar"
    assert lemma("recibís", "es") == "recibir"
    # the future and conditional of a verb come back as its reflexive
    assert lemma("volverías", "es") == "volver"
    assert lemma("utilizaréis", "es") == "utilizar"
    assert lemma("verse", "es") == "verse"


def test_french_and_english_forms_simplemma_takes_to_the_wrong_word() -> None:
    from franki_reader.spaced import lemma

    assert lemma("lève", "fr") == "lever"
    assert lemma("paye", "fr") == "payer"
    assert lemma("gone", "en") == "go"
    assert lemma("worse", "en") == "bad"
    # a form that is also a common noun or adjective isn't forced to the verb
    assert lemma("left", "en") == "left"


def test_russian_forms_of_give_are_not_taken_to_a_noun() -> None:
    from franki_reader.spaced import lemma

    assert lemma("дали", "ru") == "дать"
    assert lemma("дам", "ru") == "дать"
    assert lemma("дала", "ru") == "дать"


def test_a_reflexive_french_verb_is_found_from_its_form_after_me() -> None:
    lexicon = lexicon_from([Entry(1, "se lever", "to get up", "mature")], "fr")
    assert lexicon.entry_of("lève") == "se lever"


def test_spanish_subjunctives_match_a_deck_infinitive() -> None:
    deck = SpacedLexicon("es", ["abrir", "sacar", "alcanzar", "escoger"])  # no common words
    for form, entry in [
        ("abras", "abrir"),
        ("saque", "sacar"),
        ("saquemos", "sacar"),
        ("alcance", "alcanzar"),
        ("escojan", "escoger"),
    ]:
        assert deck.entry_of(form) == entry, form
    # a guess only matches a deck entry, so a word that merely looks like one isn't made known
    assert deck.status("elogie") == "unknown"


def test_a_withheld_entry_is_unknown_in_any_form_even_as_a_common_word() -> None:
    # A word due today and not reviewed yet, while a text is written (engine.writing_lexicon).
    deck = [Entry(1, "el vino", "wine", "young"), Entry(2, "la casa", "house", "mature")]
    reading = lexicon_from(deck, "es")
    writing = lexicon_from(deck, "es", withheld=["el vino"])
    assert reading.status("vino") == reading.status("vinos") == "known"
    assert writing.status("vino") == writing.status("vinos") == "unknown"
    assert writing.entry_of("vino") is None
    assert writing.status("casa") == writing.status("el") == "known"
