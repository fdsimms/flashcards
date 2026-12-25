"""An episode written with the course unit under way (course_unit.py), and what a character asks the
learner after it (character_asks.py)."""

import json
import random
import time
from dataclasses import replace
from datetime import timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from franki_speech import Part
from scripted import ENTRIES, IN_RANGE, ScriptedModel
from test_app import AUTH, started
from test_engine import NOW, Clock, FakeVoice, reading, run, settle
from test_generator import FakeClient, finish, response

from franki_reader import character_asks, course_unit, store
from franki_reader.app import create_app
from franki_reader.cast import CastVoice
from franki_reader.character_asks import AsksRequest, Person, claude_asks
from franki_reader.comprehension import Answer, Question, most, request_message
from franki_reader.course_unit import CourseUnit
from franki_reader.editor import EditFailed
from franki_reader.engine import Engine
from franki_reader.generator import TextRequest, Usage
from franki_reader.generator import request_message as text_message
from franki_reader.languages import LANGUAGES
from franki_reader.lexicon import Entry
from franki_reader.tts import AudioCache, Spoken

EATING = CourseUnit(
    "th-eat",
    "Eating out",
    "order food at a stall",
    "A noodle stall at lunchtime",
    ("กิน", "ข้าวเหนียวมะม่วง", "ทอน"),
)
NOI = Person("Noi", "Noi", "male")
COST = Usage(1_000_000, 0, 0, 0)  # $2


def asked(**changes: Any) -> dict[str, Any]:
    return {
        "speaker": "Noi",
        "place": "You stop at Noi's stall.",
        "lines": [
            {"text": "ผมอยากกินข้าวเหนียวมะม่วงครับ", "english": "I want mango sticky rice."},
            {"text": "รับอะไรดีครับ", "english": "What would you like?"},
        ],
        **changes,
    }


class Asker:
    def __init__(self, *answers: Any) -> None:
        self.answers, self.requests = list(answers), list[AsksRequest]()

    async def __call__(self, request: AsksRequest) -> tuple[Any, Usage]:
        self.requests.append(request)
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer, COST


class Parts:
    def __init__(self) -> None:
        self.calls: list[list[Part]] = []

    async def __call__(self, parts: list[Part], language: str, rate: float = 1.0) -> Spoken:
        self.calls.append(parts)
        return Spoken(b"parts")


STORY = {
    **IN_RANGE,
    "series": "Noi's stall",
    "cast": "Noi sells noodles.",
    "recap": "Noi opens.",
    "speakers": [{"name": "Noi", "gender": "male", "age": "elder"}],
}


def unit_engine(tmp_path: Path, asker: Asker | None = None) -> tuple[Engine, ScriptedModel]:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, ENTRIES, NOW)
    model = ScriptedModel(STORY)
    engine = Engine(
        conn,
        model.ask_for,
        None,
        Clock(),
        random.Random(1),
        synthesize=FakeVoice(),
        synthesize_parts=Parts(),
        audio=AudioCache(tmp_path),
        write_asks=asker,
    )
    return engine, model


def first_episode(engine: Engine) -> store.StoredText:
    async def start() -> int:
        story = engine.start_story("a noodle stall")
        await settle(engine)
        return story.id

    episode = store.waiting_episode(engine.conn, run(start))
    assert episode is not None
    return episode


# ==== The unit ====


def test_the_unit_under_way_is_kept_for_its_language_until_it_changes(tmp_path: Path) -> None:
    engine, _ = unit_engine(tmp_path)
    c: TestClient = started(create_app(engine, "open sesame"))
    body = {
        "language": "th",
        "unit": {
            "id": "th-eat",
            "title": "Eating out",
            "goal": "order food at a stall.",
            "scene": "A noodle stall at lunchtime",
            "words": ["กิน", " ข้าวเหนียวมะม่วง ", "กิน", "", "ทอน"],
        },
    }
    assert c.put("/api/course-unit", json=body).status_code == 401
    assert c.put("/api/course-unit", json=body, headers=AUTH).status_code == 204
    assert course_unit.load(engine.conn, "th") == EATING
    assert course_unit.load(engine.conn, "pl") is None
    nothing = {"language": "th", "unit": None}
    assert c.put("/api/course-unit", json=nothing, headers=AUTH).status_code == 204
    assert course_unit.load(engine.conn, "th") is None


