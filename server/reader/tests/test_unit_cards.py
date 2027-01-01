"""A course unit's Listening and Replying cards (unit_cards.py): what's kept of what Claude writes, when a
set is written, and a reply corrected."""

import asyncio
import json
from dataclasses import replace
from typing import Any

import pytest
from test_app import AUTH
from test_corrections import COST, NOW, client
from test_exposure import connect
from test_generator import FakeClient, finish, response
from test_grammar import ES, TH

from franki_reader import corrections, store, unit_cards
from franki_reader.comprehension import Checked, QuestionsFailed
from franki_reader.editor import EditFailed
from franki_reader.japanese import JapaneseLexicon
from franki_reader.languages import Code
from franki_reader.mishearing import BY_SOUND
from franki_reader.situations import SituationFailed
from franki_reader.spaced import SpacedLexicon
from franki_reader.unit_cards import (
    MIN_ITEMS,
    QUICK_TRIES,
    RETRY_AFTER,
    RETRY_LATER,
    UNHEARD,
    Reply,
    SetRequest,
    Unit,
    check_message,
    claude_replies,
    claude_set_check,
    claude_sets,
    confirmed,
    corrected_reply,
    read_conversation,
    read_opener,
    read_reply,
    read_set,
    reply_message,
    reply_system,
    request_message,
    same,
    state_of,
    system_message,
    unknown,
    write_set,
)

FAMILY = Unit(
    "es-family",
    "Family",
    "Say who is in your family and who you live with.",
    "Showing a friend photos of your family",
    ("es.preterite", "th.ever", "es.nope"),
    (("la madre", "mother"), ("la zarandaja", "trifle")),
)


def conversation(first: str = "¿Quién es ella?", **over: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "context": "Pablo is showing Ana a photo.",
        "people": [
            {"name": "Ana", "written": "Ana", "gender": "female"},
            {"name": "Pablo", "written": "Pablo", "gender": "male"},
        ],
        "lines": [
            {"speaker": 1, "text": first, "english": "Who is she?"},
            {"speaker": 2, "text": "Es mi hermana.", "english": "She's my sister."},
            {"speaker": 1, "text": "¿Vive contigo?", "english": "Does she live with you?"},
            {"speaker": 2, "text": "No, vive con la madre.", "english": "No, with our mother."},
        ],
        "question": "Who does Pablo's sister live with?",
        "choices": ["Her mother", "Pablo", "Her husband"],
        "answer": 1,
        "line": 4,
        "why": "She lives with her mother.",
    }
    return {**base, **over}


def opener(text: str = "¿Con quién vives?", **over: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "who": "Señora Ruiz",
        "gender": "female",
        "place": "At her shop.",
        "text": text,
        "english": "Who do you live with?",
        "example": "Vivo con mi hermano.",
        "example_english": "I live with my brother.",
        "reply": "Qué bien.",
        "reply_english": "How nice.",
    }
    return {**base, **over}


def lines(*texts: str) -> list[dict[str, Any]]:
    return [{"speaker": i % 2 + 1, "text": t, "english": "Something."} for i, t in enumerate(texts)]


def read(raw: object, language: Code = "es", unit: Unit = FAMILY) -> tuple[Any, list[str]]:
    return read_conversation(raw, language, unit, TH if language == "th" else ES)


# ==== What is kept ====


def test_a_conversation_is_kept_with_its_choices_in_another_order() -> None:
    kept, problems = read(conversation())
    assert problems == [] and kept is not None
    assert kept["choices"][kept["answer"]] == "Her mother"
    assert sorted(kept["choices"]) == ["Her husband", "Her mother", "Pablo"]
    assert (kept["line"], kept["lines"][3]["speaker"]) == (3, 1)
    assert kept["people"] == [
        {"name": "Ana", "gender": "female"},
        {"name": "Pablo", "gender": "male"},
    ]


@pytest.mark.parametrize(
    ("over", "said"),
    [
        ({"people": conversation()["people"][:1]}, "two people"),
        ({"lines": conversation()["lines"][:3]}, "exactly 4 lines"),
        ({"line": 5}, "`line`"),
        ({"answer": 0}, "`answer`"),
        ({"choices": ["Her mother", "her mother", "Pablo"]}, "different short answers"),
        ({"question": "Who — does she live with?"}, "context, question and why"),
        ({"lines": lines("Hola.", "Hola.", "Hola.", "Vive|sola.")}, "its text"),
    ],
)
def test_a_conversation_with_a_part_missing_is_dropped(over: dict[str, Any], said: str) -> None:
    kept, problems = read(conversation(**over))
    assert kept is None and said in " ".join(problems)


