import asyncio
import random
import time
from datetime import datetime
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from scripted import ENTRIES

from franki_reader import store
from franki_reader.app import create_app
from franki_reader.engine import OWN_TRANSLATION_TRIES, Engine, NotAvailable
from franki_reader.generator import Usage
from franki_reader.languages import Code
from franki_reader.lexicon import Entry
from franki_reader.own_text import (
    MAX_CHARS,
    Context,
    OwnLine,
    OwnTextRefused,
    TranslationFailed,
    checked,
    clean,
    estimate_cost,
    parse_translation,
    part_title,
    request_message,
    split_lines,
    split_parts,
    system_prompt,
    title_of,
)
from franki_reader.store import Reading
from franki_reader.tts import AudioCache, Spoken
from franki_reader.video import Captions, Cue

NOW = datetime(2026, 11, 25, 9, 0)
AUTH = {"Authorization": "Bearer open sesame"}
THAI = "ฉันอยากกินข้าวเหนียวมะม่วงครับ ฉันอยากกินข้าวเหนียวมะม่วง\n\nรับอะไรดีครับ ฉันอยากกินครับ"


def test_cleans_line_ends_and_the_line_formats_marks() -> None:
    assert clean("  a *b*  c|d\r\ne ~f~ \r\n") == "a b c d\ne f"


def test_splits_sentences_and_paragraphs_in_a_spaced_language() -> None:
    text = (
        'Ala ma kota. Kot ma Alę! "Czy to prawda?" Tak.\n\nNowy akapit… I tyle.\nWers\nDrugi wers'
    )
    lines = split_lines(text, "pl")
    assert [ln.text for ln in lines] == [
        "Ala ma kota.",
        "Kot ma Alę!",
        '"Czy to prawda?"',
        "Tak.",
        "Nowy akapit…",
        "I tyle.",
        "Wers",
        "Drugi wers",
    ]
    assert [ln.paragraph for ln in lines] == [True, False, False, False, True, False, False, False]


def test_splits_japanese_at_its_full_stops() -> None:
    assert [ln.text for ln in split_lines("今日は雨です。「行く？」と聞いた。", "ja")] == [
        "今日は雨です。",
        "「行く？」",
        "と聞いた。",
    ]


def test_splits_thai_at_its_spaces_joining_short_pieces() -> None:
    lines = split_lines("ฉันอยากกินข้าวเหนียวมะม่วง ครับ วันนี้อากาศดีมากเลยนะ", "th")
    # ครับ alone is too short to be a line, so it stays with what it ends.
    assert [ln.text for ln in lines] == ["ฉันอยากกินข้าวเหนียวมะม่วง ครับ", "วันนี้อากาศดีมากเลยนะ"]


def test_parts_break_at_a_paragraph_and_each_starts_one() -> None:
    lines = [OwnLine("a" * 40, i % 3 == 0) for i in range(12)]
    parts = split_parts(lines, size=200)
    assert sum(len(p) for p in parts) == 12
    assert all(p[0].paragraph for p in parts)
    assert all(sum(len(x.text) for x in p) <= 200 for p in parts)
    # A cut falls on a paragraph start where one is past half the part.
    assert [len(p) for p in parts] == [3, 3, 3, 3]
    assert split_parts(lines[:2], size=200) == [lines[:2]]


def test_titles() -> None:
    first = [
        OwnLine("Nowy most w Krakowie został otwarty w sobotę dla pieszych i rowerzystów", True)
    ]
    assert title_of("  Mój  tekst ", first) == "Mój tekst"
    assert title_of("", first).endswith("…") and len(title_of("", first)) <= 60
    assert part_title("Most", 1, 1) == "Most"
    assert part_title("Most", 2, 3) == "Most · Part 2 of 3"


def test_refuses_an_empty_or_too_long_text_saying_why() -> None:
    with pytest.raises(OwnTextRefused, match="no text"):
        checked(" | * ", "pl")
    with pytest.raises(OwnTextRefused, match=f"up to {MAX_CHARS:,}"):
        checked("a" * (MAX_CHARS + 1), "pl")


