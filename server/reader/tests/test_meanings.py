"""Meanings for the words nothing else glosses: which words are asked about, what is kept with each
text and for the language, and that a tap then finds the meaning the word has in its own text."""

import asyncio
import random
from datetime import datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from test_app import AUTH, started
from test_generator import FakeClient, finish, response

from franki_reader import store
from franki_reader.app import create_app
from franki_reader.coverage import check
from franki_reader.engine import FAILURE_COOLDOWN, Engine
from franki_reader.generator import Generated, Line, Usage
from franki_reader.languages import Code
from franki_reader.lexicon import Entry, lexicon_from
from franki_reader.meanings import (
    MeaningsFailed,
    MeaningsUnavailable,
    Wanted,
    claude_meanings,
    fill,
    missing,
    missing_in_sentences,
    request_message,
)
from franki_reader.reader import render

NOW = datetime(2026, 11, 13, 9, 0)
DECK = [Entry(1, "mat", "food", "mature")]
LINES = (
    Line("A", "Hei!|Vi|har|varm|mat|og|vann.", "Hi! We have warm food and water."),
    Line("B", "Varm|mat!", "Warm food!"),
)
SPANISH = [Entry(1, "el pan", "bread", "mature")]
CAME = (Line("A", "Él|vino|tarde.", "He came late."),)
WINE = (Line("A", "Un|vino|tinto.", "A red wine."),)
SENSES = {("vino", "He came late."): "came", ("vino", "A red wine."): "wine"}


class Writer:
    """Answers with a meaning for each word it is given, numbered as asked, except those in `skip`.
    `senses` gives a word its meaning by the English of its line."""

    def __init__(
        self,
        skip: tuple[str, ...] = (),
        fail: bool = False,
        senses: dict[tuple[str, str], str] | None = None,
    ) -> None:
        self.skip = skip
        self.fail = fail
        self.senses = senses or {}
        self.asked: list[list[tuple[str, str]]] = []  # (word, its line in English)
        self.lines: list[list[str]] = []  # each word's line in the language, as sent

    async def __call__(self, language: str, asked: list[tuple[str, str, str]]) -> Any:
        self.asked.append([(w, english) for w, english, _ in asked])
        self.lines.append([line for _, _, line in asked])
        if self.fail:
            raise MeaningsFailed("down")
        words = [
            {"n": n, "word": w, "meaning": self.senses.get((w, english), f"meaning of {w}")}
            for n, (w, english, _) in enumerate(asked, 1)
            if w not in self.skip
        ]
        return words, Usage(1_000_000, 0, 0, 0)  # $2


def stored_text(
    conn: Any,
    status: str = "ready",
    lines: tuple[Line, ...] = LINES,
    language: Code = "nb",
    deck: list[Entry] = DECK,
) -> store.StoredText:
    lexicon = lexicon_from(deck, language, 1000)
    coverage = check([ln.text for ln in lines], lexicon)
    generated = Generated("t", lines, {"vann": "water"}, coverage, 1, True, ())
    topic = store.add_topic(conn, f"Food {len(store.topic_names(conn))}", NOW)
    text_id = store.save_text(
        conn, topic.id, generated, [], 0.95, NOW, status, "dialogue", language
    )
    return now_stored(conn, text_id)


def now_stored(conn: Any, text_id: int) -> store.StoredText:
    text = store.get_text(conn, text_id)
    assert text is not None
    return text


def numbers(asked: list[Wanted]) -> dict[str, int]:
    """Each word's number in the request, where it's asked about first."""
    return {w.word: i for i, w in enumerate(asked, 1) if w.at is None}


def words_of(asked: list[Wanted]) -> dict[str, str]:
    return {w.word: w.english for w in asked}


def test_a_word_with_no_gloss_is_asked_about_with_each_line_it_is_in() -> None:
    conn = store.connect(":memory:")
    text = stored_text(conn)
    lexicon = lexicon_from(DECK, "nb", 1000)
    asked = missing([text], lexicon, {"mat": "food"})
    # Not mat (the deck's) or vann (the text's), and varm for each of its lines, capitalized in one.
    assert [(w.word, w.english, w.at) for w in asked if w.word in ("varm", "mat", "vann")] == [
        ("varm", "Hi! We have warm food and water.", None),
        ("varm", "Warm food!", 1),
    ]
    assert "hei" in words_of(asked)
    assert {w.text_id for w in asked} == {text.id}