def test_two_men_would_sound_alike() -> None:
    men = [{**p, "gender": "male"} for p in conversation()["people"]]
    assert read(conversation(people=men))[0] is None
    one = [conversation()["people"][0]] * 2
    assert read(conversation(people=one))[0] is None


def test_the_answers_line_has_only_words_the_learner_knows() -> None:
    # The unit's own words and the names count as known, so this one is kept.
    assert read(conversation(lines=lines("Hola, Pablo.", "Hola.", "Hola.", "Una zarandaja.")))[0]
    strange = lines("Hola.", "Hola.", "Hola.", "Un chirimbolo.")
    kept, problems = read(conversation(lines=strange))
    assert kept is None and "chirimbolo" in problems[0]
    # Elsewhere a couple are allowed.
    assert read(conversation(lines=lines("Un chirimbolo.", "Hola.", "Hola.", "Hola.")))[0]
    many = lines("Un chirimbolo garlito.", "Embolsamos garlitos.", "Hola.", "Hola.")
    assert "Too many words" in " ".join(read(conversation(lines=many))[1])


def test_a_units_word_counts_in_the_pieces_a_line_splits_it_into() -> None:
    def left(lexicon: Any, word: str, line: str) -> list[str]:
        return unknown(line, lexicon, Unit("u", "U", "", "", (), ((word, "a word"),)))

    # Nothing is known but the unit's one word, and each of these is two words to the checker.
    assert left(JapaneseLexicon(()), "勉強する", "毎日勉強する。") == ["毎日"]
    assert left(SpacedLexicon("fr", ()), "s'habiller", "Elle va s'habiller.") == ["Elle", "va"]


def test_a_thai_line_uses_the_speakers_own_words() -> None:
    unit = Unit("th-family", "Family", "", "", (), (("แม่", "mother"), ("อยู่", "to live")))
    people = [
        {"name": "Nok", "written": "นก", "gender": "female"},
        {"name": "Ton", "written": "ต้น", "gender": "male"},
    ]
    wrong = lines("แม่ครับ", "แม่ครับ", "แม่คะ", "แม่ครับ")
    kept, problems = read(conversation(people=people, lines=wrong), "th", unit)
    assert kept is None and "Nok is a woman" in problems[0]


def test_an_opener_is_kept_or_says_what_was_wrong() -> None:
    kept, problems = read_opener(opener(), "es", FAMILY, ES)
    assert problems == [] and kept is not None
    assert (kept["who"], kept["place"]) == ("Señora Ruiz", "At her shop")
    assert kept["example_english"] == "I live with my brother."
    strange = read_opener(opener("¿Un chirimbolo?"), "es", FAMILY, ES)
    assert strange[0] is None and "chirimbolo" in strange[1][0]
    assert read_opener(opener(gender="other"), "es", FAMILY, ES)[0] is None
    assert read_opener(opener(reply=""), "es", FAMILY, ES)[0] is None
    assert read_opener("nope", "es", FAMILY, ES) == (None, [])


def test_a_thai_example_fits_a_man_or_a_woman() -> None:
    thai = {"text": "ไปไหนคะ", "example": "ไปตลาดครับ", "reply": "ดีค่ะ"}
    unit = Unit("th-out", "Out", "", "", (), (("ไป", "go"), ("ไหน", "where"), ("ตลาด", "market")))
    kept, problems = read_opener(opener(**thai), "th", unit, TH)
    assert kept is None and any("for a man or a woman" in p for p in problems)
    # What the person says fits them.
    he = read_opener(opener(**{**thai, "example": "ไปตลาด"}, gender="male"), "th", unit, TH)
    assert he[0] is None and "is a man" in he[1][0]


def test_a_set_keeps_each_line_once() -> None:
    request = SetRequest("es", "replying", FAMILY, ())
    kept, problems = read_set({"items": [opener(), opener(), opener(who="")]}, request, ES)
    assert len(kept) == 1 and len(problems) == 1
    assert read_set("nope", request, ES) == ([], [])


# ==== The second model's check ====


def test_a_question_with_no_clear_answer_or_one_to_guess_is_dropped() -> None:
    items = [read(conversation(q))[0] for q in ("¿Quién es ella?", "¿Quién es él?", "Hola.")]
    right = items[0]["answer"]
    wrong = (right + 1) % 3
    kept, problems = confirmed(
        items, [Checked(right, None), Checked(wrong, None), Checked(right, right)]
    )
    assert kept == items[:1]
    assert "one answer clearly right" in problems[0] and "without the conversation" in problems[1]


