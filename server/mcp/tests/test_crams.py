"""Crams: the rules the tools hold an addition to, and listing, reading and adding to one, against a real Anki server."""

from __future__ import annotations

from datetime import date, datetime

import pytest

from anki.collection import Collection  # noqa: F401 - first, for the anki package's imports
from conftest import call, call_error
from franki_mcp import crams, speaker
from mcp.server.mcpserver.exceptions import ToolError

pytestmark = pytest.mark.anyio

TRIVIA = "🧠 Trivia"
LINE = {"text": "ไปเที่ยวเชียงใหม่", "english": "I went to Chiang Mai."}


def cram(cid: str, **over) -> dict:
    """A cram as the app saves one (src/core/cram.ts `Cram`)."""
    return {"id": cid, "name": cid, "date": "2026-12-02", "createdAt": "2026-11-29T09:00:00.000Z", "addNew": True, "rounds": [], **over}


def test_a_line_is_compared_as_the_app_compares_it():
    assert crams.text_key("  Hello   World ") == "hello world"
    assert crams.text_key("é") == crams.text_key("é")


def test_a_card_asked_for_is_being_written_until_a_note_of_the_cram_has_its_word():
    asked = [{"text": "หัวหน้า", "english": "boss"}, {"text": "Project ", "english": "project"}, {"text": "ใหม่", "english": "new"}]
    assert crams.pending_requests(cram("a", requested=asked), ["หัวหน้า", "project"]) == [asked[2]]
    assert crams.pending_requests(cram("a"), ["หัวหน้า"]) == []


def test_a_title_the_cram_has_gets_a_number():
    assert crams.free_title("Race day", ["Other"]) == "Race day"
    assert crams.free_title("Race day", ["race DAY", "Race day 2"]) == "Race day 3"


def test_the_study_day_starts_at_the_rollover_and_says_where_a_cram_is():
    assert crams.study_day(datetime(2026, 12, 2, 3), 4) == date(2026, 12, 1)
    assert crams.study_day(datetime(2026, 12, 2, 5), 4) == date(2026, 12, 2)
    day = date(2026, 12, 2)
    assert crams.status_of(cram("a"), day) == "today"
    assert crams.status_of(cram("a", date="2026-12-01"), day) == "over"
    assert crams.status_of(cram("a", date="2026-12-05"), day) == "upcoming"
    assert crams.status_of(cram("a", date="2026-12-01", finishedAt="x"), day) == "finished"


def test_a_cram_is_found_by_id_or_by_an_open_ones_name():
    all_ = [cram("thai-1", name="Thai lesson"), cram("thai-2", name="Thai lesson"), cram("pl", name="Polish"), cram("old", name="Old", finishedAt="x")]
    assert crams.find_cram(all_, "pl")["id"] == "pl"
    assert crams.find_cram(all_, "polish")["id"] == "pl"
    with pytest.raises(ToolError, match="thai-1, thai-2"):
        crams.find_cram(all_, "Thai lesson")
    with pytest.raises(ToolError, match="The open ones"):
        crams.find_cram(all_, "Old")


def test_only_an_object_under_its_own_id_is_a_cram():
    stored = {"a": cram("a"), "b": cram("other"), "c": {"id": "c"}, "d": "nope"}
    assert [c["id"] for c in crams.crams_of(stored)] == ["a"]


def test_a_talking_point_is_kept_as_the_app_keeps_one_or_refused_with_every_problem():
    talk, problems = crams.talking_point(' "Chiang Mai." ', [LINE], [{"question": LINE, "answer": LINE}], [])
    assert problems == []
    assert talk == {"title": "Chiang Mai", "questions": [], "expects": [{"question": LINE, "answer": LINE}], "says": [LINE]}
    _, problems = crams.talking_point("", [{"text": "x"}, "nope"], [{"question": LINE}], [])
    # No title, two lines without both parts, an answer missing, and so no usable line at all.
    assert len(problems) == 5
    assert crams.talking_point("Empty", [], [], [])[1] == ["Give at least one line: something to say, a question they may ask with an answer, or a question to ask."]
    assert "longer than 200" in crams.talking_point("Long", [{"text": "x" * 201, "english": "y"}], [], [])[1][0]


def test_a_question_id_is_never_one_thats_taken(monkeypatch):
    monkeypatch.setattr(crams.time, "time", lambda: 1_800_000_000.0)
    draws = iter("aaaa" + "aaaa" + "bbbb")
    monkeypatch.setattr(crams.random, "choice", lambda _: next(draws))
    first = crams.question_id(set())
    assert first.endswith("aaaa")
    assert crams.question_id({first}) == first[:-4] + "bbbb"


def test_a_question_id_is_the_apps_shape():
    qid = crams.question_id(set())
    assert len(qid) > 4 and qid.isalnum() and qid == qid.lower()