def test_the_request_numbers_each_word_with_its_line() -> None:
    message = request_message(
        "nb", [("varm", "Warm food!", "Varm mat!"), ("varm", "A warm day.", "")]
    )
    # The line in the language is sent between the word and its English, so the model can see which
    # part of the English the word stands for; a word with no known line is listed without it.
    assert "1. varm | Varm mat! | Warm food!" in message
    assert "2. varm | A warm day." in message


def test_a_word_is_asked_with_its_own_line_as_well_as_its_english() -> None:
    conn = store.connect(":memory:")
    text = stored_text(conn)
    lexicon = lexicon_from(DECK, "nb", 1000)
    asked = missing([text], lexicon, {"mat": "food"})
    assert all(w.line for w in asked)
    # The line as read, not as stored: its `|` would split the request's own row.
    assert {w.line for w in asked} <= {"Hei! Vi har varm mat og vann.", "Varm mat!"}
    writer = Writer()
    asyncio.run(fill(conn, writer, "nb", [text], lexicon, {"mat": "food"}, lambda: NOW))
    assert all(writer.lines[0])
    sentences = missing_in_sentences([("Varm mat!", "Warm food!")], lexicon, {"mat": "food"}, {})
    assert [(w.word, w.line) for w in sentences] == [("varm", "Varm mat!")]


def test_fill_keeps_the_meanings_with_the_text_and_that_text_never_asks_again() -> None:
    conn = store.connect(":memory:")
    text = stored_text(conn)
    lexicon = lexicon_from(DECK, "nb", 1000)
    writer = Writer(skip=("hei",))

    def run() -> int:
        fresh = now_stored(conn, text.id)
        return asyncio.run(fill(conn, writer, "nb", [fresh], lexicon, {"mat": "food"}, lambda: NOW))

    assert run() > 0
    own = now_stored(conn, text.id).meanings
    assert own["varm"] == "meaning of varm"
    assert own["hei"] == ""  # no answer: kept empty so this text doesn't ask for it again
    # The language keeps them too, as the fallback for a text with none of its own.
    assert store.word_meanings(conn, "nb")["varm"] == "meaning of varm"
    assert store.meaning_spending(conn, NOW - timedelta(days=1)) == {"nb": (1, 2.0)}
    assert run() == 0
    assert len(writer.asked) == 1


def test_a_word_glossed_for_one_text_is_asked_again_for_the_next_in_its_own_sense() -> None:
    conn = store.connect(":memory:")
    lexicon = lexicon_from(SPANISH, "es", 1000)
    came = stored_text(conn, lines=CAME, language="es", deck=SPANISH)
    wine = stored_text(conn, lines=WINE, language="es", deck=SPANISH)
    writer = Writer(senses=SENSES)

    asyncio.run(fill(conn, writer, "es", [came], lexicon, {}, lambda: NOW))
    asyncio.run(fill(conn, writer, "es", [wine], lexicon, {}, lambda: NOW))

    assert ("vino", "A red wine.") in writer.asked[1]  # asked again, though the language has one
    kept = store.word_meanings(conn, "es")
    assert kept["vino"] == "came"  # the language keeps the first, only as a fallback
    for text_id, sense in ((came.id, "came"), (wine.id, "wine")):
        text = now_stored(conn, text_id)
        assert text.meanings["vino"] == sense
        words = [w for ln in render(text, lexicon, kept)["lines"] for w in ln["words"]]
        assert next(w["gloss"] for w in words if w["text"] == "vino") == sense


def test_one_call_asks_about_a_word_in_two_texts_and_keeps_each_ones_sense() -> None:
    conn = store.connect(":memory:")
    lexicon = lexicon_from(SPANISH, "es", 1000)
    came = stored_text(conn, lines=CAME, language="es", deck=SPANISH)
    wine = stored_text(conn, lines=WINE, language="es", deck=SPANISH)
    writer = Writer(senses=SENSES)

    asyncio.run(fill(conn, writer, "es", [came, wine], lexicon, {}, lambda: NOW))

    assert len(writer.asked) == 1
    assert [w for w, _ in writer.asked[0]].count("vino") == 2
    assert now_stored(conn, came.id).meanings["vino"] == "came"
    assert now_stored(conn, wine.id).meanings["vino"] == "wine"