def test_the_check_reads_the_conversation_once_and_not_once() -> None:
    item = read(conversation())[0]
    assert "Ana: ¿Quién es ella? (Who is she?)" in check_message([item], True)
    assert "¿Quién es ella?" not in check_message([item], False)
    answers = json.dumps({"answers": [{"question": 1, "choice": item["answer"] + 1}]})
    fake = FakeClient(response("end_turn", answers))
    got, _ = finish(claude_set_check(fake)("es", [item]))  # type: ignore[arg-type]
    # The fake answers both the same: read, and unread.
    assert got == [Checked(item["answer"], item["answer"])] and len(fake.calls) == 2


# ==== The requests ====


def test_the_request_describes_the_unit() -> None:
    request = SetRequest("es", "listening", FAMILY, ())
    message = request_message(request)
    assert '"Family"' in message and "- la madre: mother" in message
    # Only the language's own points, by name.
    assert "es.nope" not in message and "th.ever" not in message and "Its grammar:" in message
    assert "exactly 4" in message and "first draft" not in message
    again = request_message(SetRequest("es", "listening", FAMILY, (), ("Too long: Hola",)))
    assert again.endswith("- Too long: Hola")
    assert "learner's words" in system_message(request)
    thai = request_message(SetRequest("th", "replying", FAMILY, ()))
    assert "no spaces between words" in thai and "no ครับ, ค่ะ or คะ" in thai


def test_claude_is_asked_for_the_kinds_own_parts() -> None:
    fake = FakeClient(response("end_turn", json.dumps({"items": [opener()]})))
    request = SetRequest("es", "replying", FAMILY, ())
    raw, _ = finish(claude_sets(fake)(request))  # type: ignore[arg-type]
    assert raw["items"][0]["who"] == "Señora Ruiz"
    schema = fake.calls[0]["output_config"]["format"]["schema"]
    assert "example" in schema["properties"]["items"]["items"]["required"]


# ==== When a set is written ====

KEY: unit_cards.Key = ("es", "es-family", "replying")


class Writer:
    def __init__(self, *answers: Any) -> None:
        self.answers = list(answers)
        self.requests: list[SetRequest] = []

    async def __call__(self, request: SetRequest) -> tuple[Any, Any]:
        self.requests.append(request)
        got = self.answers.pop(0)
        if isinstance(got, Exception):
            raise got
        return got, COST


OPENERS = ["¿Con quién vives?", "¿Quién es ella?", "¿Tienes hermanos?", "¿Quién es él?"]


def openers(*texts: str) -> dict[str, Any]:
    return {"items": [opener(t) for t in texts]}


def run(conn: Any, writer: Any, at: Any = NOW, kind: Any = "replying", check: Any = None) -> None:
    asyncio.run(
        write_set(conn, lambda _: ([], ES), writer, check, "es", kind, FAMILY, lambda: at, set())
    )


def spent(conn: Any) -> list[str]:
    return [f for (f,) in conn.execute("SELECT feature FROM call_costs")]


def test_a_set_is_written_once_and_kept() -> None:
    conn = connect()
    writer = Writer(openers(*OPENERS))
    assert state_of(conn, KEY, NOW, True, set()) == ("writing", [])
    run(conn, writer)
    run(conn, writer)
    state, items = state_of(conn, KEY, NOW, True, set())
    assert state == "ready" and [i["text"] for i in items] == OPENERS
    assert len(writer.requests) == 1 and spent(conn) == ["unit_cards"]
    # The other kind is its own set, and with no Claude key a kept one still answers.
    assert state_of(conn, ("es", "es-family", "listening"), NOW, True, set())[0] == "writing"
    assert state_of(conn, KEY, NOW, False, set())[0] == "ready"


def test_too_few_are_asked_for_once_more_with_what_was_wrong() -> None:
    conn = connect()
    writer = Writer(
        {"items": [opener(OPENERS[0]), opener("¿Un chirimbolo?")]}, openers(*OPENERS[:3])
    )
    run(conn, writer)
    assert "chirimbolo" in writer.requests[1].problems[0]
    # What passed the first time is kept, once.
    assert [i["text"] for i in state_of(conn, KEY, NOW, True, set())[1]] == OPENERS[:3]
    assert len(spent(conn)) == 2