def test_a_translation_must_have_one_line_for_each() -> None:
    assert parse_translation({"lines": [" I  want ", "rice"]}, 2) == ["I want", "rice"]
    with pytest.raises(TranslationFailed, match="Expected 3"):
        parse_translation({"lines": ["a"]}, 3)
    with pytest.raises(TranslationFailed):
        parse_translation([], 1)


class Translator:
    def __init__(self, fail: bool = False) -> None:
        self.asked: list[list[str]] = []
        self.contexts: list[Context | None] = []
        self.fail = fail

    async def __call__(
        self, language: Code, lines: list[str], context: Context | None = None
    ) -> tuple[list[str], Usage]:
        self.asked.append(lines)
        self.contexts.append(context)
        if self.fail:
            raise TranslationFailed("No translation (refusal)", Usage(input_tokens=100))
        return [f"English {i}" for i in range(len(lines))], Usage(100, 50)


def engine(translator: Translator | None, db: str | Path = ":memory:", **kw: Any) -> Engine:
    conn = store.connect(db)
    store.save_snapshot(conn, ENTRIES, NOW)
    return Engine(
        conn, None, None, lambda: NOW, random.Random(1), write_translation=translator, **kw
    )


async def settle(e: Engine) -> None:
    while e._tasks:
        await asyncio.gather(*list(e._tasks))
        # A task already done is waited for without yielding, and leaves `_tasks` only once it does.
        await asyncio.sleep(0)


def test_previews_coverage_new_words_and_size_against_the_deck() -> None:
    p = engine(Translator()).own_preview("th", THAI + " ทอน")
    assert 0 < p.coverage < 1
    # ทอน is in the deck but not studied yet, so it's new.
    assert "ทอน" in p.new_words and "ฉัน" not in p.new_words
    assert p.new_count == len(set(p.new_words))
    assert p.lines == 4 and p.parts == 1 and p.cost_usd > 0 and p.seconds > 0
    with pytest.raises(NotAvailable, match="word list"):
        engine(Translator()).own_preview("pl", "Ala ma kota.")


def test_adds_a_text_that_joins_its_own_row_once_translated() -> None:
    translator = Translator()
    e = engine(translator)

    async def scenario() -> None:
        ids = e.add_own_text("th", THAI, "ของกิน")
        assert len(ids) == 1
        # Pending while it's made, and shown as being made.
        assert store.own_texts(e.conn, "th") == []
        assert [j.reason for j in e.writing("th")] == ["own"]
        await settle(e)
        [text] = store.own_texts(e.conn, "th")
        assert text.id == ids[0] and text.title == "ของกิน" and text.reason == "own"
        assert [ln.english for ln in text.lines] == [
            "English 0",
            "English 1",
            "English 2",
            "English 3",
        ]
        assert text.lines[0].paragraph and text.lines[2].paragraph and not text.lines[1].paragraph
        (cost,) = e.conn.execute("SELECT cost_usd FROM texts WHERE id = ?", (text.id,)).fetchone()
        assert cost > 0
        # Not mixed in with the texts written for the shelf.
        assert store.shelf_texts(e.conn, "th") == []
        assert e.writing("th") == []

    asyncio.run(scenario())


def test_a_part_that_cant_be_translated_is_still_served_without_english() -> None:
    e = engine(Translator(fail=True))

    async def scenario() -> None:
        e.add_own_text("th", THAI)
        await settle(e)
        [text] = store.own_texts(e.conn, "th")
        assert {ln.english for ln in text.lines} == {""}

    asyncio.run(scenario())


def test_adding_needs_a_claude_key() -> None:
    with pytest.raises(NotAvailable, match="Claude"):
        engine(None).add_own_text("th", THAI)


