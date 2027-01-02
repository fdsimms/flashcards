import asyncio
import json
import random
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from scripted import ENTRIES, IN_RANGE, ScriptedModel
from test_app import AUTH, NOW, started
from test_generator import FakeClient, finish, response

from franki_reader import store
from franki_reader.app import create_app
from franki_reader.engine import Engine
from franki_reader.generator import Usage
from franki_reader.lexicon import Entry, lexicon_from
from franki_reader.picture_games import RULES
from franki_reader.regulars import RULES as REGULARS
from franki_reader.situations import (
    AGES,
    MAX_REPEATS,
    MAX_UNKNOWN,
    REPEAT_MARK,
    Again,
    Conversation,
    Focus,
    Line,
    Roles,
    SituationFailed,
    claude_feedback,
    claude_play,
    claude_setup,
    clean_feedback,
    clean_line,
    conversation_message,
    feedback_message,
    feedback_system,
    lowered,
    may_ask_to_repeat,
    next_line,
    play_intro,
    setup_system,
    unknown_words,
    with_own_line,
    word_list,
)
from franki_reader.tts import ClipCache, Spoken

COST = Usage(1_000_000, 0, 0, 0, "claude-sonnet-5-6")  # $2
CHECKER = lexicon_from(ENTRIES, "th")
ROLES = Roles("a customer", "the vendor", "Noi", "male")
START = {
    "you": "a customer",
    "them": "the vendor",
    "name": "Noi",
    "gender": "male",
    "line": "รับอะไรดีครับ",
    "english": "What would you like?",
    "glosses": [],
    "done": False,
}
TURN = {
    "line": "ฉันอยากกินข้าวเหนียวมะม่วงครับ",
    "english": "I want mango sticky rice.",
    "glosses": [],
    "done": False,
}
SCENE = "Ordering street food"
WORD_LIST = "The word list (word | meaning"


def talk(*lines: tuple[str, str]) -> Conversation:
    return Conversation("th", SCENE, ROLES, tuple(Line(s, t) for s, t in lines))  # type: ignore[arg-type]


# ==== A line of theirs ====


def test_a_first_line_comes_with_the_roles() -> None:
    cleaned = clean_line(START)
    assert cleaned is not None
    assert cleaned["roles"] == {
        "you": "a customer",
        "them": "the vendor",
        "name": "Noi",
        "gender": "male",
    }
    assert cleaned["line"] == "รับอะไรดีครับ" and cleaned["done"] is False


def test_glosses_dont_overwrite_the_lines_english() -> None:
    cleaned = clean_line(
        {**TURN, "glosses": [{"word": "ทุเรียน", "english": "durian"}, {"word": " "}]}
    )
    assert cleaned is not None
    assert cleaned["english"] == "I want mango sticky rice."
    assert cleaned["glosses"] == {"ทุเรียน": "durian"}


def test_a_line_with_markup_or_no_roles_on_a_first_turn_is_none() -> None:
    assert clean_line({**TURN, "line": "ฉัน|อยาก"}) is None
    assert clean_line({**TURN, "line": "  "}) is None
    assert clean_line({**START, "gender": "robot"}) is None
    assert clean_line({**START, "name": ""}) is None


def test_unknown_words_are_found_once_each() -> None:
    assert unknown_words("ฉันอยากกินทอนทอนครับ", CHECKER) == ["ทอน"]
    assert unknown_words("ฉันอยากกินครับ", CHECKER) == []


def test_a_name_is_never_an_unknown_word() -> None:
    line = "คุณทอนอยากกินครับ"
    assert "ทอน" in unknown_words(line, CHECKER)
    assert "ทอน" not in unknown_words(line, CHECKER, ["ทอน"])
    named = clean_line({**TURN, "line": line, "names": ["ทอน", " ", "Ton", 3]})
    assert named is not None and named["names"] == ["ทอน"]  # only what's in the line
    got, unknown, _, _ = run_next({**TURN, "line": line, "names": ["ทอน"]})
    assert got["names"] == ["ทอน"] and "ทอน" not in unknown
    # A line with no list of them, as it was before there was one.
    older = clean_line(TURN)
    assert older is not None and older["names"] == []


def test_every_kind_of_conversation_asks_for_the_names() -> None:
    plain = talk(("them", "รับอะไรดีครับ"))
    for kind in (plain, replace(plain, friend=True)):
        intro = play_intro(kind)
        assert intro.index("`names` lists the name of every person") < intro.index(WORD_LIST)
    # It goes in before the word list, so a game with a picture needs that heading too.
    for rules in (*RULES.values(), REGULARS):
        assert rules.intro("Thai", "Mali").count(WORD_LIST) == 1


def test_messages_carry_the_parts_and_the_conversation() -> None:
    first = conversation_message(Conversation("th", SCENE, None, ()))
    assert "Start the conversation" in first
    later = conversation_message(talk(("them", "รับอะไรดีครับ"), ("you", "ขอ [mango] ครับ")))
    assert "Noi: รับอะไรดีครับ" in later and "Learner: ขอ [mango] ครับ" in later
    assert "Learner line 1: ขอ [mango] ครับ" in feedback_message(
        talk(("them", "x"), ("you", "ขอ [mango] ครับ"))
    )


def test_the_word_list_has_studied_words_only_without_the_texts_rules() -> None:
    listed = word_list(ENTRIES)
    assert (
        "ทอน" not in listed and "ฉัน | I; me | M" in listed and "|" not in listed.split("\n")[0][-1:]
    )


def run_next(
    *answers: dict[str, Any] | Exception,
) -> tuple[dict[str, Any], list[str], Usage, list[str]]:
    sent: list[str] = []
    queue = list(answers)

    async def play(
        entries: list[Entry], conversation: Conversation, feedback: str
    ) -> tuple[dict[str, Any], Usage]:
        sent.append(feedback)
        answer = queue.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer, COST

    line, unknown, used = asyncio.run(next_line(play, ENTRIES, talk(("you", "ครับ")), CHECKER))
    return line, unknown, used, sent


def test_a_line_within_the_known_words_is_kept_first_time() -> None:
    line, unknown, used, sent = run_next(TURN)
    assert line["line"] == TURN["line"] and unknown == [] and sent == [""]
    assert used.cost_usd() == 2.0


def test_a_line_with_too_many_unknown_words_goes_back_once_naming_them() -> None:
    many: dict[str, Any] = {**TURN, "line": "ทอนทุเรียนมังคุดเงาะครับ"}
    line, _, used, sent = run_next(many, TURN)
    assert len(unknown_words(many["line"], CHECKER)) > MAX_UNKNOWN
    assert "outside the list" in sent[1] and "ทอน" in sent[1]
    assert line["line"] == TURN["line"] and used.cost_usd() == 4.0


def test_the_first_line_is_kept_when_the_second_try_fails() -> None:
    many = {**TURN, "line": "ทอนทุเรียนมังคุดเงาะครับ"}
    line, unknown, _, _ = run_next(many, SituationFailed("no", COST))
    assert line["line"] == many["line"] and "ทอน" in unknown