def test_a_failed_set_waits_longer_each_time_and_is_never_given_up() -> None:
    conn = connect()
    few = openers(*OPENERS[: MIN_ITEMS - 1])
    writer = Writer(*[few, few] * 2, EditFailed("No edits (refusal)", COST), few, few)
    run(conn, writer)
    assert state_of(conn, KEY, NOW, True, set())[0] == "failed"
    run(conn, writer)  # too soon: not tried
    assert len(writer.requests) == 2
    at = NOW
    for _ in range(QUICK_TRIES - 1):
        at += RETRY_AFTER
        assert state_of(conn, KEY, at, True, set())[0] == "writing"
        run(conn, writer, at)
    assert state_of(conn, KEY, at + RETRY_AFTER, True, set())[0] == "failed"
    assert state_of(conn, KEY, at + RETRY_LATER, True, set())[0] == "writing"
    kept = store.unit_card_set(conn, *KEY)
    assert kept is not None and (kept.items, kept.tries) == (None, QUICK_TRIES)
    assert len(spent(conn)) == 5


def test_a_listening_set_keeps_the_questions_the_check_agrees_with() -> None:
    conn = connect()
    key: unit_cards.Key = ("es", "es-family", "listening")
    texts = [*OPENERS, "Hola."]

    async def check(language: Code, items: list[dict[str, Any]]) -> tuple[list[Checked], Any]:
        return [Checked(None if i == 0 else it["answer"], None) for i, it in enumerate(items)], COST

    run(conn, Writer({"items": [conversation(t) for t in texts]}), kind="listening", check=check)
    items = state_of(conn, key, NOW, True, set())[1]
    assert [i["lines"][0]["text"] for i in items] == texts[1:]
    assert len(spent(conn)) == 2

    async def broken(language: Code, items: Any) -> tuple[list[Checked], Any]:
        raise QuestionsFailed("Claude didn't answer", COST)

    conn = connect()
    run(conn, Writer({"items": [conversation()]}), kind="listening", check=broken)
    assert state_of(conn, key, NOW, True, set())[0] == "failed"


def test_states_without_claude_or_while_writing() -> None:
    conn = connect()
    assert state_of(conn, KEY, NOW, False, set())[0] == "off"
    assert state_of(conn, KEY, NOW, True, {KEY})[0] == "writing"


# ==== A reply ====


def reply(said: str = "Vivo mi hermano", **over: Any) -> Reply:
    base: dict[str, Any] = {
        "language": "es",
        "unit": FAMILY,
        "who": "Señora Ruiz",
        "place": "At her shop",
        "gender": "female",
        "text": "¿Con quién vives?",
        "english": "Who do you live with?",
        "said": said,
        "spoken": True,
    }
    return Reply(**{**base, **over})


def answer(**over: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "heard": "",
        "corrected": "Vivo con mi hermano.",
        "corrected_english": "I live with my brother.",
        "note": "Con (with) goes before the person you live with.",
        "missed": True,
        "reply": "Qué bien.",
        "reply_english": "How nice.",
        "kind": "word_order",
        "case": "",
        "governor": "",
    }
    return {**base, **over}


def test_a_reply_with_a_mistake_is_corrected() -> None:
    got = read_reply(answer(), reply())
    assert (got["right"], got["missed"], got["corrected"]) == (False, True, "Vivo con mi hermano.")
    assert got["note"].startswith("Con (with)") and got["reply"] == "Qué bien."
    assert corrections_named(got) == [("Vivo mi hermano", "Vivo con mi hermano.")]


def corrections_named(got: dict[str, Any]) -> list[tuple[str, str]]:
    return [(c.written, c.corrected) for c in unit_cards.corrections_of(got)]


def test_punctuation_alone_is_no_mistake() -> None:
    said = reply("vivo con mi hermano")
    got = read_reply(answer(missed=False, note="A full stop."), said)
    assert (got["right"], got["missed"], got["note"]) == (True, False, "")
    assert got["corrected"] == "vivo con mi hermano" and unit_cards.corrections_of(got) == []
    assert same("อยู่กับแฟน", "อยู่ กับแฟน!") and not same("อยู่แฟน", "อยู่กับแฟน")


def test_a_right_line_that_doesnt_answer_says_so() -> None:
    got = read_reply(answer(corrected="Hola", note="That doesn't say who."), reply("hola"))
    assert (got["right"], got["missed"], got["note"]) == (True, True, "That doesn't say who.")