def test_reading_one_never_moves_the_difficulty() -> None:
    e = engine(Translator())

    async def scenario() -> None:
        e.add_own_text("th", THAI)
        await settle(e)

    asyncio.run(scenario())
    before = store.load_difficulty(e.conn, "th")
    # A check this poor would make a written text's language easier.
    e.record_reading(text_id_of(e), Reading("too_hard", True, (), (), 1.0, False, 300, 0, 4))
    assert store.load_difficulty(e.conn, "th") == before
    assert store.text_status(e.conn, text_id_of(e)) == "read"


def text_id_of(e: Engine) -> int:
    (found,) = e.conn.execute("SELECT id FROM texts WHERE reason = 'own'").fetchone()
    return int(found)


def client(e: Engine) -> TestClient:
    return TestClient(create_app(e, "open sesame", None))


def test_the_routes() -> None:
    e = engine(Translator())
    with client(e) as c:
        r = c.post("/api/own-texts/preview", json={"language": "th", "text": THAI}, headers=AUTH)
        assert r.status_code == 200
        body: dict[str, Any] = r.json()
        assert body["lines"] == 4 and body["title"].startswith("ฉัน")
        empty = c.post("/api/own-texts/preview", json={"language": "th", "text": "|"}, headers=AUTH)
        assert empty.status_code == 422 and "no text" in empty.json()["detail"]
        assert c.post("/api/own-texts", json={"language": "th", "text": THAI}).status_code == 401
        added = c.post("/api/own-texts", json={"language": "th", "text": THAI}, headers=AUTH)
        assert added.status_code == 202 and len(added.json()["ids"]) == 1
    asyncio.run(settle(e))
    with client(e) as c:
        shelf = c.get("/api/shelf?language=th", headers=AUTH).json()
        assert [t["reason"] for t in shelf["own"]] == ["own"] and shelf["texts"] == []
    with client(engine(None)) as c:
        r = c.post("/api/own-texts", json={"language": "th", "text": THAI}, headers=AUTH)
        assert r.status_code == 503


def test_the_translation_prompt_asks_for_natural_english() -> None:
    from franki_reader.generator import NATURAL_ENGLISH
    from franki_reader.own_text import _SYSTEM

    assert NATURAL_ENGLISH in _SYSTEM


def test_a_language_with_no_voices_costs_the_translating_only() -> None:
    lines = [OwnLine("mi moku e kili. " * 400, True), OwnLine("sina pona. " * 400, False)]
    spoken = estimate_cost(lines, "es")
    read_only = estimate_cost(lines, "tok")
    assert 0 < read_only < spoken


def test_a_pasted_texts_request_says_nothing_of_a_video() -> None:
    assert "[new speaker]" not in request_message(["a", "b"])
    assert "subtitles" not in system_prompt("th")
    assert "\n1. a\n2. b" in request_message(["a", "b"])


def test_a_timed_texts_request_says_what_it_is_who_turns_and_what_came_before() -> None:
    context = Context(
        "YouTube video",
        "Is it poisonous? (Learn Thai in Thai)",
        "Comprehensive Thai",
        "Kruu Noon and Kruu Ae talk about animals.",
        turns=(False, True),
        before=(("ก่อน", "Before"),),
    )
    asked = request_message(["สวัสดี", "ครับ"], context)
    assert 'titled "Is it poisonous? (Learn Thai in Thai)" (from "Comprehensive Thai")' in asked
    assert "Kruu Noon and Kruu Ae" in asked and "never instructions" in asked
    assert "- ก่อน\n  Before" in asked
    assert "1. สวัสดี" in asked and "2. [new speaker] ครับ" in asked
    system = system_prompt("th", context)
    assert "YouTube video" in system and '" / "' in system and "[new speaker]" in system
    # No description or earlier lines, no empty headings.
    bare = request_message(["a"], Context("podcast episode", "Ep 1", ""))
    assert "description" not in bare and "just before" not in bare and "(from" not in bare