# ==== The capitals in what the phone heard ====


def test_only_capitals_past_the_first_letter_are_taken_from_the_line_given_back() -> None:
    said = "Está en medio Del cuarto"
    assert lowered(said, "Está en medio del cuarto") == "Está en medio del cuarto"
    assert lowered(said, said) is None
    assert lowered(said, "está en medio del cuarto") is None  # the first letter
    assert lowered(said, "Está en medio Del Cuarto") is None  # a capital added
    assert lowered(said, "Está en medio del cuarto.") is None
    assert lowered(said, "Esta en medio del cuarto") is None
    assert lowered(said, None) is None


def test_the_learners_line_is_asked_for_only_when_theirs_is_answered() -> None:
    schema: dict[str, Any] = {"properties": {}, "required": []}
    assert "your_line" in with_own_line(schema, talk(("you", "ครับ")))["required"]
    assert with_own_line(schema, talk()) is schema
    assert with_own_line(schema, talk(("them", "ครับ"))) is schema


def test_the_learners_line_comes_back_only_when_a_capital_was_lowered() -> None:
    async def play(
        entries: list[Entry], conversation: Conversation, feedback: str
    ) -> tuple[dict[str, Any], Usage]:
        return {**TURN, "your_line": "Hay un bol"}, COST

    def answered(said: str) -> dict[str, Any]:
        return asyncio.run(next_line(play, ENTRIES, talk(("you", said)), CHECKER))[0]

    assert answered("Hay Un bol")["your_line"] == "Hay un bol"
    assert "your_line" not in answered("Hay un bol")
    assert "your_line" not in answered("Hay dos boles")


# ==== Asking to say it again ====

# Short on purpose: the test deck knows few words, and more than two unknown ones sends a line back.
UNCLEAR: dict[str, Any] = {**TURN, "line": "ครับ", "repeat": True}


def run_repeat(conversation: Conversation, answer: dict[str, Any]) -> dict[str, Any]:
    async def play(
        entries: list[Entry], conversation: Conversation, feedback: str
    ) -> tuple[dict[str, Any], Usage]:
        return answer, COST

    return asyncio.run(next_line(play, ENTRIES, conversation, CHECKER))[0]


def test_a_request_to_say_it_again_is_kept_and_never_ends_the_scene() -> None:
    assert clean_line(TURN)["repeat"] is False  # type: ignore[index]
    cleaned = clean_line({**UNCLEAR, "done": True})
    assert cleaned is not None and cleaned["repeat"] is True and cleaned["done"] is False
    assert run_repeat(talk(("you", "กวนจ่าย")), UNCLEAR)["repeat"] is True


def test_the_other_person_asks_once_then_answers_the_second_try() -> None:
    asked = talk(
        ("them", "รับอะไรดีครับ"), ("you", "กวนจ่าย"), ("them", UNCLEAR["line"]), ("you", "ขอ")
    )
    conversation = replace(
        asked, lines=asked.lines[:2] + (Line("them", UNCLEAR["line"], True), asked.lines[3])
    )
    assert may_ask_to_repeat(talk(("you", "กวนจ่าย"))) is True
    assert may_ask_to_repeat(conversation) is False
    assert "Don't ask the learner to say it again" in conversation_message(conversation)
    assert run_repeat(conversation, UNCLEAR)["repeat"] is False  # an asked-twice line is ordinary


def test_the_other_person_stops_asking_after_a_few_in_one_conversation() -> None:
    lines: list[Line] = []
    for _ in range(MAX_REPEATS):
        lines += [
            Line("you", "ก"),
            Line("them", "ขอโทษครับ", True),
            Line("you", "ข"),
            Line("them", "ครับ"),
        ]
    lines.append(Line("you", "ค"))
    conversation = replace(talk(), lines=tuple(lines))
    assert may_ask_to_repeat(conversation) is False
    assert may_ask_to_repeat(replace(conversation, lines=conversation.lines[4:])) is True


def test_feedback_marks_the_line_that_wasnt_understood() -> None:
    conversation = replace(
        talk(), lines=(Line("you", "กวนจ่าย"), Line("them", "ขอโทษครับ", True), Line("you", "ขอ"))
    )
    message = feedback_message(conversation)
    assert f"Noi: ขอโทษครับ {REPEAT_MARK}" in message and "Learner line 2: ขอ" in message


def test_the_turn_endpoint_takes_which_lines_asked_to_repeat_and_says_when_one_did() -> None:
    play, seen = playing(UNCLEAR, UNCLEAR)
    app = client(play)
    body = {
        "language": "th",
        "scene": SCENE,
        "roles": {"you": "a customer", "them": "the vendor", "name": "Noi", "gender": "male"},
        "lines": [
            {"speaker": "them", "text": "รับอะไรดีครับ"},
            {"speaker": "you", "text": "กวนจ่าย"},
        ],
    }
    got = app.post("/api/situations/turn", json={**body, "speak": False}, headers=AUTH).json()
    assert got["repeat"] is True and got["done"] is False
    assert seen[0].lines[0].repeat is False
    body["lines"] = [
        *body["lines"],
        {"speaker": "them", "text": UNCLEAR["line"], "repeat": True},
        {"speaker": "you", "text": "ขอ"},
    ]
    app.post("/api/situations/turn", json={**body, "speak": False}, headers=AUTH)
    assert seen[1].lines[2].repeat is True


# ==== Feedback ====


@pytest.mark.parametrize(("typed", "verdict"), [(False, "right"), (True, "almost")])
def test_a_missing_accent_is_only_a_mistake_in_a_typed_line(typed: bool, verdict: str) -> None:
    conversation = Conversation("es", SCENE, ROLES, (Line("you", "si hay uno", typed=typed),))
    line = {"index": 0, "verdict": "almost", "corrected": "Sí, hay uno.", "note": "Accent."}
    [got] = clean_feedback({"lines": [line]}, conversation, CHECKER)["lines"]
    assert got["verdict"] == verdict
    assert ("[typed]" in feedback_message(conversation)) is typed