def test_an_answer_nobody_could_follow_fits_again() -> None:
    lost = answer(corrected="", missed=False, reply="", reply_english="", note="Not clear.")
    got = read_reply(lost, reply("bla bla"))
    assert (got["right"], got["missed"], got["corrected"], got["reply"]) == (False, True, "", "")
    assert unit_cards.corrections_of(got) == []


def test_what_was_meant_is_shown_in_the_languages_script() -> None:
    said = reply("yuu gap faen", language="th", spoken=False)
    got = read_reply(answer(heard="อยู่กับแฟน", corrected="อยู่กับแฟน", missed=False), said)
    assert (got["said"], got["right"]) == ("อยู่กับแฟน", True)


def test_a_reply_in_the_other_genders_words_is_left_out() -> None:
    thai = reply("อยู่แฟน", language="th")
    assert read_reply(answer(reply="ดีครับ"), thai)["reply"] == ""
    kept = read_reply(answer(reply="ดีค่ะ"), thai)
    assert (kept["reply"], kept["reply_english"]) == ("ดีค่ะ", "How nice.")


def test_the_prompt_says_how_it_was_answered_and_whose_forms_are_right() -> None:
    assert "speech recognition" in reply_system(reply())
    assert BY_SOUND in reply_system(reply()) and BY_SOUND not in reply_system(reply(spoken=False))
    typed = reply_system(reply(spoken=False, language="th", learner="male"))
    assert "They typed" in typed and "ผม and ครับ are right for him" in typed
    assert "- la madre: mother" in typed
    assert reply_message(reply()).endswith("The learner answered: Vivo mi hermano")
    fake = FakeClient(response("end_turn", json.dumps(answer())))
    got, _ = finish(claude_replies(fake)(reply()))  # type: ignore[arg-type]
    assert got == answer()


# The phone wrote ทราย (sand) for ใส่ ("put it in"), and the first try took that as ไม่ใส่ ("don't").
SAND = reply("ทรายครับขอบคุณนะครับ", language="th", gender="male", text="ข้าวผัดใส่พริกไหมครับ")
NO_CHILI = answer(heard="ไม่ใส่ครับขอบคุณนะครับ", corrected="ไม่ใส่ครับ ขอบคุณครับ", reply="ได้ครับ")
CHILI = answer(heard="ใส่ครับขอบคุณนะครับ", corrected="ใส่ครับ ขอบคุณนะครับ", missed=False, reply="ได้ครับ")


class Tries:
    """Answers a reply with each of `answers` in turn."""

    def __init__(self, *answers: dict[str, Any]) -> None:
        self.answers, self.asked = list(answers), list[Reply]()

    async def __call__(self, said: Reply) -> tuple[dict[str, Any], Any]:
        self.asked.append(said)
        if not self.answers:
            raise SituationFailed("Claude didn't answer. Try again in a moment.", COST)
        return self.answers.pop(0), COST


def test_a_misheard_yes_taken_as_a_no_is_asked_again() -> None:
    check = Tries(NO_CHILI, CHILI)
    got, used = finish(corrected_reply(check, SAND))
    read = read_reply(got, SAND)
    assert (read["said"], read["right"], read["missed"]) == ("ใส่ครับขอบคุณนะครับ", True, False)
    assert "ไม่ใส่ครับขอบคุณนะครับ" not in reply_message(check.asked[0])
    assert "took this as ไม่ใส่ครับขอบคุณนะครับ" in reply_message(check.asked[1])
    assert used.cost_usd() == 2 * COST.cost_usd()


def test_a_no_that_was_never_heard_is_not_shown_as_what_they_said() -> None:
    got, _ = finish(corrected_reply(Tries(NO_CHILI, NO_CHILI), SAND))
    read = read_reply(got, SAND)
    assert (read["said"], read["corrected"], read["reply"]) == (SAND.said, "", "")
    assert read["note"] == UNHEARD and unit_cards.corrections_of(read) == []


def test_an_answer_that_adds_no_no_is_asked_once() -> None:
    typed = replace(SAND, said="mai sai krap", spoken=False)
    for first, said in ((CHILI, SAND), (answer(), reply()), (NO_CHILI, typed)):
        check = Tries(first)
        assert finish(corrected_reply(check, said))[0] == first and len(check.asked) == 1


def test_both_tries_are_paid_for_when_the_second_fails() -> None:
    with pytest.raises(SituationFailed) as failed:
        finish(corrected_reply(Tries(NO_CHILI), SAND))
    assert failed.value.usage.cost_usd() == 2 * COST.cost_usd()