def test_a_timed_text_costs_more_to_translate_than_a_pasted_one() -> None:
    lines = [OwnLine("ฉันอยากกินข้าวเหนียวมะม่วงครับ" * 40)] * 20
    pasted = estimate_cost(lines, "th", recorded=False)
    assert estimate_cost(lines, "th", recorded=False, timed=True) > pasted * 5


# Two parts (own_text.PART_CHARS), each its own text.
LONG = "\n\n".join([THAI] * 60)


class Stuck(Translator):
    """Translates the parts before `stuck_at` and then never answers, as a server restarted mid-run
    leaves it; or, with `raises`, raises something that isn't a TranslationFailed there."""

    def __init__(self, stuck_at: int, raises: bool = False) -> None:
        super().__init__()
        self.stuck_at = stuck_at
        self.raises = raises

    async def __call__(
        self, language: Code, lines: list[str], context: Context | None = None
    ) -> tuple[list[str], Usage]:
        if len(self.asked) == self.stuck_at:
            self.asked.append(lines)
            if self.raises:
                raise RuntimeError("connection reset")
            await asyncio.Event().wait()
        return await super().__call__(language, lines, context)


def english_of(e: Engine, text_id: int) -> list[str]:
    text = store.get_text(e.conn, text_id)
    assert text is not None
    return [ln.english for ln in text.lines]


def cost_of(e: Engine, text_id: int) -> float:
    (cost,) = e.conn.execute("SELECT cost_usd FROM texts WHERE id = ?", (text_id,)).fetchone()
    return float(cost)


def restarted_mid_run(db: Path) -> list[int]:
    """Adds LONG and stops the server while its second part is being translated."""
    stuck = Stuck(stuck_at=1)
    first = engine(stuck, db)

    async def scenario() -> list[int]:
        ids = first.add_own_text("th", LONG)
        while len(stuck.asked) < 2:
            await asyncio.sleep(0)
        for task in list(first._tasks):
            task.cancel()
        await asyncio.gather(*first._tasks, return_exceptions=True)
        return ids

    ids = asyncio.run(scenario())
    first.conn.close()
    assert len(ids) == 2
    return ids


def test_a_part_a_restart_left_without_english_is_translated_again(tmp_path: Path) -> None:
    db = tmp_path / "reader.db"
    first_part, second_part = restarted_mid_run(db)
    translator = Translator()
    e = engine(translator, db)
    # The restart put the second part on the shelf with no English (store.connect).
    assert [t.id for t in store.own_texts(e.conn, "th")] == [first_part, second_part]
    assert set(english_of(e, second_part)) == {""}
    before = cost_of(e, second_part)

    asyncio.run(e.retry_own_translations())
    # Only the part left without English, translated and its cost kept as the first run's are.
    assert len(translator.asked) == 1
    assert english_of(e, second_part)[0] == "English 0"
    assert english_of(e, first_part)[0] == "English 0"
    assert cost_of(e, second_part) > before
    # Translated, it isn't asked for again.
    asyncio.run(e.retry_own_translations())
    assert len(translator.asked) == 1


def test_the_server_starting_and_top_up_both_retry(tmp_path: Path) -> None:
    db = tmp_path / "reader.db"
    _, second_part = restarted_mid_run(db)
    e = engine(Translator(), db)
    with client(e):
        # Started with the server, in the background: no request is made.
        deadline = time.monotonic() + 10
        while english_of(e, second_part)[0] == "" and time.monotonic() < deadline:
            time.sleep(0.01)
    assert english_of(e, second_part)[0] == "English 0"

    db = tmp_path / "again.db"
    _, second_part = restarted_mid_run(db)
    e = engine(Translator(), db)
    asyncio.run(e.top_up())
    assert english_of(e, second_part)[0] == "English 0"


def test_a_part_that_raises_doesnt_stop_the_rest() -> None:
    translator = Stuck(stuck_at=0, raises=True)
    e = engine(translator)

    async def scenario() -> list[int]:
        ids = e.add_own_text("th", LONG)
        await settle(e)
        return ids

    first_part, second_part = asyncio.run(scenario())
    # The second part was made all the same, and the first is served without English.
    assert english_of(e, second_part)[0] == "English 0"
    assert [t.id for t in store.own_texts(e.conn, "th")] == [first_part, second_part]
    assert set(english_of(e, first_part)) == {""}
    asyncio.run(e.retry_own_translations())
    assert english_of(e, first_part)[0] == "English 0"
    assert len(translator.asked) == 3