def test_feedback_keeps_the_learners_lines_and_words_worth_adding() -> None:
    conversation = talk(("them", "รับอะไรดีครับ ทุเรียน"), ("you", "ขอ [mango] ครับ"), ("you", "ครับ"))
    answer = {
        "lines": [
            {
                "index": 1,
                "verdict": "almost",
                "corrected": "ขอ มะม่วง ครับ",
                "note": "Mango is มะม่วง.",
                "heard": "ขอ มะม่วง ครับ",
                "meant": "I would like mango.",
                "corrected_english": " Could I have mango? ",
            },
            {
                "index": 2,
                "verdict": "right",
                "corrected": "ค่ะ",
                "note": "Fine.",
                "heard": "ครับ",
                "corrected_english": "Yes.",
            },
            {"index": 0, "verdict": "right", "corrected": "x", "note": "Not theirs."},
            {"index": 1, "verdict": "right", "corrected": "dup", "note": "Twice."},
        ],
        "words": [
            {"word": "มะม่วง", "english": "mango", "why": "asked"},
            {"word": "ทุเรียน", "english": "durian", "why": "heard"},
            {"word": "เงาะ", "english": "rambutan", "why": "heard"},  # not in their lines
            {"word": "ฉัน", "english": "I", "why": "asked"},  # already known
        ],
    }
    cleaned = clean_feedback(answer, conversation, CHECKER)
    assert cleaned["lines"] == [
        {
            "index": 1,
            "verdict": "almost",
            "corrected": "ขอ มะม่วง ครับ",
            "note": "Mango is มะม่วง.",
            "heard": "ขอ มะม่วง ครับ",
            "meant": "I would like mango.",
            "corrected_english": "Could I have mango?",
            "misheard": [],
            "only_misheard": False,
            "mistake": None,
        },
        # A reading that is only the line again is dropped, a missing `meant` is empty, and a right
        # line has no English of its correction.
        {
            "index": 2,
            "verdict": "right",
            "corrected": "ครับ",
            "note": "Fine.",
            "heard": "",
            "meant": "",
            "corrected_english": "",
            "misheard": [],
            "only_misheard": False,
            "mistake": None,
        },
    ]
    assert [w["word"] for w in cleaned["words"]] == ["มะม่วง", "ทุเรียน"]


def test_feedback_gives_the_words_a_correction_needed_under_its_line() -> None:
    conversation = talk(("them", "รับอะไรดีครับ"), ("you", "ขอ [mango] ครับ"), ("you", "ครับ"))
    mango = {"word": "มะม่วง", "english": "mango"}
    line = {
        "index": 1,
        "verdict": "wrong",
        "corrected": "ขอ มะม่วง ครับ",
        "note": "Mango is มะม่วง.",
        # The one already known isn't suggested.
        "new_words": [{"word": "ฉัน", "english": "I"}, mango],
    }
    right = {"index": 2, "verdict": "right", "corrected": "ครับ", "note": ""}
    answer = {
        "lines": [line, {**right, "new_words": [{"word": "เงาะ", "english": "rambutan"}]}],
        "words": [{**mango, "why": "asked"}],
    }
    cleaned = clean_feedback(answer, conversation, CHECKER)
    assert [ln.get("new_words") for ln in cleaned["lines"]] == [[mango], None]
    # Still listed for an app that doesn't know `new_words`; the app leaves it out of its list.
    assert [w["word"] for w in cleaned["words"]] == ["มะม่วง"]


# ==== Claude's calls ====


def test_claude_plays_a_first_turn_with_the_start_schema() -> None:
    fake = FakeClient(response("end_turn", json.dumps(START)))
    answer, used = finish(claude_play(fake)(ENTRIES, Conversation("th", SCENE, None, ()), ""))  # type: ignore[arg-type]
    assert answer == START and used.cost_usd() > 0
    schema = fake.calls[0]["output_config"]["format"]["schema"]
    assert "gender" in schema["required"]
    assert fake.calls[0]["system"][0]["cache_control"] == {"type": "ephemeral"}


def test_a_second_try_sends_the_feedback_after_the_conversation() -> None:
    fake = FakeClient(response("end_turn", json.dumps(TURN)))
    finish(claude_play(fake)(ENTRIES, talk(("you", "ครับ")), "Fewer words."))  # type: ignore[arg-type]
    messages = fake.calls[0]["messages"]
    assert messages[-1] == {"role": "user", "content": "Fewer words."}
    assert "gender" not in fake.calls[0]["output_config"]["format"]["schema"]["required"]


def test_claude_feedback_fails_with_its_cost_when_cut_off() -> None:
    fake = FakeClient(response("max_tokens", "{"))
    try:
        finish(claude_feedback(fake)(talk(("you", "ครับ"))))  # type: ignore[arg-type]
    except SituationFailed as e:
        assert e.usage.cost_usd() > 0
        assert "cut off" in str(e)  # not "Claude didn't answer", which a retry can't fix
    else:
        raise AssertionError("expected SituationFailed")


# ==== The clip cache ====


def test_clips_are_found_by_key_and_old_ones_dropped(tmp_path: Path) -> None:
    clips = ClipCache(tmp_path)
    key = ClipCache.key("รับอะไรดีครับ", "th-TH-NiwatNeural")
    assert clips.path(key) is None
    clips.write(key, b"mp3", NOW)
    assert clips.path(key) == tmp_path / f"{key}.mp3"
    assert clips.path("../etc/passwd") is None
    other = ClipCache.key("ครับ", "v")
    clips.write(other, b"mp3", NOW + ClipCache.KEEP * 100)
    assert clips.path(key) is None and clips.path(other) is not None


def test_clip_cleanup_reads_the_engine_clock_as_utc_whatever_the_process_zone(
    tmp_path: Path, monkeypatch: Any
) -> None:
    import os
    import time
    from datetime import UTC, timedelta

    monkeypatch.setenv("TZ", "America/Los_Angeles")
    time.tzset()
    try:
        clips = ClipCache(tmp_path)
        recent = ClipCache.key("recent", "v")
        clips.write(recent, b"mp3", NOW)
        # Written an hour inside the keep window, by the UTC clock.
        stamp = (NOW.replace(tzinfo=UTC) - ClipCache.KEEP + timedelta(hours=1)).timestamp()
        os.utime(tmp_path / f"{recent}.mp3", (stamp, stamp))
        clips.write(ClipCache.key("next", "v"), b"mp3", NOW)
        assert clips.path(recent) is not None
    finally:
        # Back to the suite's own zone (conftest.py), not the machine's.
        monkeypatch.undo()
        time.tzset()


# ==== The API ====


def client(
    play: Any = None,
    feedback: Any = None,
    tmp: Path | None = None,
    entries: list[Entry] = ENTRIES,
    set_up: Any = None,
    write_place: Any = None,
    draw_things: Any = None,
    find_uses: Any = None,
    write_rounds: Any = None,
) -> TestClient:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, entries, NOW)
    spoken: list[tuple[str, str]] = []

    async def synthesize(text: str, voice: str, locale: str, rate: float = 1.0) -> Spoken:
        spoken.append((text, voice if rate == 1.0 else f"{voice}@{rate}"))
        return Spoken(b"mp3" if rate == 1.0 else b"slow")

    engine = Engine(
        conn,
        ScriptedModel(IN_RANGE).ask_for,
        None,
        lambda: NOW,
        random.Random(1),
        synthesize=synthesize if tmp else None,
    )
    app = create_app(
        engine,
        "open sesame",
        play=play,
        give_feedback=feedback,
        set_up=set_up,
        write_place=write_place,
        draw_things=draw_things,
        find_uses=find_uses,
        write_rounds=write_rounds,
        clips=ClipCache(tmp) if tmp else None,
    )
    c = started(app)
    c.spoken = spoken  # type: ignore[attr-defined]
    c.engine = engine  # type: ignore[attr-defined]
    return c