def test_an_answer_is_placed_by_its_number_and_must_match_its_word() -> None:
    conn = store.connect(":memory:")
    text = stored_text(conn)
    lexicon = lexicon_from(DECK, "nb", 1000)
    n = numbers(missing([text], lexicon, {"mat": "food"}))

    async def write(language: str, words: list[tuple[str, str, str]]) -> Any:
        return [
            {"n": n["varm"], "word": "Varm", "meaning": "warm — hot"},
            {"n": n["hei"], "word": "og", "meaning": "and"},  # the wrong word for its number
            {"n": 99, "word": "og", "meaning": "and"},  # no such number
            {"word": "vi", "meaning": "we"},  # no number
            "garbage",
        ], Usage(0, 0, 0, 0)

    asyncio.run(fill(conn, write, "nb", [text], lexicon, {"mat": "food"}, lambda: NOW))
    own = now_stored(conn, text.id).meanings
    assert own["varm"] == "warm, hot"  # and an em dash is replaced
    assert own["hei"] == own["og"] == own["vi"] == ""


def test_a_meaning_that_is_unusable_is_kept_empty() -> None:
    conn = store.connect(":memory:")
    text = stored_text(conn)
    lexicon = lexicon_from(DECK, "nb", 1000)
    writer = Writer(senses={("hei", "Hi! We have warm food and water."): "x" * 80})
    asyncio.run(fill(conn, writer, "nb", [text], lexicon, {}, lambda: NOW))
    assert now_stored(conn, text.id).meanings["hei"] == ""
    assert store.word_meanings(conn, "nb")["hei"] == ""


def test_a_tap_finds_the_texts_own_meaning_then_the_decks_then_the_languages() -> None:
    conn = store.connect(":memory:")
    text = stored_text(conn)
    lexicon = lexicon_from(DECK, "nb", 1000)
    kept = {"varm": "warm", "mat": "food", "vann": "kept", "og": "and (kept)", "hei": "hello"}
    store.save_meaning_batch(conn, "nb", {}, NOW, 0, {text.id: {"og": "and", "hei": ""}})
    words = render(now_stored(conn, text.id), lexicon, kept)
    glosses = {w["text"]: w["gloss"] for line in words["lines"] for w in line["words"]}
    assert glosses["varm"] == "warm" and glosses["Varm"] == "warm"  # also at a sentence start
    assert glosses["mat"] == "food"  # the deck
    assert glosses["vann"] == "water"  # the text's own, from the model
    assert glosses["og"] == "and"  # the text's own, asked for it
    assert glosses["Hei"] == "hello"  # asked, with no answer: the language's fallback


def test_a_thai_compound_known_by_its_parts_is_asked_for_its_own_meaning() -> None:
    conn = store.connect(":memory:")
    deck = [Entry(1, "ฉัน", "I", "mature"), Entry(2, "เข้า", "to enter", "mature")]
    deck.append(Entry(3, "ใจ", "heart", "mature"))
    lexicon = lexicon_from(deck, "th")
    lines = (Line("A", "ฉัน|เข้าใจ", "I understand."),)
    text = stored_text(conn, lines=lines, language="th", deck=deck)
    meanings = {e.text: e.meaning for e in deck}
    writer = Writer(senses={("เข้าใจ", "I understand."): "to understand"})

    asyncio.run(fill(conn, writer, "th", [text], lexicon, meanings, lambda: NOW))

    assert writer.asked == [[("เข้าใจ", "I understand.")]]
    word = render(now_stored(conn, text.id), lexicon, meanings)["lines"][0]["words"][1]
    assert (word["gloss"], word["parts"]) == ("to understand", None)


def test_the_engine_fills_texts_and_waits_after_a_failure() -> None:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, DECK, NOW, "nb")
    text = stored_text(conn)
    now = [NOW]
    writer = Writer(fail=True)
    engine = Engine(conn, None, None, lambda: now[0], random.Random(1), write_meanings=writer)

    asyncio.run(engine.fill_meanings([text], "nb"))
    assert len(writer.asked) == 1 and store.word_meanings(conn, "nb") == {}
    asyncio.run(engine.fill_meanings([text], "nb"))
    assert len(writer.asked) == 1  # cooling down

    now[0] += FAILURE_COOLDOWN
    writer.fail = False
    asyncio.run(engine.fill_meanings([text], "nb"))
    assert now_stored(conn, text.id).meanings["varm"] == "meaning of varm"
    assert engine.meanings("nb")["varm"] == "meaning of varm"
    assert engine.meanings("nb")["mat"] == "food"  # the deck's meaning wins
    asked = [w for w, _ in writer.asked[-1]]
    assert "mat" not in asked and "vann" not in asked  # the deck's, and the text's own

    # A pass handed the text as it was before the last one filled it still finds it filled.
    asyncio.run(engine.fill_meanings([text], "nb"))
    assert len(writer.asked) == 2