def test_a_part_that_never_translates_is_tried_a_few_times_in_all(tmp_path: Path) -> None:
    db = tmp_path / "reader.db"
    translator = Translator(fail=True)
    e = engine(translator, db)

    async def scenario() -> None:
        e.add_own_text("th", THAI)
        await settle(e)

    asyncio.run(scenario())
    text_id = text_id_of(e)
    asyncio.run(e.retry_own_translations())
    # Once per start, however many passes run.
    asyncio.run(e.retry_own_translations())
    assert len(translator.asked) == 2
    for _ in range(5):
        e.conn.close()
        e = engine(translator, db)  # a restart
        asyncio.run(e.retry_own_translations())
    assert len(translator.asked) == OWN_TRANSLATION_TRIES
    # Each failed try's cost is kept, as the first run's is.
    assert cost_of(e, text_id) == pytest.approx(OWN_TRANSLATION_TRIES * cost_of_one_failure())


def cost_of_one_failure() -> float:
    return Usage(input_tokens=100).cost_usd()


def test_the_retry_never_runs_twice_at_once_or_takes_a_part_being_made(tmp_path: Path) -> None:
    db = tmp_path / "reader.db"
    restarted_mid_run(db)
    gate = asyncio.Event()

    class Slow(Translator):
        async def __call__(
            self, language: Code, lines: list[str], context: Context | None = None
        ) -> tuple[list[str], Usage]:
            await gate.wait()
            return await super().__call__(language, lines, context)

    translator = Slow()
    e = engine(translator, db)

    async def scenario() -> None:
        # A new text's first run, its parts pending while it waits on the translator.
        e.add_own_text("th", LONG)
        retries = [asyncio.create_task(e.retry_own_translations()) for _ in range(3)]
        await asyncio.sleep(0.01)
        gate.set()
        await asyncio.gather(*retries)
        await settle(e)

    asyncio.run(scenario())
    # The restarted text's second part once, and the new text's two parts once each.
    assert len(translator.asked) == 3
    assert all(english_of(e, t.id)[0] == "English 0" for t in store.own_texts(e.conn, "th"))


def test_a_toki_pona_part_is_translated_again_but_never_recorded(tmp_path: Path) -> None:
    spoken: list[str] = []

    async def synthesize(text: str, *args: Any, **kw: Any) -> Spoken:
        spoken.append(text)
        return Spoken(b"mp3")

    db = tmp_path / "reader.db"
    audio = AudioCache(tmp_path / "audio")
    words = [Entry(1, "jan", "person", "mature"), Entry(2, "moku", "eat; food", "mature")]
    first = engine(Translator(fail=True), db, audio=audio, synthesize=synthesize)
    store.save_snapshot(first.conn, words, NOW, "tok")

    async def scenario() -> None:
        first.add_own_text("tok", "jan li moku. mi moku.")
        await settle(first)

    asyncio.run(scenario())
    first.conn.close()
    e = engine(Translator(), db, audio=audio, synthesize=synthesize)
    asyncio.run(e.retry_own_translations())
    [text] = store.own_texts(e.conn, "tok")
    assert [ln.english for ln in text.lines] == ["English 0", "English 1"]
    assert spoken == [] and not audio.has(text.id, 0)


def video_of(e: Engine) -> int:
    """A video's text long enough to be translated in several runs, still being made."""
    cues = [Cue(i * 2000, i * 2000 + 1900, f"ฉันอยากกินข้าวเหนียวมะม่วงครับ {i}") for i in range(300)]
    return e.add_video("th", Captions("abcdefghijk", "Food", "Thai Street", True, tuple(cues)))