def playing(*answers: dict[str, Any]) -> tuple[Any, list[Conversation]]:
    seen: list[Conversation] = []
    queue = list(answers)

    async def play(
        entries: list[Entry], conversation: Conversation, feedback: str
    ) -> tuple[dict[str, Any], Usage]:
        seen.append(conversation)
        return queue.pop(0), COST

    return play, seen


def test_a_first_turn_sets_the_roles_speaks_the_line_and_counts_both_costs(tmp_path: Path) -> None:
    play, seen = playing(START)
    app = client(play, tmp=tmp_path)
    got = app.post(
        "/api/situations/turn", json={"language": "th", "scene": SCENE}, headers=AUTH
    ).json()
    assert got["roles"]["gender"] == "male" and got["line"] == "รับอะไรดีครับ"
    assert "".join(w["text"] for w in got["words"]) == "รับอะไรดีครับ"
    assert (
        got["audio"]
        and app.get(f"/api/situations/audio/{got['audio']}", headers=AUTH).content == b"mp3"
    )
    assert app.spoken == [(got["line"], got["voice"])]  # type: ignore[attr-defined]
    assert seen[0].roles is None
    costs = app.get("/api/costs", headers=AUTH).json()["situations"]
    assert (
        costs["asked"] == 1
        and costs["cost_usd"] == 2.0
        and costs["audio_chars"] == len("รับอะไรดีครับ")
    )


def test_a_turn_asked_not_to_speak_records_and_bills_nothing(tmp_path: Path) -> None:
    play, _ = playing(START)
    app = client(play, tmp=tmp_path)
    got = app.post(
        "/api/situations/turn",
        json={"language": "th", "scene": SCENE, "speak": False},
        headers=AUTH,
    ).json()
    assert got["audio"] is None and got["line"] == "รับอะไรดีครับ"
    assert app.spoken == []  # type: ignore[attr-defined]
    assert app.get("/api/costs", headers=AUTH).json()["situations"]["audio_chars"] == 0


def test_a_line_can_be_spoken_slowly_as_its_own_clip_made_once(tmp_path: Path) -> None:
    app = client(tmp=tmp_path)
    body = {"language": "th", "gender": "male", "line": "รับอะไรดีครับ"}

    got = app.post("/api/situations/slow", json=body, headers=AUTH).json()

    assert got["audio"]
    assert app.get(f"/api/situations/audio/{got['audio']}", headers=AUTH).content == b"slow"
    assert app.spoken == [("รับอะไรดีครับ", "th-TH-NiwatNeural@0.65")]  # type: ignore[attr-defined]
    chars = len("รับอะไรดีครับ")
    costs = app.get("/api/costs", headers=AUTH).json()["situations"]
    # A clip with no Claude call is audio, not one more call.
    assert costs["audio_chars"] == chars and costs["asked"] == 0 and costs["languages"] == []
    # Asked again, it comes from the kept clip: no second recording, no second charge.
    assert app.post("/api/situations/slow", json=body, headers=AUTH).json() == got
    assert len(app.spoken) == 1  # type: ignore[attr-defined]
    assert app.get("/api/costs", headers=AUTH).json()["situations"]["audio_chars"] == chars
    # It isn't the normal clip's key, and it needs the passphrase.
    assert app.post("/api/situations/slow", json=body).status_code == 401
    assert client().post("/api/situations/slow", json=body, headers=AUTH).json() == {"audio": None}


def test_a_later_turn_sends_the_roles_and_needs_the_learners_line_last() -> None:
    play, seen = playing(TURN)
    app = client(play)
    roles = {"you": "a customer", "them": "the vendor", "name": "Noi", "gender": "male"}
    body: dict[str, Any] = {
        "language": "th",
        "scene": SCENE,
        "roles": roles,
        "lines": [{"speaker": "them", "text": "รับอะไรดีครับ"}],
    }
    assert app.post("/api/situations/turn", json=body, headers=AUTH).status_code == 422
    body["lines"].append({"speaker": "you", "text": " ขอ  [mango]  ครับ "})
    got = app.post("/api/situations/turn", json=body, headers=AUTH).json()
    assert got["audio"] is None and "roles" not in got
    assert seen[0].roles == ROLES and seen[0].lines[-1] == Line("you", "ขอ [mango] ครับ")
    without_roles = {**body, "roles": None}
    assert app.post("/api/situations/turn", json=without_roles, headers=AUTH).status_code == 422


def test_a_word_due_and_not_reviewed_counts_as_unknown() -> None:
    held = [replace(e, due=True, reviewed=False) if e.text == "กิน" else e for e in ENTRIES]
    play, _ = playing({**TURN, "line": "ฉันอยากกินครับ"})
    got = client(play, entries=held).post(
        "/api/situations/turn",
        json={"language": "th", "scene": SCENE, "roles": None, "lines": []},
        headers=AUTH,
    )
    assert got.status_code == 503  # a first turn's line came without roles
    play, _ = playing({**START, "line": "ฉันอยากกินครับ"})
    got = client(play, entries=held).post(
        "/api/situations/turn", json={"language": "th", "scene": SCENE}, headers=AUTH
    )
    assert got.json()["unknown"] == ["กิน"]


def test_feedback_is_cleaned_and_its_cost_kept() -> None:
    async def feedback(conversation: Conversation) -> tuple[dict[str, Any], Usage]:
        return {
            "lines": [{"index": 1, "verdict": "right", "corrected": "x", "note": "Good."}],
            "words": [],
        }, COST

    app = client(feedback=feedback)
    roles = {"you": "a customer", "them": "the vendor", "name": "Noi", "gender": "male"}
    lines = [{"speaker": "them", "text": "รับอะไรดีครับ"}, {"speaker": "you", "text": "ครับ"}]
    got = app.post(
        "/api/situations/feedback",
        json={"language": "th", "scene": SCENE, "roles": roles, "lines": lines},
        headers=AUTH,
    )
    assert got.json() == {
        "lines": [
            {
                "index": 1,
                "verdict": "right",
                "corrected": "ครับ",
                "note": "Good.",
                "heard": "",
                "meant": "",
                "corrected_english": "",
                "misheard": [],
                "only_misheard": False,
                "mistake": None,
            }
        ],
        "words": [],
        "kept": 0,
    }
    only_theirs = {"language": "th", "scene": SCENE, "roles": roles, "lines": lines[:1]}
    assert app.post("/api/situations/feedback", json=only_theirs, headers=AUTH).status_code == 422


def test_scenes_without_claude_and_the_passphrase() -> None:
    app = client()
    scenes = app.get("/api/situations/scenes?language=th", headers=AUTH).json()
    assert "Ordering street food" in scenes
    got = app.post("/api/situations/turn", json={"language": "th", "scene": SCENE}, headers=AUTH)
    assert got.status_code == 503 and "play a situation" in got.json()["detail"]
    assert (
        app.post("/api/situations/turn", json={"language": "th", "scene": SCENE}).status_code == 401
    )
    assert app.get("/api/situations/audio/" + "0" * 32, headers=AUTH).status_code == 404