async def seed(cm, *items: dict, tagged: str | None = None) -> None:
    def write(col):
        col.set_config(crams.CRAMS_KEY, {c["id"]: c for c in items})
        if tagged:
            note = col.new_note(col.models.by_name("Basic"))
            note["Front"], note["Back"] = "<b>ตลาด</b>", "market"
            note.tags = [f"cram::{tagged}"]
            col.add_note(note, col.decks.id_for_name(TRIVIA))
    await cm.write(write)


async def test_lists_and_reads_a_cram_with_its_words(client, cm):
    asked = [{"text": "ตลาด", "english": "market"}, {"text": "ข้าว", "english": "rice"}]
    await seed(cm, cram("thai-lesson", name="Thai lesson", language="th", themes=[{"title": "Race", "questions": [], "story": LINE}], requested=asked),
               cram("done", finishedAt="2026-11-20T10:00:00.000Z"), tagged="thai-lesson")
    listed = await call(client, "list_crams")
    assert [c["id"] for c in listed["crams"]] == ["thai-lesson"]
    [c] = listed["crams"]
    assert (c["tag"], c["words"], c["talking_points"]) == ("cram::thai-lesson", 1, ["Race"])
    # ตลาด's note is in the cram, so only ข้าว is still being written, as the app counts it (`pendingRequests`).
    assert c["being_written"] == 1
    assert [c["id"] for c in (await call(client, "list_crams", include_finished=True))["crams"]] == ["thai-lesson", "done"]
    full = await call(client, "get_cram", cram="Thai lesson")
    assert full["words"][0]["entry"] == "ตลาด" and full["words"][0]["meaning"] == "market"
    assert full["being_written"] == [asked[1]]
    # A talking point kept before `says` reads its story as its one line, as the app does.
    assert full["talking_points"][0]["say"] == [LINE]
    assert "No cram" in await call_error(client, "get_cram", cram="nowhere")


async def test_adds_a_talking_point_questions_and_phrases_where_the_app_and_other_devices_read_them(client, cm, desktop):
    await seed(cm, cram("thai-lesson", themes=[{"title": "Chiang Mai", "questions": []}], questions=[{"id": "q1", "text": "How do I say it went well?"}]))
    out = await call(client, "add_talking_point", cram="thai-lesson", title="Chiang Mai", say=[LINE], you_ask=[LINE])
    assert out["talking_point"]["title"] == "Chiang Mai 2"
    assert "sync" in out["next"]
    assert "Nothing was saved" in await call_error(client, "add_talking_point", cram="thai-lesson", title="X", say=[{"text": "only text"}])
    q = await call(client, "add_cram_questions", cram="thai-lesson", questions=["how do I say  it went well?", "What's the classifier for cats?"])
    assert q["added"] == ["What's the classifier for cats?"] and q["already_there"] == ["how do I say it went well?"]
    p = await call(client, "add_cram_phrases", cram="thai-lesson", phrases=[{**LINE, "reading": "pai thîao"}, LINE])
    assert p["added"] == [LINE["text"]] and p["already_there"] == [LINE["text"]]
    stored = await cm.read(lambda col: col.get_config(crams.CRAMS_KEY, {}))
    saved = stored["thai-lesson"]
    assert [t["title"] for t in saved["themes"]] == ["Chiang Mai", "Chiang Mai 2"]
    assert saved["themes"][1] == {"title": "Chiang Mai 2", "questions": [LINE], "says": [LINE]}
    assert [q["text"] for q in saved["questions"]] == ["How do I say it went well?", "What's the classifier for cats?"]
    assert saved["phrases"] == [{**LINE, "reading": "pai thîao"}]
    # The other device keeps the value as it is, under the key the phone reads (src/anki/crams.ts).
    desktop.run("sync")
    col = Collection(str(desktop.path))
    try:
        assert col.get_config("frankiCrams")["thai-lesson"]["themes"][1]["title"] == "Chiang Mai 2"
    finally:
        col.close()


async def test_a_full_cram_and_a_finished_one(client, cm):
    full = [{"text": f"p{i}", "english": "p"} for i in range(crams.MAX_PHRASES)]
    await seed(cm, cram("full", phrases=full), cram("done", finishedAt="2026-11-20T10:00:00.000Z"))
    p = await call(client, "add_cram_phrases", cram="full", phrases=[LINE])
    assert p["added"] == [] and p["did_not_fit"] == [LINE["text"]]
    assert "is finished" in await call_error(client, "add_cram_questions", cram="done", questions=["Anything?"])