def test_the_pinned_storys_next_episode_is_written_with_the_unit(tmp_path: Path) -> None:
    engine, model = unit_engine(tmp_path)
    course_unit.save(engine.conn, "th", EATING, NOW)
    episode = first_episode(engine)
    assert episode.unit == "th-eat"
    message = model.messages_seen[0][0]["content"]
    assert 'a unit called "Eating out". By the unit\'s end they can: order food at a stall.' in (
        message
    )
    # A word not studied yet isn't offered: it would be a new word, counted against the text.
    assert "The unit's words they know: กิน, ข้าวเหนียวมะม่วง." in message
    assert "The unit's scene is: A noodle stall at lunchtime." in message
    assert "hears lines 1 to 3 before they see any" in message

    # Another story running beside it isn't the course's.
    other = store.start_story(engine.conn, "th", "a haunted house", NOW)
    run(engine.top_up)
    beside = store.waiting_episode(engine.conn, other.id)
    assert beside is not None and beside.unit == ""


def test_an_episode_with_no_unit_under_way_is_written_as_before(tmp_path: Path) -> None:
    asker = Asker()
    engine, model = unit_engine(tmp_path, asker)
    episode = first_episode(engine)
    assert episode.unit == "" and episode.asks is None and not asker.requests
    assert "learner's course" not in model.messages_seen[0][0]["content"]


def word(text: str, **changes: Any) -> Entry:
    return replace(Entry(1, text, text, "young", due_in=9), **changes)


def test_the_units_words_are_offered_first_and_never_one_waiting_for_its_review() -> None:
    own = [word(f"own{i}", note_id=i) for i in range(10)]
    rest = [word(f"rest{i}", note_id=100 + i) for i in range(20)]
    due = word("due", note_id=50, due=True, due_in=0)
    unit = CourseUnit("u", "", "", "", (*(e.text for e in own), "due", "unmet"))
    entries = [*rest, due, *own, word("unmet", note_id=60, tier="unreviewed")]

    assert course_unit.usable(unit, entries, 0).words == tuple(e.text for e in own)
    picked = course_unit.choices(unit, entries, random.Random(1), {}, 0, (), False)
    assert {e.text for e in picked} == {e.text for e in own}
    # With few of its own, others fill the choice up, after them.
    few = replace(unit, words=("own1", "own2"))
    picked = course_unit.choices(few, entries, random.Random(1), {}, 0, (), False)
    assert {e.text for e in picked[:2]} == {"own1", "own2"} and len(picked) == 15


def test_a_unit_text_for_a_language_with_no_story_says_so_without_a_scene_line() -> None:
    message = text_message(TextRequest("A noodle stall", unit=EATING))
    assert "this text is also their reading for a unit" in message
    assert "The unit's scene is" not in message


def test_a_unit_text_asked_for_by_its_scene_is_the_units_own(tmp_path: Path) -> None:
    asker = Asker(asked(speaker="Vendor"))
    engine, _ = unit_engine(tmp_path, asker)
    engine.ask_for = ScriptedModel(IN_RANGE).ask_for
    c: TestClient = started(create_app(engine, "open sesame"))
    body = {
        "language": "th",
        "scene": "A noodle stall at lunchtime",
        "words": ["กิน", "ข้าวเหนียวมะม่วง"],
        "form": "dialogue",
    }

    def ask(**more: Any) -> Any:
        for _ in range(200):
            r = c.post("/api/unit-check", json={**body, **more}, headers=AUTH)
            if r.status_code == 200:
                return r.json()
            assert r.status_code == 202
            time.sleep(0.02)
        raise AssertionError("never written")

    text = ask(unit="th-eat")
    assert text["unit"] == "th-eat" and text["reason"] == "check"
    assert text["asks"]["name"] == "Vendor" and [ln["line"] for ln in text["asks"]["lines"]] == [
        2,
        3,
    ]
    # Still waiting to be read, it comes back when more of the unit's words have been started since.
    assert ask(unit="th-eat", words=["กิน"])["id"] == text["id"]