# ==== Words to rehearse ====


def test_rehearsal_words_reach_the_turn_prompt_and_are_absent_without_any() -> None:
    from franki_reader.situations import Focus, play_intro

    plain = talk(("you", "ครับ"))
    rehearsing = Conversation(
        "th", SCENE, ROLES, plain.lines, None, ("สั่ง (to order)", "เผ็ด (spicy)")
    )
    assert "rehearsing" not in play_intro(plain)
    intro = play_intro(rehearsing)
    assert "สั่ง (to order); เผ็ด (spicy)" in intro
    assert "do not force one in where it doesn't fit" in intro
    assert intro.endswith("M mature, Y young):\n") and "The word list" in intro
    both = Conversation("th", SCENE, ROLES, plain.lines, Focus("Serial verbs"), rehearsing.words)
    assert "Serial verbs" in play_intro(both) and "สั่ง (to order)" in play_intro(both)


def test_the_turn_endpoint_passes_rehearsal_words_on_tidied_and_refuses_too_many() -> None:
    play, seen = playing(START, START)
    app = client(play)
    base = {"language": "th", "scene": SCENE}
    app.post("/api/situations/turn", json=base, headers=AUTH)
    words = [" สั่ง  (to order) ", "", "x" * 300]
    app.post("/api/situations/turn", json={**base, "words": words}, headers=AUTH)
    assert seen[0].words == ()
    assert seen[1].words == ("สั่ง (to order)", "x" * 200)
    many = {**base, "words": ["a"] * 16}
    assert app.post("/api/situations/turn", json=many, headers=AUTH).status_code == 422


def test_prepared_talking_points_reach_the_turn_prompt() -> None:
    from franki_reader.situations import play_intro

    plain = talk(("you", "ครับ"))
    prepared = Conversation(
        "th",
        SCENE,
        ROLES,
        plain.lines,
        tutor=True,
        prepared=("You ask: ครูวิ่งไหมครับ", "They may ask you: เหนื่อยไหม"),
    )
    assert "prepared" not in play_intro(plain)
    intro = play_intro(prepared)
    assert "- You ask: ครูวิ่งไหมครับ\n- They may ask you: เหนื่อยไหม" in intro
    assert "Never read this list out" in intro
    assert "not a script" in intro
    assert "never change the subject to reach an item" in intro.lower()
    assert "The word list" in intro


def test_the_turn_endpoint_passes_prepared_lines_on_tidied_and_refuses_too_many() -> None:
    play, seen = playing(START, START)
    app = client(play)
    base = {"language": "th", "scene": SCENE, "partner": "tutor"}
    prepared = ["  You ask:  ครูวิ่งไหมครับ ", " ", "x" * 300]
    app.post("/api/situations/turn", json={**base, "prepared": prepared}, headers=AUTH)
    assert seen[0].prepared == ("You ask: ครูวิ่งไหมครับ", "x" * 240)
    many = {**base, "prepared": ["a"] * 17}
    assert app.post("/api/situations/turn", json=many, headers=AUTH).status_code == 422


# ==== A structure to practice ====


def test_a_focus_reaches_the_prompts_and_is_absent_without_one() -> None:
    from franki_reader.situations import Focus, feedback_system, play_intro

    plain = talk(("you", "ครับ"))
    focused = Conversation(
        "th", SCENE, ROLES, plain.lines, Focus("Serial verbs", "Two verbs share a subject.")
    )
    assert "practicing" not in play_intro(plain) and "practicing" not in feedback_system(plain)
    intro = play_intro(focused)
    assert "Serial verbs (Two verbs share a subject.)" in intro
    assert "Never name it or explain it" in intro
    assert intro.endswith("M mature, Y young):\n") and "The word list" in intro
    assert "Serial verbs" in feedback_system(focused) and "how that line used it" in (
        feedback_system(focused)
    )
    assert play_intro(plain).startswith("You are playing one side")


def test_the_focus_is_sent_to_claude_in_the_system_prompt() -> None:
    from franki_reader.situations import Focus

    fake = FakeClient(response("end_turn", json.dumps(TURN)))
    focused = Conversation("th", SCENE, ROLES, (Line("you", "ครับ"),), Focus("Serial verbs"))
    finish(claude_play(fake)(ENTRIES, focused, ""))  # type: ignore[arg-type]
    assert "Serial verbs" in fake.calls[0]["system"][0]["text"]
    fake2 = FakeClient(response("end_turn", json.dumps({"lines": [], "words": []})))
    finish(claude_feedback(fake2)(focused))  # type: ignore[arg-type]
    assert "Serial verbs" in fake2.calls[0]["system"]


def test_the_endpoints_pass_a_focus_on_and_keep_working_without_one() -> None:
    play, seen = playing(START, START)
    app = client(play)
    base = {"language": "th", "scene": SCENE}
    app.post("/api/situations/turn", json=base, headers=AUTH)
    body = {**base, "focus": {"title": " Serial  verbs ", "lead": "Two verbs share a subject."}}
    app.post("/api/situations/turn", json=body, headers=AUTH)
    assert seen[0].focus is None
    assert seen[1].focus is not None and seen[1].focus.title == "Serial verbs"
    too_long = {**base, "focus": {"title": "x" * 81, "lead": ""}}
    assert app.post("/api/situations/turn", json=too_long, headers=AUTH).status_code == 422
    seen_feedback: list[Conversation] = []

    async def feedback(conversation: Conversation) -> tuple[dict[str, Any], Usage]:
        seen_feedback.append(conversation)
        return {"lines": [], "words": []}, COST

    app = client(feedback=feedback)
    roles = {"you": "a customer", "them": "the vendor", "name": "Noi", "gender": "male"}
    lines = [{"speaker": "you", "text": "ครับ"}]
    send = {**base, "roles": roles, "lines": lines}
    app.post("/api/situations/feedback", json=send, headers=AUTH)
    app.post(
        "/api/situations/feedback",
        json={**send, "focus": {"title": "Serial verbs", "lead": "x"}},
        headers=AUTH,
    )
    assert seen_feedback[0].focus is None and seen_feedback[1].focus is not None


def test_sounds_made_while_thinking_are_not_mistakes_or_unclear() -> None:
    """Hands-free sends what the microphone heard, "um" and all."""
    from franki_reader.situations import Conversation, Roles, feedback_system, play_intro

    scene = Conversation("th", "Dinner", None, ())
    friend = Conversation(
        "th", "Just talk", Roles("a friend", "a friend", "Mali", "female"), (), friend=True
    )
    for intro in (play_intro(scene), play_intro(friend)):
        assert "sounds they made while thinking" in intro
        assert intro.index("sounds they made while thinking") < intro.index("so unclear")
    assert "never lower a verdict" in feedback_system(scene)
    # The phone mishears, and a guess at a garbled part isn't put in the learner's mouth unsaid.
    assert "never add something they didn't say" in feedback_system(scene)