def test_a_crams_lines_are_listed_and_checked_off_as_the_app_does():
    c = cram("a", themes=[{"title": "Work", "says": [LINE], "expects": [{"question": {"text": "งานยุ่งไหม", "english": "Busy?"},
                                                                          "answer": {"text": "ยุ่งนิดหน่อย", "english": "A little."}}],
                           "questions": [{"text": "คุณล่ะ", "english": "And you?"}]}],
             phrases=[{"text": "อร่อยมาก", "english": "Really tasty"}])
    lines = crams.cram_lines(c)
    # The ids are the app's (`lineRoundId`, `phraseRoundId`), so a mark made here is the one lesson mode reads.
    assert [(l["kind"], l["id"]) for l in lines] == [("say", f"line:{LINE['text']}"), ("answer", "line:ยุ่งนิดหน่อย"), ("ask", "line:คุณล่ะ"), ("phrase", "phrase:อร่อยมาก")]
    assert crams.find_line(lines, "a LITTLE.")["kind"] == "answer"
    assert crams.find_line(lines, "nothing") is None
    marked = c
    for line in lines:
        marked = crams.with_line_said(marked, line)
    assert marked["saidLines"] == [f"line:{LINE['text']}", "line:ยุ่งนิดหน่อย"]
    assert marked["themes"][0]["asked"] == ["คุณล่ะ"] and marked["usedPhrases"] == ["อร่อยมาก"]
    assert all(crams.line_said(marked, l) for l in lines)
    assert crams.with_line_said(marked, lines[0]) == marked


async def test_takes_lesson_notes_during_the_call(client, cm):
    talk = {"title": "Work", "says": [LINE, {"text": "ผมต้องเตรียมตัว", "english": "I need to get ready."}], "questions": []}
    await seed(cm, cram("thai-lesson", themes=[talk], questions=[{"id": "q1", "text": "How do I say busy?"}], captured=["ตลาด"]))
    out = await call(client, "take_lesson_notes", cram="thai-lesson", jotted=["กดดัน", "ตลาด"], lines_said=["I went to Chiang Mai.", "something else"],
                     questions_asked=["how do i say busy?", "Unplanned?"], notes="Use เพิ่ง before the verb.")
    assert out["jotted"] == ["กดดัน"] and out["already_jotted"] == ["ตลาด"]
    assert out["lines_said"] == [LINE["text"]] and out["lines_not_found"] == ["something else"]
    assert [l["english"] for l in out["the_cram_lines"]] == ["I went to Chiang Mai.", "I need to get ready."]
    assert out["questions_asked"] == ["how do i say busy?"] and out["questions_not_found"] == ["Unplanned?"]
    await call(client, "take_lesson_notes", cram="thai-lesson", notes="Tutor: กดดัน is pressure.")
    full = await call(client, "get_cram", cram="thai-lesson")
    assert full["jotted_in_lesson"] == ["ตลาด", "กดดัน"]
    assert full["lines_said"] == [LINE["text"]]
    assert full["questions_to_ask"] == [{"text": "How do I say busy?", "asked": True}]
    assert full["lesson_notes"] == "Use เพิ่ง before the verb.\nTutor: กดดัน is pressure."
    assert full["from_last_lesson"] is None
    stored = (await cm.read(lambda col: col.get_config(crams.CRAMS_KEY, {})))["thai-lesson"]
    assert stored["saidLines"] == [f"line:{crams.text_key(LINE['text'])}"]
    assert "Give something" in await call_error(client, "take_lesson_notes", cram="thai-lesson")
    await seed(cm, cram("done", finishedAt="2026-11-20T10:00:00.000Z"))
    assert "is finished" in await call_error(client, "take_lesson_notes", cram="done", notes="x")


async def test_shows_what_was_brought_in_from_the_last_lesson(client, cm):
    last = {"from": "Thai lesson", "words": ["ยังไม่"], "notes": "Not yet: ยังไม่ before the verb."}
    await seed(cm, cram("next-lesson", lastLesson=last))
    assert (await call(client, "get_cram", cram="next-lesson"))["from_last_lesson"] == last



async def test_a_cram_says_which_forms_the_learners_own_lines_take(client, cm):
    await seed(cm, cram("polish", language="pl"), cram("thai", language="th"), cram("german", language="de"))
    # Not chosen yet: Polish asks for no form that changes, Thai for a man's, as Franki does.
    assert "no form that changes" in (await call(client, "get_cram", cram="polish"))["learner"]
    assert "ครับ" in (await call(client, "get_cram", cram="thai"))["learner"]
    await cm.write(lambda col: col.set_config(speaker.SPEAKER_KEY, "feminine"))
    assert "feminine forms" in (await call(client, "get_cram", cram="polish"))["learner"]
    assert "ค่ะ" in (await call(client, "get_cram", cram="thai"))["learner"]
    # A language whose forms don't change with the speaker has nothing to say.
    assert "learner" not in await call(client, "get_cram", cram="german")