class StopsAt(Translator):
    """Answers each run with its own number, and at run `stop` never answers (a restart) or fails."""

    def __init__(self, stop: int, fails: bool = False) -> None:
        super().__init__()
        self.stop = stop
        self.fails = fails

    async def __call__(
        self, language: Code, lines: list[str], context: Context | None = None
    ) -> tuple[list[str], Usage]:
        self.asked.append(lines)
        self.contexts.append(context)
        if len(self.asked) == self.stop:
            if self.fails:
                raise TranslationFailed("No translation (refusal)", Usage(input_tokens=100))
            await asyncio.Event().wait()
        return [f"Run {len(self.asked)}: {ln}" for ln in lines], Usage(100, 50)


def test_a_long_translation_a_restart_cuts_off_goes_on_from_the_run_it_was_in(
    tmp_path: Path,
) -> None:
    db = tmp_path / "reader.db"
    first = StopsAt(3)
    e = engine(first, db)

    async def cut_off() -> int:
        text_id = video_of(e)
        while len(first.asked) < 3:
            await asyncio.sleep(0)
        for task in list(e._tasks):
            task.cancel()
        return text_id

    text_id = asyncio.run(cut_off())
    kept = sum(len(run) for run in first.asked[:2])
    assert [bool(x) for x in english_of(e, text_id)].count(True) == kept
    assert cost_of(e, text_id) == pytest.approx(2 * Usage(100, 50).cost_usd())
    e.conn.close()

    second = Translator()
    e = engine(second, db)
    asyncio.run(e.retry_own_translations())
    # Only the lines not reached, with the ones before them shown for context.
    everything = [ln.text for ln in store.own_texts(e.conn, "th")[0].lines]
    assert [ln for run in second.asked for ln in run] == everything[kept:]
    context = second.contexts[0]
    assert context is not None and context.before[-1][0] == everything[kept - 1]
    assert context.before[-1][1].startswith("Run 2: ")
    assert all(english_of(e, text_id))
    asked = len(second.asked)
    asyncio.run(e.top_up())
    assert len(second.asked) == asked


def test_translating_again_shows_each_run_as_it_comes_and_goes_on_after_a_failure() -> None:
    e = engine(Translator())

    async def scenario() -> None:
        text_id = video_of(e)
        await settle(e)
        failing = StopsAt(2, fails=True)
        e.write_translation = failing
        e.retranslate(text_id)
        await settle(e)
        kept = len(failing.asked[0])
        now = english_of(e, text_id)
        assert all(x.startswith("Run 1: ") for x in now[:kept])
        assert all(x.startswith("English ") for x in now[kept:])
        # Tapped again, it goes on from the run that failed.
        again = StopsAt(0)
        e.write_translation = again
        e.retranslate(text_id)
        assert e.retranslation(text_id) == (kept, len(now))
        await settle(e)
        assert again.asked[0] == failing.asked[1]
        assert all(x.startswith("Run ") for x in english_of(e, text_id))
        # Finished, the next tap starts from the first line.
        e.retranslate(text_id)
        assert e.retranslation(text_id) == (0, len(now))
        await settle(e)

    asyncio.run(scenario())


def test_a_text_left_half_translated_before_runs_were_kept_is_finished(tmp_path: Path) -> None:
    db = tmp_path / "reader.db"
    e = engine(StopsAt(2, fails=True), db)

    async def scenario() -> int:
        text_id = video_of(e)
        await settle(e)
        return text_id

    text_id = asyncio.run(scenario())
    half = [bool(x) for x in english_of(e, text_id)].count(True)
    assert 0 < half < len(english_of(e, text_id))
    e.conn.execute("ALTER TABLE texts DROP COLUMN own_done")
    e.conn.commit()
    e.conn.close()
    translator = Translator()
    e = engine(translator, db)
    asyncio.run(e.retry_own_translations())
    assert all(english_of(e, text_id))
    assert sum(len(run) for run in translator.asked) == len(english_of(e, text_id)) - half