def test_without_a_writer_nothing_is_asked() -> None:
    conn = store.connect(":memory:")
    text = stored_text(conn)
    engine = Engine(conn, None, None, lambda: NOW, random.Random(1))
    asyncio.run(engine.fill_meanings([text], "nb"))
    assert store.word_meanings(conn, "nb") == {}


def test_a_pass_fills_texts_already_read_and_the_cost_is_reported() -> None:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, DECK, NOW, "nb")
    stored_text(conn, status="read")
    writer = Writer()
    engine = Engine(conn, None, None, lambda: NOW, random.Random(1), write_meanings=writer)
    c: TestClient = started(create_app(engine, "open sesame"))
    asyncio.run(engine.fill_meanings(store.recent_texts(conn, "nb", 30), "nb"))
    costs = c.get("/api/costs", headers=AUTH).json()["meanings"]
    assert costs["batches"] == 1 and costs["languages"][0]["language"] == "nb"


# ==== A failed call's cost ====

BILLED = Usage(1_000_000, 0, 0, 0)  # $2


def test_a_failed_call_keeps_its_cost_and_its_words_are_asked_again() -> None:
    conn = store.connect(":memory:")
    text = stored_text(conn)
    lexicon = lexicon_from(DECK, "nb", 1000)

    async def refused(language: str, asked: list[tuple[str, str, str]]) -> Any:
        raise MeaningsFailed("No meanings (refusal)", BILLED)

    with pytest.raises(MeaningsFailed):
        asyncio.run(fill(conn, refused, "nb", [text], lexicon, {}, lambda: NOW))
    assert store.word_meanings(conn, "nb") == {}  # no word marked as asked
    assert now_stored(conn, text.id).meanings == {}
    assert store.meaning_spending(conn, NOW - timedelta(days=1)) == {"nb": (1, 2.0)}

    writer = Writer()
    asyncio.run(fill(conn, writer, "nb", [now_stored(conn, text.id)], lexicon, {}, lambda: NOW))
    assert "varm" in dict(writer.asked[0])  # asked again
    assert now_stored(conn, text.id).meanings["varm"] == "meaning of varm"
    assert store.meaning_spending(conn, NOW - timedelta(days=1)) == {"nb": (2, 4.0)}


def test_a_call_claude_never_answered_costs_nothing() -> None:
    conn = store.connect(":memory:")
    text = stored_text(conn)
    lexicon = lexicon_from(DECK, "nb", 1000)
    with pytest.raises(MeaningsFailed):
        asyncio.run(fill(conn, Writer(fail=True), "nb", [text], lexicon, {}, lambda: NOW))
    assert store.meaning_spending(conn, NOW - timedelta(days=1)) == {}


def test_a_failing_pass_shows_its_cost_in_the_costs() -> None:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, DECK, NOW, "nb")
    text = stored_text(conn)

    async def cut_off(language: str, asked: list[tuple[str, str, str]]) -> Any:
        raise MeaningsFailed("No meanings (max_tokens)", BILLED)

    engine = Engine(conn, None, None, lambda: NOW, random.Random(1), write_meanings=cut_off)
    c: TestClient = started(create_app(engine, "open sesame"))
    asyncio.run(engine.fill_meanings([text], "nb"))
    costs = c.get("/api/costs", headers=AUTH).json()["meanings"]
    assert costs["batches"] == 1 and costs["cost_usd"] == 2.0


@pytest.mark.parametrize(
    ("stop_reason", "text"),
    [("refusal", None), ("max_tokens", '{"words"'), ("end_turn", None), ("end_turn", "not json")],
)
def test_claude_meanings_keeps_the_usage_of_an_answer_it_cant_use(
    stop_reason: str, text: str | None
) -> None:
    write = claude_meanings(FakeClient(response(stop_reason, text)))  # type: ignore[arg-type]
    with pytest.raises(MeaningsFailed) as failed:
        finish(write("nb", [("varm", "Warm food!", "Varm mat!")]))
    assert failed.value.usage.output_tokens == 900  # the call is still paid for


def test_a_cards_sentence_asks_about_the_words_nothing_glosses_with_its_english() -> None:
    lexicon = lexicon_from(DECK, "nb", 1000)
    asked = missing_in_sentences(
        [("Varm mat!", "Warm food!"), ("Mat og vann.", "Food and water.")],
        lexicon,
        {"mat": "food", "vann": "water"},
        {},
    )
    assert asked == [
        Wanted("varm", "Warm food!", None, "Varm mat!", "Varm mat!"),
        Wanted("og", "Food and water.", None, "Mat og vann.", "Mat og vann."),
    ]