# ==== Questions on the opening ====


def question(line: int) -> Question:
    return Question(line, f"q{line}", "", (Answer("a", "a"),) * 4, 0)


def test_a_unit_text_keeps_as_many_questions_on_its_opening_as_on_the_rest() -> None:
    written = tuple(question(i) for i in (5, 0, 6, 1, 7, 2, 8))
    assert [q.line for q in most(written, 3)] == [0, 1, 2, 5, 6, 7]
    assert [q.line for q in most(written)] == [5, 0, 6]


def test_the_opening_is_asked_about_only_for_a_unit_text() -> None:
    message = request_message("th", (), 3)
    assert "Write 8 multiple-choice" in message and "Lines 1 to 3 are played" in message
    assert "3 of the questions are about those lines" in message
    assert "The other 5 are about later lines" in message
    plain = request_message("th", ())
    assert "Write 5 multiple-choice" in plain and "are played" not in plain


# ==== What a character asks ====


def test_a_character_asks_two_questions_in_their_own_voice(tmp_path: Path) -> None:
    asker = Asker(asked())
    engine, _ = unit_engine(tmp_path, asker)
    course_unit.save(engine.conn, "th", EATING, NOW)
    episode = first_episode(engine)
    asks = episode.asks
    assert asks is not None and (asks.name, asks.place) == ("Noi", "You stop at Noi's stall")
    (request,) = asker.requests
    assert request.people == (NOI,) and request.unit.words == ("กิน", "ข้าวเหนียวมะม่วง")

    story = store.get_story(engine.conn, episode.story_id or 0)
    assert story is not None
    voice = story.voices["Noi"]
    parts = engine.synthesize_parts
    assert isinstance(parts, Parts)
    # An elder's pitch comes with the voice; recorded with the text, past its last line.
    assert parts.calls[-1] == [Part("รับอะไรดีครับ", voice.voice, voice.pitch)]
    assert episode.spoken == 4 and engine.has_audio(episode.id, 3)

    c: TestClient = started(create_app(engine, "open sesame"))
    served = c.get(f"/api/texts/{episode.id}", headers=AUTH).json()
    assert served["unit"] == "th-eat" and len(served["lines"]) == 2
    first, second = served["asks"]["lines"]
    assert (first["line"], second["line"], second["audio"]) == (2, 3, True)
    assert second["english"] == "What would you like?"
    assert "".join(w["text"] for w in second["words"]) == "รับอะไรดีครับ"
    url = f"/api/texts/{episode.id}/lines"
    assert c.get(f"{url}/3/audio", headers=AUTH).content == b"parts"
    assert c.get(f"{url}/4/audio", headers=AUTH).status_code == 404
    costs = store.other_call_spending(engine.conn, NOW - timedelta(days=1))
    assert (costs["character_asks"].asked, costs["character_asks"].cost_usd) == (1, 2.0)
    shelf = c.get("/api/shelf?language=th", headers=AUTH).json()
    assert shelf["story"]["next"]["unit"] == "th-eat"


def test_a_draft_turned_down_goes_back_once_with_what_was_wrong(tmp_path: Path) -> None:
    wrong = asked(lines=[{"text": "ไปไหนคะ", "english": "Where to?"}, asked()["lines"][1]])
    asker = Asker(wrong, asked())
    engine, _ = unit_engine(tmp_path, asker)
    course_unit.save(engine.conn, "th", EATING, NOW)
    assert first_episode(engine).asks is not None
    again = asker.requests[1]
    assert any("Noi is a man" in p for p in again.problems)
    assert "Your last try was turned down" in character_asks.request_message(again)