def test_thai_feedback_judges_the_learners_lines_as_their_own_gender() -> None:
    from franki_reader.situations import Conversation, feedback_system

    man = feedback_system(Conversation("th", "Dinner", None, (), learner="male"))
    woman = feedback_system(Conversation("th", "Dinner", None, (), learner="female"))
    assert "The learner is a man" in man and "The learner is a woman" not in man
    assert "The learner is a woman" in woman
    assert "learner is a" not in feedback_system(Conversation("fr", "Dinner", None, ()))


def test_a_partner_conversation_sets_the_other_person_as_the_one_the_learner_talks_with() -> None:
    from franki_reader.situations import play_intro

    plain = Conversation("th", SCENE, None, ())
    partner = Conversation("th", SCENE, None, (), tutor=True)
    assert "conversation partner" not in play_intro(plain)
    assert "conversation partner" in play_intro(partner)
    assert "the person you're talking with" in conversation_message(partner)
    assert "the person you're talking with" not in conversation_message(plain)
    # The topic is the learner's to tell: the partner asks and never claims it as its own story.
    assert "Never tell your own story about it" in play_intro(partner)
    assert "Do not say anything about yourself on the topic" in conversation_message(partner)
    assert "Never tell your own story" not in play_intro(plain)
    # A cram is for any day the learner speaks the language, so nobody is cast as a tutor.
    assert "tutor" not in play_intro(partner)
    assert "tutor" not in conversation_message(partner)


def test_thai_feedback_reads_romanization_by_sound() -> None:
    from franki_reader.situations import feedback_system

    thai = feedback_system(talk(("you", "Sawatdii khrap")))
    assert "never mark a line down" in thai
    other = feedback_system(Conversation("de", SCENE, None, (Line("you", "Hallo"),)))
    assert "never mark a line down" not in other


# ==== A line that fits its speaker ====


def test_a_line_with_the_other_genders_words_goes_back_once_and_the_fixed_line_is_kept() -> None:
    wrong: dict[str, Any] = {**TURN, "line": "ฉันอยากกินข้าวเหนียวมะม่วงค่ะ"}
    line, _, used, sent = run_next(wrong, TURN)
    assert "doesn't fit a man" in sent[1] and "ครับ" in sent[1]
    assert line["line"] == TURN["line"] and used.cost_usd() == 4.0


def test_a_first_turn_that_still_doesnt_fit_changes_the_gender_to_match_the_line() -> None:
    wrong = {**START, "line": "รับอะไรดีคะ", "gender": "male"}
    queue = [wrong, wrong]

    async def play(
        entries: list[Entry], conversation: Conversation, feedback: str
    ) -> tuple[dict[str, Any], Usage]:
        return queue.pop(0), COST

    line, _, _ = asyncio.run(next_line(play, ENTRIES, Conversation("th", SCENE, None, ()), CHECKER))
    assert line["roles"]["gender"] == "female" and queue == []


# ==== Just talk ====

FRIEND = Roles("a friend", "a friend", "Kasia", "female")


def test_just_talk_plays_a_friend_with_no_scene_who_only_ends_on_a_goodbye() -> None:
    from franki_reader.situations import play_intro

    chat = Conversation("pl", "Catching up with Kasia", FRIEND, (), friend=True)
    intro = play_intro(chat)
    assert intro.startswith("You are Kasia, a friend of the learner's")
    assert "The situation:" not in intro and "Catching up with Kasia" not in intro
    assert "Never end the conversation yourself" in intro
    # The first line is theirs, with the roles already set: a greeting, not a choice of parts.
    first = conversation_message(chat)
    assert "friendly greeting" in first and "Choose the two parts" not in first
    later = replace(chat, lines=(Line("them", "Cześć!"), Line("you", "Hej!")))
    assert "Kasia: Cześć!" in conversation_message(later)
    assert "friendly greeting" not in conversation_message(later)


def test_just_talk_brings_up_what_it_remembers_and_a_scene_never_does() -> None:
    from franki_reader.situations import play_intro

    memory = ("You were going to Kraków for the weekend.",)
    chat = Conversation("pl", "x", FRIEND, (), friend=True, memory=memory)
    assert "- You were going to Kraków for the weekend." in play_intro(chat)
    assert "Kraków" not in play_intro(replace(chat, memory=()))
    scene = Conversation("pl", SCENE, ROLES, (), memory=memory)
    assert "Kraków" not in play_intro(scene)


def test_just_talk_feedback_asks_what_to_remember_only_when_its_memory_is_on() -> None:
    from franki_reader.situations import feedback_system

    memory = ("You run most mornings.",)
    lines = (Line("them", "Cześć!"), Line("you", "Byłem w Krakowie."))
    chat = Conversation("pl", "x", FRIEND, lines, friend=True, memory=memory, remember=True)
    assert "`remember`" in feedback_system(chat)
    assert "- You run most mornings." in feedback_message(chat)
    off = replace(chat, remember=False)
    assert "`remember`" not in feedback_system(off) and "mornings" not in feedback_message(off)
    answer = {
        "lines": [],
        "words": [],
        "remember": [
            " You  spent the weekend in Kraków. ",
            "You run most mornings.",  # already remembered
            "you spent the weekend in kraków.",  # twice
            "You like pierogi — the ruskie ones.",  # an em dash
            "x" * 201,
            7,
            "You have a sister.",
            "You work from home.",
            "You have a dog.",
            "You like jazz.",
            "One too many.",
        ],
    }
    got = clean_feedback(answer, chat, CHECKER)["remember"]
    assert got == [
        "You spent the weekend in Kraków.",
        "You have a sister.",
        "You work from home.",
        "You have a dog.",
        "You like jazz.",
    ]
    assert "remember" not in clean_feedback(answer, off, CHECKER)


def test_claude_feedback_asks_for_remember_with_its_schema_only_for_just_talk() -> None:
    fake = FakeClient(response("end_turn", json.dumps({"lines": [], "words": [], "remember": []})))
    lines = (Line("them", "Cześć!"), Line("you", "Hej!"))
    chat = Conversation("pl", "x", FRIEND, lines, friend=True, remember=True)
    finish(claude_feedback(fake)(chat))  # type: ignore[arg-type]
    finish(claude_feedback(fake)(replace(chat, friend=False)))  # type: ignore[arg-type]
    schemas = [c["output_config"]["format"]["schema"] for c in fake.calls]
    assert "remember" in schemas[0]["required"] and "remember" not in schemas[1]["required"]