def test_a_card_sentence_keeps_its_own_meaning_apart_from_the_languages() -> None:
    lexicon = lexicon_from(DECK, "nb", 1000)
    # "varm" has a meaning kept for the language, but each sentence is asked for its own sense.
    asked = missing_in_sentences([("Varm mat!", "Warm food!")], lexicon, {"mat": "food"}, {})
    assert [w.word for w in asked] == ["varm"]
    # Once a sentence has been asked, it isn't asked again, even for a word with no usable meaning.
    own = {"Varm mat!": {"varm": ""}}
    assert missing_in_sentences([("Varm mat!", "Warm food!")], lexicon, {"mat": "food"}, own) == []

    conn = store.connect(":memory:")
    store.save_meaning_batch(
        conn, "nb", {"varm": "warm"}, NOW, 0, sentences={"Varm mat!": {"varm": "hot"}}
    )
    store.save_meaning_batch(
        conn, "nb", {"varm": "warm"}, NOW, 0, sentences={"Varm suppe.": {"varm": "warm"}}
    )
    kept = store.sentence_meanings(conn, "nb", ["Varm mat!", "Varm suppe.", "Never asked."])
    assert kept == {"Varm mat!": {"varm": "hot"}, "Varm suppe.": {"varm": "warm"}}


def test_the_engine_fills_card_sentences_and_shares_the_cooldown_with_texts() -> None:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, DECK, NOW, "nb")
    writer = Writer(fail=True)
    engine = Engine(conn, None, None, lambda: NOW, random.Random(1), write_meanings=writer)

    asyncio.run(engine.fill_meanings([stored_text(conn)], "nb"))
    asyncio.run(engine.fill_sentence_meanings([("Varm suppe.", "Warm soup.")], "nb"))
    assert len(writer.asked) == 1  # cooling down after the texts' pass failed

    writer.fail = False
    engine._meanings_failed.clear()
    asyncio.run(engine.fill_sentence_meanings([("Varm suppe.", "Warm soup.")], "nb"))
    assert engine.meanings("nb")["suppe"] == "meaning of suppe"
    assert store.sentence_meanings(conn, "nb", ["Varm suppe."])["Varm suppe."]["suppe"]


def test_the_register_claude_gives_is_kept_with_the_text_and_only_from_the_list() -> None:
    conn = store.connect(":memory:")
    text = stored_text(conn)
    lexicon = lexicon_from(DECK, "nb", 1000)
    n = numbers(missing([text], lexicon, {"mat": "food"}))

    async def write(language: str, words: list[tuple[str, str, str]]) -> Any:
        return [
            {"n": n["varm"], "word": "varm", "meaning": "warm", "register": "neutral"},
            {"n": n["hei"], "word": "hei", "meaning": "hi", "register": "casual"},
            {"n": n["og"], "word": "og", "meaning": "and", "register": "rude"},  # not on the list
            {"n": n["vi"], "word": "vi", "meaning": "we", "register": ""},  # not sure
        ], Usage(0, 0, 0, 0)

    asyncio.run(fill(conn, write, "nb", [text], lexicon, {"mat": "food"}, lambda: NOW))
    kept = now_stored(conn, text.id)
    assert kept.registers == {"varm": "neutral", "hei": "casual"}
    # The word still has its meaning, so the text doesn't ask for it again.
    assert kept.meanings["og"] == "and"
    rendered = render(kept, lexicon, {"mat": "food"})
    words = {
        w["text"].casefold(): w for ln in rendered["lines"] for w in ln["words"] if w["status"]
    }
    assert words["hei"]["register"] == "casual" and words["og"]["register"] == ""


def word_meaning_engine(writer: Any | None) -> Engine:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, DECK, NOW, "nb")
    return Engine(conn, None, None, lambda: NOW, random.Random(1), write_meanings=writer)


def test_a_tapped_word_is_asked_about_once_and_kept_so_the_next_tap_is_free() -> None:
    writer = Writer()
    engine = word_meaning_engine(writer)
    assert asyncio.run(engine.define_word("nb", "Suppe", "Warm soup.")) == "meaning of suppe"
    assert asyncio.run(engine.define_word("nb", "suppe", "Warm soup.")) == "meaning of suppe"
    assert writer.asked == [[("suppe", "Warm soup.")]]