@pytest.mark.parametrize(
    "answers", [(asked(lines=[]), asked(speaker="Ton")), (EditFailed("cut off", COST),)]
)
def test_a_text_is_served_without_them_when_they_cant_be_written(
    tmp_path: Path, answers: tuple[Any, ...]
) -> None:
    engine, _ = unit_engine(tmp_path, Asker(*answers))
    course_unit.save(engine.conn, "th", EATING, NOW)
    episode = first_episode(engine)
    assert episode.unit == "th-eat" and episode.asks is None and episode.spoken == 2
    spent = store.other_call_spending(engine.conn, NOW - timedelta(days=1))
    assert spent["character_asks"].cost_usd == 2.0 * len(answers)
    # The episode still leaves the queue once it's read.
    engine.record_reading(episode.id, reading(None))


def test_the_ones_who_speak_in_the_episode_ask_else_anyone_with_a_voice(tmp_path: Path) -> None:
    engine, _ = unit_engine(tmp_path)
    episode = first_episode(engine)
    voices = {
        "Noi": CastVoice("male", "adult", "v1", 0),
        "Dao": CastVoice("female", "adult", "v2", 0),
    }
    quoted = (replace(episode.lines[0], quotes=("dao",)), episode.lines[1])
    people = character_asks.story_people(quoted, voices, {"Dao": "says ค่ะ"})
    assert people == (Person("Dao", "Dao", "female", "says ค่ะ"),)
    assert len(character_asks.story_people(episode.lines, voices, {})) == 2
    roles, genders = {"A": "Vendor", "B": " "}, {"A": "female", "B": "male"}
    assert character_asks.dialogue_people(roles, genders) == (Person("A", "Vendor", "female"),)


def lexicon_and_request(tmp_path: Path) -> tuple[Any, AsksRequest]:
    engine, _ = unit_engine(tmp_path)
    lines = first_episode(engine).lines
    return engine.snapshot("th")[1], AsksRequest("th", lines, (NOI,), EATING)


@pytest.mark.parametrize(
    "raw",
    [
        None,
        asked(place=""),
        asked(place="You " + "walk " * 30),
        asked(lines=[*asked()["lines"], asked()["lines"][0]]),
        asked(lines=[{"text": "กิน|ข้าว", "english": "Eat"}, asked()["lines"][1]]),
        asked(lines=[{"text": "กิน", "english": ""}, asked()["lines"][1]]),
        # Two words neither known nor in the text.
        asked(lines=[{"text": "โรงพยาบาลมหาวิทยาลัยครับ", "english": "x"}, asked()["lines"][1]]),
    ],
)
def test_what_the_code_turns_down(tmp_path: Path, raw: Any) -> None:
    lexicon, request = lexicon_and_request(tmp_path)
    asks, problems = character_asks.read(raw, request, lexicon)
    assert asks is None and problems


def test_claude_is_shown_the_text_the_people_and_the_unit(tmp_path: Path) -> None:
    lexicon, request = lexicon_and_request(tmp_path)
    client = FakeClient(response("end_turn", json.dumps(asked())))
    raw, used = finish(claude_asks(client)(request))  # type: ignore[arg-type]
    assert character_asks.read(raw, request, lexicon)[0] is not None and used.output_tokens == 900
    (call,) = client.calls
    message = call["messages"][0]["content"]
    assert "- Noi (a man)" in message and "By its end they can: order food at a stall." in message
    assert "no spaces between words" in message and "{" not in message
    stored = character_asks.read(raw, request, lexicon)[0]
    assert stored is not None and character_asks.from_json(stored.as_json()) == stored


@pytest.mark.parametrize("language", list(LANGUAGES))
def test_every_language_has_its_request(language: Any) -> None:
    message = character_asks.request_message(AsksRequest(language, (), (NOI,), EATING))
    assert LANGUAGES[language].name in message and "{" not in message