def test_the_endpoints_take_just_talks_memory_and_need_its_roles() -> None:
    play, seen = playing(TURN)
    got: list[Conversation] = []

    async def feedback(conversation: Conversation) -> tuple[dict[str, Any], Usage]:
        got.append(conversation)
        return {"lines": [], "words": [], "remember": ["You have a cat."]}, COST

    app = client(play, feedback)
    roles = {"you": "a friend", "them": "a friend", "name": "Noi", "gender": "male"}
    body: dict[str, Any] = {
        "language": "th",
        "scene": "Catching up with Noi",
        "partner": "friend",
        "memory": [" You  like mango. "],
        "remember": True,
    }
    assert app.post("/api/situations/turn", json=body, headers=AUTH).status_code == 422
    assert app.post("/api/situations/turn", json={**body, "roles": roles}, headers=AUTH).is_success
    assert seen[0].friend and seen[0].memory == ("You like mango.",) and not seen[0].tutor
    lines = [{"speaker": "them", "text": "สวัสดีค่ะ"}, {"speaker": "you", "text": "สวัสดีครับ"}]
    answer = app.post(
        "/api/situations/feedback", json={**body, "roles": roles, "lines": lines}, headers=AUTH
    ).json()
    assert answer["remember"] == ["You have a cat."] and got[0].remember
    # Memory belongs to Just talk: a scene's turn ignores it.
    play, seen = playing(START)
    client(play).post(
        "/api/situations/turn",
        json={"language": "th", "scene": SCENE, "memory": ["x"]},
        headers=AUTH,
    )
    assert seen[0].memory == () and not seen[0].friend
    too_many = {**body, "roles": roles, "memory": ["x"] * 21}
    assert app.post("/api/situations/turn", json=too_many, headers=AUTH).status_code == 422


# ==== A scene done again ====

AGAIN = Again(
    last=(Line("them", "รับอะไรดีครับ"), Line("you", "ขอกุ้งครับ")),
    before=("Everything costs a little more today.",),
)


def test_a_scene_done_again_keeps_the_person_and_asks_for_one_change() -> None:
    from franki_reader.situations import play_intro

    first = Conversation("th", SCENE, ROLES, (), again=AGAIN)
    message = conversation_message(first)
    assert "You are the vendor, Noi, a man." in message
    assert "Learner: ขอกุ้งครับ" in message and "`changed`" in message
    assert "- Everything costs a little more today." in message
    assert "Choose the two parts" not in message
    # From the second turn on, the change is told and last time isn't sent again; the prompt's
    # cached start is the same on both.
    changed = replace(AGAIN, changed="The shrimp has run out.")
    later = Conversation(
        "th", SCENE, ROLES, (Line("them", "สวัสดีครับ"), Line("you", "ขอกุ้งครับ")), again=changed
    )
    message = conversation_message(later)
    assert "What is different this time: The shrimp has run out." in message
    assert "Last time" not in message and "`changed`" not in message
    assert play_intro(first) == play_intro(later) != play_intro(talk(("you", "x")))


def test_a_first_line_never_asks_to_say_it_again() -> None:
    assert not may_ask_to_repeat(Conversation("th", SCENE, ROLES, (), again=AGAIN))


def test_claude_is_asked_for_the_change_only_on_the_first_turn() -> None:
    fake = FakeClient(response("end_turn", json.dumps(TURN)))
    first = Conversation("th", SCENE, ROLES, (), again=AGAIN)
    finish(claude_play(fake)(ENTRIES, first, ""))  # type: ignore[arg-type]
    later = replace(first, lines=(Line("them", "x"), Line("you", "x")))
    finish(claude_play(fake)(ENTRIES, later, ""))  # type: ignore[arg-type]
    schemas = [c["output_config"]["format"]["schema"] for c in fake.calls]
    assert "changed" in schemas[0]["required"] and "gender" not in schemas[0]["required"]
    assert "changed" not in schemas[1]["properties"]


def test_the_change_goes_to_the_app_which_sends_it_back() -> None:
    play, seen = playing({**TURN, "changed": " The shrimp has  run out. "}, TURN, TURN, TURN)
    app = client(play)
    roles = {"you": "a customer", "them": "the vendor", "name": "Noi", "gender": "male"}
    last = [{"speaker": "them", "text": "รับอะไรดีครับ"}, {"speaker": "you", "text": "ขอกุ้งครับ"}]
    body: dict[str, Any] = {
        "language": "th",
        "scene": SCENE,
        "again": {"last": last, "before": ["It costs more today."]},
    }
    assert app.post("/api/situations/turn", json=body, headers=AUTH).status_code == 422
    body["roles"] = roles
    got = app.post("/api/situations/turn", json=body, headers=AUTH).json()
    assert got["changed"] == "The shrimp has run out." and "roles" not in got
    assert seen[0].again == Again(AGAIN.last, ("It costs more today.",), "")
    body["again"]["changed"] = got["changed"]
    body["lines"] = last
    got = app.post("/api/situations/turn", json=body, headers=AUTH).json()
    assert "changed" not in got
    assert seen[1].again is not None and seen[1].again.changed == "The shrimp has run out."
    # A friend's call and a rehearsal have no scene to change.
    app.post("/api/situations/turn", json={**body, "partner": "tutor"}, headers=AUTH)
    assert seen[2].again is None


def test_the_scene_list_has_every_scene_and_says_which_are_a_trips() -> None:
    app = client()
    scenes = app.get("/api/situations/scene-list?language=th", headers=AUTH).json()["scenes"]
    names = app.get("/api/situations/scenes?language=th", headers=AUTH).json()
    assert [s["name"] for s in scenes] == names and len(scenes) == 30
    trip = {s["name"]: s["trip"] for s in scenes}
    assert trip["Checking into a hotel"] and not trip["Talking about work"]
    assert app.get("/api/situations/scene-list?language=th").status_code == 401


# ==== The learner starts ====

OPENING = "You're at Noi's stall and want lunch. Get his attention and say what you're looking for."
SETUP = {
    "you": "a customer",
    "them": "the vendor",
    "name": " Noi ",
    "gender": "male",
    "age": "older",
    "opening": OPENING,
}


def starting(*answers: dict[str, Any]) -> tuple[Any, list[Conversation]]:
    seen: list[Conversation] = []
    queue = list(answers)

    async def set_up(conversation: Conversation) -> tuple[dict[str, Any], Usage]:
        seen.append(conversation)
        return queue.pop(0), COST

    return set_up, seen


def test_setting_up_says_who_is_who_and_why_the_learner_is_there() -> None:
    set_up, seen = starting(SETUP, {**SETUP, "opening": " "})
    app = client(set_up=set_up)
    body = {"language": "th", "scene": SCENE}
    got = app.post("/api/situations/setup", json=body, headers=AUTH)
    assert got.json() == {
        "roles": {
            "you": "a customer",
            "them": "the vendor",
            "name": "Noi",
            "gender": "male",
            "age": "older",
        },
        "opening": OPENING,
    }
    assert seen[0].age_hint in AGES
    assert seen[0].scene == SCENE and seen[0].lines == ()
    # One with nothing to tell the learner fails, and both calls' cost is kept.
    failed = app.post("/api/situations/setup", json=body, headers=AUTH)
    assert failed.status_code == 503 and "set the scene" in failed.json()["detail"]
    assert app.get("/api/costs", headers=AUTH).json()["situations"]["cost_usd"] == 4.0
    assert client().post("/api/situations/setup", json=body, headers=AUTH).status_code == 503