def test_a_tapped_word_the_deck_knows_costs_no_call() -> None:
    writer = Writer()
    assert asyncio.run(word_meaning_engine(writer).define_word("nb", "mat", "")) == "food"
    assert writer.asked == []


def test_a_tap_asks_again_for_a_word_a_pass_kept_empty_and_ignores_the_cooldown() -> None:
    writer = Writer(skip=("suppe",))
    engine = word_meaning_engine(writer)
    asyncio.run(engine.fill_sentence_meanings([("Varm suppe.", "Warm soup.")], "nb"))
    assert engine.meanings("nb")["suppe"] == ""
    engine._meanings_failed["nb"] = NOW  # cooling down
    writer.skip = ()
    assert asyncio.run(engine.define_word("nb", "suppe", "Warm soup.")) == "meaning of suppe"
    assert engine.meanings("nb")["suppe"] == "meaning of suppe"


def test_a_tap_gets_none_when_claude_gives_nothing_usable_and_fails_when_it_cant_answer() -> None:
    engine = word_meaning_engine(Writer(skip=("suppe",)))
    assert asyncio.run(engine.define_word("nb", "suppe", "Warm soup.")) is None
    with pytest.raises(MeaningsFailed):
        asyncio.run(word_meaning_engine(Writer(fail=True)).define_word("nb", "suppe", ""))
    with pytest.raises(MeaningsUnavailable):
        asyncio.run(word_meaning_engine(None).define_word("nb", "suppe", ""))


def test_the_word_meaning_route_answers_503_with_no_key_and_when_claude_fails() -> None:
    body = {"language": "nb", "word": "suppe", "english": "Warm soup."}
    for writer, detail in ((None, "isn't set up"), (Writer(fail=True), "down")):
        c = started(create_app(word_meaning_engine(writer), "open sesame"))
        out = c.post("/api/word-meaning", json=body, headers=AUTH)
        assert out.status_code == 503 and detail in out.json()["detail"]
    c = started(create_app(word_meaning_engine(Writer()), "open sesame"))
    assert c.post("/api/word-meaning", json=body, headers=AUTH).json() == {
        "meaning": "meaning of suppe"
    }


GERMAN = [Entry(1, "das Stück", "piece", "mature")]
YOU_THEN_HER = (
    Line("A", "Ihr|seid|ehrlich.", "You are honest."),
    Line("B", "Hanna|gibt|ihr|ein|Stück.", "Hanna gives her a piece."),
    Line("A", "Kommt|ihr?", "Are you coming?"),
)
IHR = {
    ("ihr", "You are honest."): "you",
    ("ihr", "Hanna gives her a piece."): "her",
    ("ihr", "Are you coming?"): "you",
}


def test_a_word_with_two_senses_in_one_text_shows_each_in_its_own_line() -> None:
    conn = store.connect(":memory:")
    lexicon = lexicon_from(GERMAN, "de", 1000)
    text = stored_text(conn, lines=YOU_THEN_HER, language="de", deck=GERMAN)
    writer = Writer(senses=IHR)
    asyncio.run(fill(conn, writer, "de", [text], lexicon, {}, lambda: NOW))

    assert [english for w, english in writer.asked[0] if w == "ihr"] == [
        ln.english for ln in YOU_THEN_HER
    ]
    kept = now_stored(conn, text.id)
    assert kept.meanings["ihr"] == "you"
    # Only the line that differs keeps its own.
    assert kept.line_meanings == {1: {"ihr": "her"}}
    lines = render(kept, lexicon, store.word_meanings(conn, "de"))["lines"]
    shown = [w["gloss"] for ln in lines for w in ln["words"] if w["text"].lower() == "ihr"]
    assert shown == ["you", "her", "you"]
    # The text is done: a later pass asks about none of it again.
    assert missing([kept], lexicon, {}) == []


def test_further_lines_are_asked_after_every_words_first() -> None:
    conn = store.connect(":memory:")
    lexicon = lexicon_from(GERMAN, "de", 1000)
    texts = [
        stored_text(conn, lines=YOU_THEN_HER, language="de", deck=GERMAN),
        stored_text(conn, lines=YOU_THEN_HER[1:], language="de", deck=GERMAN),
    ]
    places = [w.at is not None for w in missing(texts, lexicon, {})]
    # So a pass cut off at MAX_WORDS can lose a second sense, never a word's only meaning.
    assert True in places and places == sorted(places)