# ==== Through the API ====

UNIT_BODY = {
    "id": "es-family",
    "title": "Family",
    "goal": "Say who is in your family.",
    "scene": "Showing photos",
    "points": ["es.preterite"],
    "words": [{"text": "la madre", "english": "mother"}],
}


def body(kind: str) -> dict[str, Any]:
    return {"language": "es", "kind": kind, "unit": UNIT_BODY}


def test_the_route_writes_in_the_background_then_answers_with_voices() -> None:
    app, engine, _ = client(write_unit_cards=Writer(openers(*OPENERS)))
    first = app.post("/api/unit-cards", json=body("replying"), headers=AUTH)
    assert first.status_code == 200 and first.json()["state"] == "writing"
    ready = app.post("/api/unit-cards", json=body("replying"), headers=AUTH).json()
    assert ready["state"] == "ready" and ready["conversations"] == []
    woman = engine.voices_for("es")["female"]
    assert (ready["openers"][0]["who"], ready["openers"][0]["voice"]) == ("Señora Ruiz", woman)
    assert app.post("/api/unit-cards", json=body("replying")).status_code == 401
    assert app.get("/api/costs", headers=AUTH).json()["other_calls"]["cost_usd"] > 0


def test_a_conversations_people_have_a_voice_each() -> None:
    texts = [*OPENERS]
    app, engine, _ = client(
        write_unit_cards=Writer({"items": [conversation(t) for t in texts]}),
    )
    app.post("/api/unit-cards", json=body("listening"), headers=AUTH)
    ready = app.post("/api/unit-cards", json=body("listening"), headers=AUTH).json()
    voices = engine.voices_for("es")
    people = ready["conversations"][0]["people"]
    assert [p["voice"] for p in people] == [voices["female"], voices["male"]]
    assert ready["openers"] == []


def test_the_route_without_claude() -> None:
    app, _, _ = client()
    got = app.post("/api/unit-cards", json=body("listening"), headers=AUTH).json()
    assert got["state"] == "off"
    refused = app.post("/api/unit-cards/reply", json=reply_body(), headers=AUTH)
    assert refused.status_code == 503 and "check your reply" in refused.json()["detail"]


def reply_body(**over: Any) -> dict[str, Any]:
    return {
        "language": "es",
        "unit": UNIT_BODY,
        "who": "Señora Ruiz",
        "place": "At her shop",
        "gender": "female",
        "text": "¿Con quién vives?",
        "english": "Who do you live with?",
        "said": " Vivo  mi hermano ",
        "spoken": True,
        **over,
    }


def test_a_reply_is_corrected_and_its_mistake_kept_with_the_others() -> None:
    seen: list[Reply] = []

    async def check(said: Reply) -> tuple[dict[str, Any], Any]:
        seen.append(said)
        return answer(), COST

    app, engine, _ = client(check_unit_reply=check)
    got = app.post("/api/unit-cards/reply", json=reply_body(speaker="feminine"), headers=AUTH)
    assert got.status_code == 200, got.text
    assert got.json()["corrected"] == "Vivo con mi hermano."
    assert (seen[0].said, seen[0].learner) == ("Vivo mi hermano", "female")
    back = app.get("/api/corrections?language=es", headers=AUTH).json()["corrections"]
    assert [(c["source"], c["corrected"]) for c in back] == [("replies", "Vivo con mi hermano.")]
    # What the app needs to count it, and to say that it was no mistake.
    assert got.json()["correction"] == back[0]["id"] and got.json()["mistake"]["case"] is None
    week = app.get("/api/week?language=es&start=2026-12-14T04:00:00", headers=AUTH).json()
    assert sum(m["count"] for m in week["replies"]) == 1 and week["talk"] == []
    assert spent(engine.conn) == ["unit_cards"]


def test_a_failed_check_says_so_and_its_cost_is_kept() -> None:
    async def check(_: Reply) -> tuple[dict[str, Any], Any]:
        raise SituationFailed("Claude didn't answer. Try again in a moment.", COST)

    app, engine, _ = client(check_unit_reply=check)
    got = app.post("/api/unit-cards/reply", json=reply_body(), headers=AUTH)
    assert got.status_code == 503 and got.json()["detail"].startswith("Claude didn't answer")
    assert spent(engine.conn) == ["unit_cards"]
    assert corrections.to_bring_back(engine.conn, "es", NOW) == []