def test_the_setup_prompt_never_hands_the_learner_words_to_say() -> None:
    focus = Focus("Asking politely", "ขอ before a noun")
    system = setup_system(
        Conversation("th", SCENE, None, (), focus=focus, words=("กุ้ง (shrimp)",), tutor=True)
    )
    assert SCENE in system and "never write a line for them to say" in system
    assert "Asking politely" in system and "never name it" in system
    assert "กุ้ง (shrimp)" in system and "never list or quote them" in system
    assert "Never make up anything about their life" in system
    plain = setup_system(Conversation("th", SCENE, None, ()))
    assert "rehearsing" not in plain and "practicing this structure" not in plain


def test_claude_sets_up_with_its_own_schema() -> None:
    fake = FakeClient(response("end_turn", json.dumps(SETUP)))
    raw, _ = finish(claude_setup(fake)(Conversation("th", SCENE, None, ())))  # type: ignore[arg-type]
    assert raw["opening"] == OPENING
    schema = fake.calls[0]["output_config"]["format"]["schema"]
    assert "opening" in schema["required"] and "line" not in schema["properties"]


def test_the_learners_first_line_is_answered_from_what_they_were_told() -> None:
    first = Conversation("th", SCENE, ROLES, (Line("you", "ขอโทษครับ"),), opening=OPENING)
    message = conversation_message(first)
    assert f"What the learner was told of the situation: {OPENING}" in message
    assert "Learner: ขอโทษครับ" in message and "Start the conversation" not in message
    assert OPENING in feedback_message(first)
    # Asked to be spoken to after all: the same person starts, in the same situation.
    asked = conversation_message(replace(first, lines=()))
    assert OPENING in asked and "Start the conversation: say Noi's first line." in asked


def test_the_turn_endpoint_takes_the_learners_line_first() -> None:
    play, seen = playing(TURN)
    roles = {"you": "a customer", "them": "the vendor", "name": "Noi", "gender": "male"}
    body = {
        "language": "th",
        "scene": SCENE,
        "roles": roles,
        "lines": [{"speaker": "you", "text": "ขอโทษครับ"}],
        "opening": f" {OPENING} ",
    }
    got = client(play).post("/api/situations/turn", json=body, headers=AUTH)
    assert got.status_code == 200 and seen[0].opening == OPENING
    assert seen[0].lines == (Line("you", "ขอโทษครับ"),)


def test_a_scene_done_again_is_changed_in_their_answer_when_the_learner_starts() -> None:
    first = Conversation("th", SCENE, ROLES, (Line("you", "สวัสดีครับ"),), again=AGAIN)
    message = conversation_message(first)
    assert "This time the learner speaks first:\nLearner: สวัสดีครับ" in message
    assert "Noi's answer to that" in message and "`changed`" in message
    assert "What the learner was told" not in message
    told = conversation_message(replace(first, opening="You're at Noi's stall."))
    assert "What the learner was told of the situation: You're at Noi's stall." in told
    fake = FakeClient(response("end_turn", json.dumps(TURN)))
    finish(claude_play(fake)(ENTRIES, first, ""))  # type: ignore[arg-type]
    assert "changed" in fake.calls[0]["output_config"]["format"]["schema"]["required"]
    play, _ = playing({**TURN, "changed": "The shrimp has run out."}, {**TURN, "changed": "x"})
    app = client(play)
    body: dict[str, Any] = {
        "language": "th",
        "scene": SCENE,
        "roles": {"you": "a customer", "them": "the vendor", "name": "Noi", "gender": "male"},
        "lines": [{"speaker": "you", "text": "สวัสดีครับ"}],
        "again": {"last": [], "before": []},
    }
    got = app.post("/api/situations/turn", json=body, headers=AUTH).json()
    assert got["changed"] == "The shrimp has run out."
    # Tried again from the first line, the change stays the one already chosen.
    body["again"]["changed"] = got["changed"]
    assert "changed" not in app.post("/api/situations/turn", json=body, headers=AUTH).json()


# ==== Tried again from a point ====


def test_lines_from_before_the_point_are_read_and_never_judged_again() -> None:
    lines = (
        Line("them", "รับอะไรดีครับ"),
        Line("you", "ขอกุ้ง"),
        Line("them", "กี่จานครับ"),
        Line("you", "สองจานครับ"),
    )
    tried = Conversation("th", SCENE, ROLES, lines, check_from=3)
    message = feedback_message(tried)
    assert "Learner (checked before): ขอกุ้ง" in message
    assert "Learner line 3: สองจานครับ" in message and "Learner line 1" not in message
    assert "was judged then" in feedback_system(tried)
    assert "was judged then" not in feedback_system(replace(tried, check_from=0))
    # Tried again from the very first line, nothing of theirs comes before it.
    assert "was judged then" not in feedback_system(replace(tried, check_from=1))
    judged = [{"index": i, "verdict": "wrong", "corrected": "ขอกุ้งครับ", "note": "n"} for i in (1, 3)]
    cleaned = clean_feedback({"lines": judged, "words": []}, tried, CHECKER)
    assert [ln["index"] for ln in cleaned["lines"]] == [3]


def test_feedback_needs_a_line_said_since_the_point() -> None:
    seen: list[Conversation] = []

    async def feedback(conversation: Conversation) -> tuple[dict[str, Any], Usage]:
        seen.append(conversation)
        return {"lines": [], "words": []}, COST

    app = client(feedback=feedback)
    body: dict[str, Any] = {
        "language": "th",
        "scene": SCENE,
        "roles": {"you": "a customer", "them": "the vendor", "name": "Noi", "gender": "male"},
        "lines": [{"speaker": "them", "text": "x"}, {"speaker": "you", "text": "ครับ"}],
        "check_from": 2,
    }
    assert app.post("/api/situations/feedback", json=body, headers=AUTH).status_code == 422
    body["check_from"] = 1
    assert app.post("/api/situations/feedback", json=body, headers=AUTH).status_code == 200
    assert seen[0].check_from == 1


def test_how_the_learner_addressed_them_is_judged_by_their_age() -> None:
    older = replace(ROLES, age="older")
    conversation = Conversation("es", SCENE, older, (Line("them", "Hola"), Line("you", "Hola")))
    mexican = "Write Mexican Spanish: ustedes, never vosotros."
    assert mexican in play_intro(conversation)
    assert mexican in feedback_system(conversation)
    assert "`address`" in feedback_system(conversation)
    assert "older than the learner" in conversation_message(conversation)
    assert "Their partner was older than the learner." in feedback_message(conversation)
    got = clean_feedback(
        {"lines": [], "words": [], "address": " Use usted — she is older. "},
        conversation,
        lexicon_from(ENTRIES, "es"),
    )
    assert got["address"] == "Use usted , she is older."
    assert "address" not in clean_feedback(
        {"lines": [], "words": [], "address": ""}, conversation, lexicon_from(ENTRIES, "es")
    )
