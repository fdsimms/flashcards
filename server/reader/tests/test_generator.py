import asyncio
from collections.abc import Awaitable
from types import SimpleNamespace
from typing import Any, TypeVar

import pytest

from franki_reader import generator
from franki_reader.coverage import Lexicon
from franki_reader.generator import (
    DRAFT_SCHEMA,
    EFFORT,
    MAX_ATTEMPTS,
    MAX_NAMES,
    MAX_TOKENS,
    MODEL,
    REGISTERS,
    REQUEST_TIMEOUT_SECONDS,
    RETRY_EFFORT,
    RETRY_MAX_TOKENS,
    STORY_EFFORT,
    GenerationFailed,
    TextRequest,
    Usage,
    claude_ask,
    drop_reasons,
    generate,
    request_message,
    system_prompt,
)
from franki_reader.languages import LANGUAGES, Code
from franki_reader.lexicon import Entry

T = TypeVar("T")

ENTRIES = [
    Entry(1, "ฉัน", "I; me", "mature"),
    Entry(2, "อยาก", "want to", "mature"),
    Entry(3, "กิน", "eat", "mature"),
    Entry(4, "ข้าวเหนียวมะม่วง", "mango sticky rice", "young"),
    Entry(5, "ครับ", "polite particle (male)", "mature"),
    Entry(6, "รับอะไรดี", "what would you like?", "mature"),
    Entry(7, "ทอน", "give change", "unreviewed"),
    Entry(8, "ผม", "I (a man)", "mature"),
]
LEXICON = Lexicon(e.text for e in ENTRIES if e.tier != "unreviewed")
MANGO = ENTRIES[3]


def draft(*texts: str, glosses: dict[str, str] | None = None) -> dict[str, Any]:
    return {
        "title": "At the stall",
        "roles": {"A": "Vendor", "B": "Customer"},
        "genders": {"A": "male", "B": "male"},
        "characters": {"A": "shopkeeper", "B": "friend"},
        "lines": [
            {"speaker": "AB"[i % 2], "text": t, "english": f"line {i}"} for i, t in enumerate(texts)
        ],
        "glosses": [{"word": w, "english": e} for w, e in (glosses or {}).items()],
    }


GOOD = draft("ผม|อยาก|กิน|*ข้าวเหนียวมะม่วง*|ครับ", "*ข้าวเหนียวมะม่วง*|ครับ")


class ScriptedModel:
    """Returns the given drafts in order and records every conversation it was sent."""

    def __init__(self, *drafts: dict[str, Any] | Exception) -> None:
        self.drafts = list(drafts)
        self.sent: list[list[dict[str, Any]]] = []

    async def __call__(
        self, messages: list[dict[str, Any]]
    ) -> tuple[dict[str, Any], list[Any], Usage]:
        self.sent.append(list(messages))
        d = self.drafts.pop(0)
        if isinstance(d, Exception):
            raise d
        return d, [{"type": "text", "text": "draft"}], Usage(100, 50, 1000, 0)


def run(model: ScriptedModel, request: TextRequest) -> Any:
    return asyncio.run(generate(model, LEXICON, request))


def test_a_good_first_draft_passes_in_one_attempt() -> None:
    result = run(ScriptedModel(GOOD), TextRequest("food", (MANGO,)))
    assert result.passed and result.attempts == 1
    assert result.coverage.ratio == 1.0
    assert result.glosses["ข้าวเหนียวมะม่วง"] == "mango sticky rice"


def test_the_models_roles_for_the_speakers_are_kept() -> None:
    result = run(ScriptedModel(GOOD), TextRequest("food", (MANGO,)))
    assert result.roles == {"A": "Vendor", "B": "Customer"}


def test_a_draft_under_the_floor_goes_back_with_the_words_named() -> None:
    bad = draft("ผม|อยาก|ทอน|ครับ", "*ข้าวเหนียวมะม่วง*|*ข้าวเหนียวมะม่วง*")
    model = ScriptedModel(bad, GOOD)
    result = run(model, TextRequest("food", (MANGO,)))

    assert result.passed and result.attempts == 2
    revision = model.sent[1]
    assert [m["role"] for m in revision] == ["user", "assistant", "user"]
    assert "ทอน" in revision[2]["content"]
    assert "not in the list" in revision[2]["content"]


def test_partial_words_are_named_separately() -> None:
    bad = draft("ผม|รับ|ครับ", "*ข้าวเหนียวมะม่วง*|*ข้าวเหนียวมะม่วง*")
    model = ScriptedModel(bad, GOOD)
    run(model, TextRequest("food", (MANGO,)))
    assert "only appear inside longer list entries" in model.sent[1][2]["content"]
    assert "รับ" in model.sent[1][2]["content"]


def test_a_stretch_word_used_once_is_enough() -> None:
    once = draft("ผม|อยาก|กิน|*ข้าวเหนียวมะม่วง*|ครับ")
    result = run(ScriptedModel(once, GOOD), TextRequest("food", (MANGO,)))
    assert result.attempts == 1
    assert result.stretch == ("ข้าวเหนียวมะม่วง",)


def test_a_listed_stretch_word_missing_from_the_text_is_sent_back() -> None:
    missing = draft("ผม|อยาก|กิน|ครับ")
    model = ScriptedModel(missing, GOOD)
    result = run(model, TextRequest("food", (MANGO,)))
    assert result.attempts == 2
    assert "don't appear in the text: ข้าวเหนียวมะม่วง" in model.sent[1][2]["content"]


def test_gives_up_after_three_attempts_and_does_not_pass() -> None:
    bad = draft("ทอน|ทอน|ฉัน")
    model = ScriptedModel(*[bad] * MAX_ATTEMPTS)
    result = run(model, TextRequest("food"))
    assert not result.passed
    assert result.attempts == MAX_ATTEMPTS
    assert len(model.sent) == MAX_ATTEMPTS


def test_the_conversation_is_append_only() -> None:
    bad = draft("ทอน|ฉัน")
    model = ScriptedModel(bad, bad, bad)
    run(model, TextRequest("food"))
    first, second, third = model.sent
    assert second[: len(first)] == first
    assert third[: len(second)] == second


def test_missing_glosses_are_reported() -> None:
    almost = draft(*["ผม|อยาก|กิน|ครับ"] * 6, "ทอน")
    result = run(ScriptedModel(almost), TextRequest("food"))
    assert result.passed
    assert result.missing_glosses == ("ทอน",)
    glossed = draft(*["ผม|อยาก|กิน|ครับ"] * 6, "ทอน", glosses={"ทอน": "change"})
    assert run(ScriptedModel(glossed), TextRequest("food")).missing_glosses == ()


def test_a_draft_with_no_lines_fails() -> None:
    with pytest.raises(GenerationFailed):
        run(ScriptedModel({"title": "x", "lines": [], "glosses": []}), TextRequest("food"))


def test_more_than_four_stretch_words_is_refused() -> None:
    with pytest.raises(ValueError):
        TextRequest("food", tuple(ENTRIES[:5]))


def test_system_prompt_lists_only_known_words_and_is_stable() -> None:
    prompt = system_prompt(ENTRIES)
    assert "ข้าวเหนียวมะม่วง | mango sticky rice | Y" in prompt
    assert "ฉัน | I; me | M" in prompt
    assert "ทอน" not in prompt
    assert system_prompt(list(reversed(ENTRIES))) == prompt


class FakeClient:
    def __init__(self, response: Any) -> None:
        self.calls: list[dict[str, Any]] = []
        self.response = response
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self.create))

    async def create(self, **kwargs: Any) -> Any:
        self.calls.append(kwargs)
        return self.response


def finish(call: Awaitable[T]) -> T:
    """Runs one call of a `claude_*` writer, which is typed as an awaitable, not a coroutine."""

    async def wait() -> T:
        return await call

    return asyncio.run(wait())


def response(stop_reason: str, text: str | None) -> Any:
    content = [SimpleNamespace(type="text", text=text)] if text is not None else []
    usage = SimpleNamespace(
        input_tokens=120,
        output_tokens=900,
        cache_read_input_tokens=15000,
        cache_creation_input_tokens=None,
    )
    return SimpleNamespace(
        stop_reason=stop_reason, content=content, usage=usage, model="claude-sonnet-5-5"
    )


def test_claude_ask_sends_the_cached_lexicon_schema_and_fallback() -> None:
    import json

    client = FakeClient(response("end_turn", json.dumps(GOOD)))
    ask = claude_ask(client, ENTRIES)  # type: ignore[arg-type]
    parsed, _content, used = asyncio.run(ask([{"role": "user", "content": "hi"}]))

    assert parsed == GOOD
    assert used == Usage(120, 900, 15000, 0, "claude-sonnet-5-5")
    call = client.calls[0]
    assert call["model"] == MODEL
    assert call["system"][0]["cache_control"] == {"type": "ephemeral"}
    assert call["output_config"]["format"]["type"] == "json_schema"
    assert call["fallbacks"] == "default"
    assert call["betas"] == ["server-side-fallback-2026-07-01"]
    assert "thinking" not in call


@pytest.mark.parametrize(
    ("stop_reason", "text"),
    [("refusal", None), ("end_turn", None), ("end_turn", "not json")],
)
def test_claude_ask_turns_bad_responses_into_generation_failed(
    stop_reason: str, text: str | None
) -> None:
    ask = claude_ask(FakeClient(response(stop_reason, text)), ENTRIES)  # type: ignore[arg-type]
    with pytest.raises(GenerationFailed) as failed:
        asyncio.run(ask([{"role": "user", "content": "hi"}]))
    assert failed.value.usage.output_tokens == 900  # the call is still paid for


def test_usage_adds_up_across_attempts() -> None:
    bad = draft("ทอน|ฉัน")
    result = run(ScriptedModel(bad, GOOD), TextRequest("food", (MANGO,)))
    assert result.usage == Usage(200, 100, 2000, 0)


def test_cost_uses_the_model_prices() -> None:
    # 1M of each at Sonnet 5.5 prices: $2 in, $10 out, $0.20 cache read, $2.50 cache write.
    assert Usage(1_000_000, 1_000_000, 1_000_000, 1_000_000).cost_usd() == pytest.approx(14.70)


def test_claude_ask_turns_an_api_error_into_generation_failed() -> None:
    import anthropic
    import httpx2

    class Down:
        def __init__(self) -> None:
            self.beta = SimpleNamespace(messages=SimpleNamespace(create=self.create))

        async def create(self, **kwargs: Any) -> Any:
            raise anthropic.APIConnectionError(request=httpx2.Request("POST", "https://x"))

    ask = claude_ask(Down(), ENTRIES)  # type: ignore[arg-type]
    with pytest.raises(GenerationFailed, match="APIConnectionError"):
        asyncio.run(ask([{"role": "user", "content": "hi"}]))


def test_the_answering_model_is_recorded_and_priced() -> None:
    import json

    reply = response("end_turn", json.dumps(GOOD))
    reply.model = "claude-opus-4-8"
    _, _, used = asyncio.run(claude_ask(FakeClient(reply), ENTRIES)([]))  # type: ignore[arg-type]
    assert used.model == "claude-opus-4-8"
    assert Usage(1_000_000, model="claude-opus-4-8").cost_usd() == pytest.approx(5.0)
    assert Usage(1_000_000, model="something-new").cost_usd() == pytest.approx(2.0)
    # A dated id is priced as the model it names.
    assert Usage(1_000_000, model="claude-haiku-5-5-20261101").cost_usd() == pytest.approx(0.10)
    # Added up, each part keeps its own model's price, though the sum names the last model.
    mixed = Usage(1_000_000, model="claude-sonnet-5-5") + Usage(1_000, model="claude-opus-4-8")
    assert mixed.model == "claude-opus-4-8" and mixed.input_tokens == 1_001_000
    assert mixed.cost_usd() == pytest.approx(2.005)
    assert (Usage() + mixed).cost_usd() == pytest.approx(2.005)


# ==== Choosing stretch words ====

ORDER = ENTRIES[5]  # รับอะไรดี


def test_the_model_is_offered_words_to_choose_from() -> None:
    model = ScriptedModel(GOOD)
    result = run(model, TextRequest("food", (MANGO, ORDER), choose=2))

    assert result.passed
    assert result.stretch == ("ข้าวเหนียวมะม่วง",)
    assert result.glosses["ข้าวเหนียวมะม่วง"] == "mango sticky rice"
    asked = model.sent[0][0]["content"]
    assert "pick 1 to 2 of these that fit the topic" in asked
    assert "รับอะไรดี" in asked


def test_a_draft_that_chooses_no_stretch_word_goes_back() -> None:
    model = ScriptedModel(draft("ผม|อยาก|กิน|ครับ"), GOOD)
    result = run(model, TextRequest("food", (MANGO, ORDER), choose=1))

    assert result.passed and result.attempts == 2
    assert "No stretch word from the list was used" in model.sent[1][2]["content"]


def test_a_draft_that_chooses_too_many_goes_back() -> None:
    both = draft("*ข้าวเหนียวมะม่วง*|*รับอะไรดี*", "*ข้าวเหนียวมะม่วง*|*รับอะไรดี*")
    model = ScriptedModel(both, GOOD)
    result = run(model, TextRequest("food", (MANGO, ORDER), choose=1))

    assert result.passed and result.attempts == 2
    assert "Use at most 1 stretch words" in model.sent[1][2]["content"]
    assert result.stretch == ("ข้าวเหนียวมะม่วง",)


def test_a_chosen_word_used_once_is_enough() -> None:
    once = draft("ผม|อยาก|กิน|*ข้าวเหนียวมะม่วง*|ครับ")
    result = run(ScriptedModel(once, GOOD), TextRequest("food", (MANGO, ORDER), choose=2))
    assert result.attempts == 1
    assert result.stretch == ("ข้าวเหนียวมะม่วง",)


def test_a_story_episode_uses_every_practice_word_it_may() -> None:
    # Told "1 to N that fit", a story's dinner-scene episodes used one practice word each.
    from franki_reader.generator import StoryContext

    story = StoryContext(2, "", "Noi's stall")
    asked = request_message(TextRequest("a stall", (MANGO, ORDER), choose=2, story=story))
    assert "pick 2 of these" in asked and "1 to 2" not in asked
    assert "let the ones you pick shape what happens" in asked
    # As many as were offered, when fewer were.
    assert "pick 1 of these" in request_message(
        TextRequest("a stall", (MANGO,), choose=2, story=story)
    )

    both = draft("*ข้าวเหนียวมะม่วง*|*รับอะไรดี*|ครับ", "*ข้าวเหนียวมะม่วง*|*รับอะไรดี*|ครับ")
    model = ScriptedModel(GOOD, both)
    result = run(model, TextRequest("a stall", (MANGO, ORDER), choose=2, story=story))
    assert result.attempts == 2
    assert (
        "Use 2 stretch words from the list, each wrapped in asterisks; this draft uses only "
        "ข้าวเหนียวมะม่วง." in model.sent[1][2]["content"]
    )
    assert set(result.stretch) == {"ข้าวเหนียวมะม่วง", "รับอะไรดี"}


def test_choosing_has_the_same_limits() -> None:
    with pytest.raises(ValueError):
        TextRequest("food", tuple(ENTRIES[:6]), choose=5)
    with pytest.raises(ValueError):
        TextRequest("food", (), choose=1)
    TextRequest("food", tuple(ENTRIES[:6]), choose=4)  # many to choose from is fine


def test_a_story_is_asked_for_by_name_and_a_dialogue_by_default() -> None:
    from franki_reader.generator import request_message

    assert "Write a dialogue of 8 lines." in request_message(TextRequest("food"))
    story = request_message(TextRequest("food", lines=6, form="story"))
    assert "Write a short story of 6 lines." in story


def test_what_really_happened_is_given_to_write_from_and_left_out_when_empty() -> None:
    told = request_message(TextRequest("Half marathon", about="I ran with Noi and got a blister."))
    assert "What really happened, in the learner's words: I ran with Noi and got a blister." in told
    assert "contradicts it" in told
    assert "What really happened" not in request_message(TextRequest("Half marathon"))


def _marked(*marks: bool) -> dict[str, Any]:
    d = draft(*["ผม|อยาก|กิน|ครับ"] * len(marks))
    for line, mark in zip(d["lines"], marks, strict=True):
        line["paragraph"] = mark
    return d


def test_a_story_keeps_its_paragraph_marks_and_the_first_line_opens_one() -> None:
    story = run(
        ScriptedModel(_marked(False, False, True, False)), TextRequest("food", form="story")
    )
    assert [ln.paragraph for ln in story.lines] == [True, False, True, False]


def test_a_story_with_no_marks_has_no_paragraphs() -> None:
    story = run(ScriptedModel(_marked(False, False)), TextRequest("food", form="story"))
    assert [ln.paragraph for ln in story.lines] == [False, False]


def test_a_dialogue_has_no_paragraphs_even_if_the_model_marks_them() -> None:
    result = run(ScriptedModel(_marked(True, True)), TextRequest("food"))
    assert [ln.paragraph for ln in result.lines] == [False, False]


def test_each_line_keeps_the_register_the_model_gave_it() -> None:
    d = draft(*["ผม|อยาก|กิน|ครับ"] * 4)
    for line, register in zip(d["lines"], ("casual", "formal", "gibberish"), strict=False):
        line["register"] = register
    result = run(ScriptedModel(d), TextRequest("food"))
    # A word outside the list is dropped, and so is a missing one (a draft from before the field).
    assert [ln.register for ln in result.lines] == ["casual", "formal", "", ""]


def test_a_word_is_glossed_in_the_sense_it_has_in_its_line_in_every_language() -> None:
    # A Russian text glossed чужим "stranger's" where it was the noun, and дома "at home" where it
    # was the genitive of дом.
    for language in ("th", "ru", "es"):
        assert "has in its line, not its most common one" in " ".join(
            system_prompt(ENTRIES, language).split()
        )


def test_the_register_is_asked_for_in_every_language_and_the_schema() -> None:
    assert '"register"' in system_prompt(ENTRIES, "th")
    assert '"register"' in system_prompt(ENTRIES, "es")
    items = DRAFT_SCHEMA["properties"]["lines"]["items"]
    assert items["properties"]["register"]["enum"] == list(REGISTERS)
    assert "register" in items["required"]


def test_every_language_is_told_a_line_must_be_grammatical_even_with_words_off_the_list() -> None:
    # A line with a word left out to stay in vocabulary ("Κάθεται δίπλα λίμνη") is worse for the
    # learner than a gloss on an extra word, so the prompt says which wins, in Thai and the rest.
    for language in ("th", "es", "el"):
        prompt = system_prompt(ENTRIES, language)
        assert "complete, grammatical" in prompt
        assert "to be grammatical" in prompt or "to fit a listed word in" in prompt


def test_the_system_prompt_is_the_same_for_stories_and_dialogues() -> None:
    # The form goes in the request, so the cached lexicon prefix is shared by both.
    prompt = system_prompt(ENTRIES)
    assert "every line's speaker is N" in prompt
    assert "dialogue" in prompt


# 12 of 13 words known (92.3%), and 10 of 11 (90.9%): under the floor, over the minimum.
NEAR = draft(*["ผม|อยาก|กิน|ครับ"] * 3, "ทอน")
NEARER_MISS = draft(*["ผม|อยาก|กิน|ครับ"] * 2, "ผม|กิน", "ทอน")


def test_when_every_attempt_misses_the_closest_one_over_the_minimum_is_kept() -> None:
    model = ScriptedModel(NEARER_MISS, NEAR, NEARER_MISS)
    result = run(model, TextRequest("food", floor=0.95))
    assert result.passed
    assert not result.floor_met
    assert round(result.coverage.ratio, 3) == 0.923
    assert result.attempts == MAX_ATTEMPTS
    assert len(model.sent) == MAX_ATTEMPTS  # it still tried every attempt first
    one = run(ScriptedModel(GOOD), TextRequest("food", (MANGO,))).usage
    assert (
        result.usage.output_tokens == one.output_tokens * MAX_ATTEMPTS
    )  # every attempt is paid for


CUT_OFF = Usage(100, 4000, 1000, 0)


def test_of_equally_close_misses_the_one_with_more_practice_words_is_kept() -> None:
    from franki_reader.generator import StoryContext

    # A story short of its practice words misses every time; the best attempt isn't the last.
    both = "*ข้าวเหนียวมะม่วง*|*รับอะไรดี*|ครับ"
    one = "*ข้าวเหนียวมะม่วง*|ข้าวเหนียวมะม่วง|ครับ"
    none = "ผม|อยาก|กิน|ครับ"
    offered = (MANGO, ORDER, ENTRIES[0])
    request = TextRequest("a stall", offered, choose=3, story=StoryContext(2, "", "Noi's stall"))
    model = ScriptedModel(draft(one, one), draft(both, both), draft(none, none))
    result = run(model, request)
    assert result.passed
    assert set(result.stretch) == {"ข้าวเหนียวมะม่วง", "รับอะไรดี"}


def test_a_revision_that_fails_keeps_the_closest_earlier_draft_and_its_cost() -> None:
    model = ScriptedModel(NEAR, GenerationFailed("The response was cut off", CUT_OFF))
    result = run(model, TextRequest("food", floor=0.95))
    assert result.passed and not result.floor_met
    assert round(result.coverage.ratio, 3) == 0.923
    assert result.attempts == 2
    assert result.usage == Usage(100, 50, 1000, 0) + CUT_OFF


def test_a_revision_that_fails_with_nothing_kept_is_returned_unpassed_with_its_cost() -> None:
    bad = draft("ทอน|ทอน|ฉัน")
    model = ScriptedModel(bad, bad, GenerationFailed("Claude didn't answer"))
    result = run(model, TextRequest("food"))
    assert not result.passed and result.attempts == MAX_ATTEMPTS
    assert result.usage == Usage(200, 100, 2000, 0)  # stored as dropped, so its cost is on record


def test_a_first_attempt_that_fails_raises_with_its_cost() -> None:
    model = ScriptedModel(GenerationFailed("The response was cut off", CUT_OFF))
    with pytest.raises(GenerationFailed, match="cut off") as failed:
        run(model, TextRequest("food"))
    assert failed.value.usage == CUT_OFF


def test_a_text_that_meets_the_floor_says_so() -> None:
    assert run(ScriptedModel(GOOD), TextRequest("food", (MANGO,))).floor_met


def test_a_text_under_90_still_fails() -> None:
    bad = draft("ทอน|ทอน|ฉัน")
    result = run(ScriptedModel(NEAR, bad, bad), TextRequest("food", floor=0.99))
    # NEAR is 92.3%, under the 99% asked for but over 90%, so it's the one kept.
    assert result.passed and not result.floor_met
    assert not run(ScriptedModel(bad, bad, bad), TextRequest("food")).passed


def test_a_dropped_draft_says_how_far_under_the_floor_it_fell() -> None:
    bad = draft("ทอน|ทอน|ฉัน")
    request = TextRequest("food")
    result = run(ScriptedModel(bad, bad, bad), request)
    assert not result.passed
    reasons = drop_reasons(result, request)
    assert reasons[0].startswith("Below the floor: 33.3% known, the floor is")
    assert list(result.problems) == reasons[1:]


# 19 of 20 words known (95%): inside the range of a 92% target with its 96% ceiling.
IN_BAND = draft(*["ผม|อยาก|กิน|ครับ"] * 4, "ผม|อยาก|กิน|ทอน")


def test_a_draft_over_the_ceiling_is_too_easy_and_goes_back() -> None:
    model = ScriptedModel(GOOD, IN_BAND)
    result = run(model, TextRequest("food", floor=0.92, ceiling=0.96))
    assert result.passed and result.attempts == 2
    assert round(result.coverage.ratio, 2) == 0.95
    assert "too easy" in model.sent[1][-1]["content"]
    assert "between 92% and 96%" in model.sent[1][-1]["content"]


def test_no_ceiling_leaves_an_easy_draft_alone() -> None:
    assert run(ScriptedModel(GOOD), TextRequest("food")).attempts == 1


def test_when_every_attempt_is_too_easy_the_text_is_still_kept() -> None:
    model = ScriptedModel(GOOD, GOOD, GOOD)
    result = run(model, TextRequest("food", (MANGO,), floor=0.92, ceiling=0.96))
    assert result.passed and result.floor_met  # too easy is revised, never refused
    assert result.attempts == MAX_ATTEMPTS


def test_the_models_transliterations_are_kept_for_the_words_it_gave_them_for() -> None:
    d = draft(*["ผม|อยาก|กิน|ครับ"] * 6, "ทอน")
    d["glosses"] = [
        {"word": "ทอน", "english": "change", "translit": " thɔɔn "},
        {"word": "ฉัน", "english": "I", "translit": ""},
    ]
    result = run(ScriptedModel(d), TextRequest("food"))
    assert result.translits == {"ทอน": "thaawn"}  # IPA's ɔɔ, as the cards write it


def test_a_story_lists_the_names_other_stories_use() -> None:
    from franki_reader.generator import StoryContext

    taken = ("Mali, Ton (Mali runs a coffee shop.)",)
    first = request_message(TextRequest("", story=StoryContext(1, "", taken=taken)))
    assert "Mali, Ton (Mali runs a coffee shop.)" in first and "other stories" in first
    later = request_message(TextRequest("", story=StoryContext(2, "", "Noi", taken=taken)))
    assert "Mali, Ton" in later
    alone = request_message(TextRequest("", story=StoryContext(1, "")))
    assert "other stories" not in alone


def test_a_story_episode_asks_to_carry_the_story_on() -> None:
    from franki_reader.generator import StoryContext

    first = request_message(TextRequest("a noodle stall", story=StoryContext(1, "a noodle stall")))
    assert "first episode of an ongoing story" in first and "It's about: a noodle stall" in first
    assert '"series"' in first and '"cast"' in first
    assert "name in the language of the text" in first and "short English name" not in first

    later = request_message(
        TextRequest(
            "a noodle stall",
            story=StoryContext(3, "", "Noi's stall", "Noi sells noodles.", ("One.", "Two.")),
        )
    )
    assert 'episode 3 of an ongoing story, "Noi\'s stall"' in later
    assert "episode 3 of 8 in season 1" in later
    assert "Noi sells noodles." in later and "- One.\n- Two." in later


def test_a_story_episode_is_told_not_to_retell_and_where_the_season_is_going() -> None:
    from franki_reader.generator import SEASON_EPISODES, StoryContext

    def ask(episode: int, plan: str = "") -> str:
        return request_message(
            TextRequest("a stall", story=StoryContext(episode, "", "Noi's stall", plan=plan))
        )

    first = ask(1)
    assert '"plan"' in first and f"seasons of {SEASON_EPISODES} episodes" in first
    mid = ask(4, "Noi finds out who Ton's uncle is.")
    assert "Don't repeat a beat" in mid and "don't retell" in mid
    assert "Where it fits the story, let more than one thing happen" in mid
    # The decision is the choices' job; the text ends on a moment, not on "she must decide".
    assert "never on a line saying a character must decide" in mid
    assert "season's plan so far:\nNoi finds out who Ton's uncle is." in mid
    assert '"plan"' in mid
    # The plan has a shape: the question kept open, each character's want, a line an episode and
    # the threads still open, and the episode is told which line is its own.
    for part in ("Question:", "Wants:", "Episodes:", "Open threads:"):
        assert part in first and part in mid
    assert "stays open until the finale" in mid
    assert 'Write this episode as the plan\'s line "4:" describes it.' in mid
    assert "don't open one again once it's closed" in mid
    # The main characters solve their own problems, and news doesn't come by phone.
    assert "never simply hands them the answer" in mid
    assert "at most one call or message an episode" in mid
    assert "Don't end on a phone ringing" in mid
    assert "decide how it ends" in ask(4)
    assert "next episode is the finale" in ask(SEASON_EPISODES - 1)
    finale = ask(SEASON_EPISODES)
    assert "season finale" in finale and "no cliffhanger" in finale
    opener = ask(SEASON_EPISODES + 1, "The old season's plan.")
    assert "first episode of season 2" in opener and "open a new problem" in opener
    assert "The old season's plan." not in opener


def test_a_season_planned_before_it_starts_is_followed_from_its_first_episode() -> None:
    from franki_reader.generator import SEASON_EPISODES, StoryContext

    plan = "Question: Will Noi keep the stall?\nEpisodes:\n1: Noi finds the rent doubled."

    def ask(episode: int, planned: bool, chosen: str = "") -> str:
        story = StoryContext(
            episode, "a stall", "Noi's stall", plan=plan, planned=planned, chosen=chosen
        )
        return request_message(TextRequest("a stall", story=story))

    first = ask(1, True)
    assert f"The season's plan:\n{plan}\n" in first
    assert 'Write this episode as the plan\'s line "1:" describes it.' in first
    assert "Use the characters the plan names" in first
    assert "Invent two to four characters" not in first
    assert "Invent two to four characters" in ask(1, False)

    opener = ask(SEASON_EPISODES + 1, True, "Noi opens a second stall.")
    assert "first episode of season 2" in opener and f"The season's plan:\n{plan}" in opener
    assert 'line "1:" describes it, starting from the reader\'s choice.' in opener
    assert "Plan how this season will build" not in opener
    # Unplanned, the episode plans the season and isn't shown the last season's plan.
    unplanned = ask(SEASON_EPISODES + 1, False)
    assert "Plan how this season will build" in unplanned and plan not in unplanned


def test_a_story_episode_follows_the_readers_choice_over_the_plans_line() -> None:
    from franki_reader.generator import StoryContext

    msg = request_message(
        TextRequest(
            "a stall",
            story=StoryContext(3, "", "Noi's stall", plan="Episodes: ...", chosen="Noi runs."),
        )
    )
    assert "plan's line \"3:\" describes it, unless the reader's choice changes it." in msg
    assert "where this episode or the reader's choice changes it" in msg


def test_story_request_lists_how_the_latest_episodes_ended() -> None:
    from franki_reader.generator import StoryContext

    msg = request_message(
        TextRequest(
            "a stall",
            story=StoryContext(4, "", "Noi's stall", endings=("Her phone rang.", "Mom called.")),
        )
    )
    assert "each one's last line (English):\n- Her phone rang.\n- Mom called.\n" in msg
    assert "different kind of moment from every one of these" in msg
    none = request_message(TextRequest("a stall", story=StoryContext(4, "", "Noi's stall")))
    assert "How the latest episodes ended" not in none


def test_a_story_episodes_plan_is_kept() -> None:
    result = run(ScriptedModel(dict(GOOD, plan=" Noi meets Ton's uncle. ")), _episode())
    assert result.plan == "Noi meets Ton's uncle."
    assert run(ScriptedModel(GOOD), TextRequest("food")).plan == ""


def test_every_text_is_asked_not_to_be_about_opening_a_container_and_a_stranger() -> None:
    from franki_reader.generator import StoryContext

    for request in (
        TextRequest("food"),
        TextRequest("food", form="story"),
        TextRequest("a stall", story=StoryContext(2, "", "Noi's stall")),
    ):
        assert "Plot: don't build the situation around someone opening a box" in (
            request_message(request)
        )


def _episode_draft(*choices: tuple[str, str]) -> dict[str, Any]:
    return dict(GOOD, choices=[{"text": t, "english": e} for t, e in choices])


def _episode() -> TextRequest:
    from franki_reader.generator import StoryContext

    return TextRequest("a noodle stall", story=StoryContext(2, "", "Noi's stall"))


def test_a_story_episode_asks_for_choices_and_is_told_what_was_chosen() -> None:
    from franki_reader.generator import StoryContext

    first = request_message(TextRequest("a stall", story=StoryContext(1, "a stall")))
    assert '"choices"' in first
    # Each option answers the moment the episode ends on and gives something up.
    assert "costs or risks something the others don't" in first
    assert "Never an option that ignores the moment" in first
    chose = request_message(
        TextRequest("a stall", story=StoryContext(2, "", "Noi's stall", chosen="Noi calls Ton."))
    )
    assert 'chose what happens next: "Noi calls Ton."' in chose
    unchosen = request_message(TextRequest("a stall", story=StoryContext(2, "", "Noi's stall")))
    assert "chose what happens next" not in unchosen


def test_a_story_episodes_choices_are_kept() -> None:
    d = _episode_draft(("ฉัน|กิน", "I eat."), ("อยาก|กิน", "I want to eat."))
    result = run(ScriptedModel(d), _episode())
    assert [(c.text, c.english) for c in result.choices] == [
        ("ฉัน|กิน", "I eat."),
        ("อยาก|กิน", "I want to eat."),
    ]


def test_choices_are_counted_in_coverage_and_sent_back_when_a_word_is_unknown() -> None:
    hard = _episode_draft(("ฉัน|กิน", "I eat."), ("ฉัน|ทอน", "I give change."))
    model = ScriptedModel(hard, _episode_draft(("ฉัน|กิน", "I eat."), ("อยาก|กิน", "Want.")))
    result = run(model, TextRequest("food", (MANGO,), story=_episode().story, floor=0.99))
    assert result.passed and result.attempts == 2
    assert "ทอน" in model.sent[1][-1]["content"]


def test_fewer_than_two_choices_is_no_choice_and_more_than_three_are_cut() -> None:
    one = run(ScriptedModel(_episode_draft(("ฉัน|กิน", "I eat."))), _episode())
    assert one.passed and one.choices == ()
    many = run(ScriptedModel(_episode_draft(*[("ฉัน|กิน", str(i)) for i in range(5)])), _episode())
    assert len(many.choices) == 3


def test_a_text_that_is_not_a_story_episode_has_no_choices() -> None:
    result = run(
        ScriptedModel(_episode_draft(("ฉัน|กิน", "I eat."), ("กิน", "Eat."))), TextRequest("food")
    )
    assert result.choices == ()


def _recap(text: str, english: str) -> dict[str, Any]:
    return dict(GOOD, recap="Noi eats.", recap_line={"text": text, "english": english})


def test_a_story_episode_asks_for_its_recap_in_the_story_language() -> None:
    from franki_reader.generator import StoryContext

    for episode in (1, 2):
        sent = request_message(TextRequest("a stall", story=StoryContext(episode, "", "Noi")))
        assert '"recap_line"' in sent
    assert '"recap_line"' not in request_message(TextRequest("food"))


def test_the_recap_line_must_carry_the_recaps_event_not_a_vague_stand_in() -> None:
    from franki_reader.generator import StoryContext

    sent = request_message(TextRequest("a stall", story=StoryContext(2, "", "Noi")))
    assert "main event" in sent and "who did what" in sent
    assert "simpler than" not in sent


def test_the_title_comes_with_its_english_and_a_draft_without_one_keeps_none() -> None:
    assert "title_english" in DRAFT_SCHEMA["required"]
    with_english = {**draft("ฉัน|กิน"), "title_english": "  At the stall "}
    assert run(ScriptedModel(with_english), TextRequest("food")).title_english == "At the stall"
    assert run(ScriptedModel(draft("ฉัน|กิน")), TextRequest("food")).title_english == ""


def test_a_story_episodes_recap_line_is_kept_beside_the_english_recap() -> None:
    result = run(ScriptedModel(_recap("ฉัน|กิน", "I eat.")), _episode())
    assert (result.recap, result.recap_line, result.recap_english) == (
        "Noi eats.",
        "ฉัน|กิน",
        "I eat.",
    )


def test_the_recap_line_is_counted_in_coverage_and_sent_back_when_a_word_is_unknown() -> None:
    model = ScriptedModel(_recap("ฉัน|ทอน", "I give change."), _recap("ฉัน|กิน", "I eat."))
    result = run(model, TextRequest("food", (MANGO,), story=_episode().story, floor=0.99))
    assert result.passed and result.attempts == 2 and result.recap_line == "ฉัน|กิน"
    assert "ทอน" in model.sent[1][-1]["content"]


def test_a_recap_line_missing_half_or_outside_a_story_is_dropped() -> None:
    no_english = run(ScriptedModel(_recap("ฉัน|กิน", " ")), _episode())
    assert no_english.passed and (no_english.recap_line, no_english.recap_english) == ("", "")
    not_story = run(ScriptedModel(_recap("ฉัน|กิน", "I eat.")), TextRequest("food"))
    assert (not_story.recap_line, not_story.recap_english) == ("", "")


def test_a_draft_with_a_line_that_does_not_fit_its_speaker_is_sent_back() -> None:
    wrong = draft("ผม|อยาก|กิน|ครับ", "*ข้าวเหนียวมะม่วง*|ครับ")
    wrong["genders"] = {"A": "male", "B": "female"}  # B says ครับ
    model = ScriptedModel(wrong, GOOD)
    result = run(model, TextRequest("food", (MANGO,)))
    assert result.passed and result.attempts == 2
    assert result.genders == {"A": "male", "B": "male"} and result.gender_ok
    assert "Speaker B is a woman" in model.sent[-1][-1]["content"]


def test_a_draft_that_never_fits_is_not_kept_however_good_its_coverage() -> None:
    wrong = dict(GOOD, genders={"A": "male", "B": "female"})
    result = run(ScriptedModel(wrong, wrong, wrong), TextRequest("food", (MANGO,)))
    assert not result.passed and not result.gender_ok
    assert result.coverage.ratio == 1.0


def test_a_dialogue_has_to_say_who_is_a_man_or_a_woman() -> None:
    unsaid = dict(GOOD, genders={"A": "none", "B": "none"})
    model = ScriptedModel(unsaid, GOOD)
    result = run(model, TextRequest("food", (MANGO,)))
    assert result.passed and result.attempts == 2
    assert 'Say in "genders"' in model.sent[-1][-1]["content"]


def test_a_story_has_no_genders() -> None:
    story = dict(GOOD, genders={"A": "female", "B": "female"})
    story["lines"] = [dict(line, speaker="N") for line in GOOD["lines"]]
    result = run(ScriptedModel(story), TextRequest("food", (MANGO,), form="story"))
    assert result.genders == {} and result.gender_ok


def test_each_speaker_is_given_a_character() -> None:
    result = run(ScriptedModel(GOOD), TextRequest("food", (MANGO,)))
    assert result.characters == {"A": "shopkeeper", "B": "friend"}


def test_a_character_that_is_not_in_the_set_is_dropped() -> None:
    odd = dict(GOOD, characters={"A": "wizard", "B": "doctor"})
    result = run(ScriptedModel(odd), TextRequest("food", (MANGO,)))
    assert result.characters == {"B": "doctor"}


def test_a_story_has_no_characters() -> None:
    story = dict(GOOD, characters={"A": "doctor", "B": "friend"})
    story["lines"] = [dict(line, speaker="N") for line in GOOD["lines"]]
    result = run(ScriptedModel(story), TextRequest("food", (MANGO,), form="story"))
    assert result.characters == {}


def test_a_marked_name_does_not_lower_coverage() -> None:
    named = draft("~สมชาย~|อยาก|กิน|*ข้าวเหนียวมะม่วง*|ครับ", "*ข้าวเหนียวมะม่วง*|ครับ")
    result = run(ScriptedModel(named), TextRequest("food", (MANGO,)))
    assert result.passed and result.coverage.names == ("สมชาย",)


def test_too_many_names_go_back_to_the_model() -> None:
    names = "|".join(f"~ชื่อ{i}~" for i in range(MAX_NAMES + 1))
    too_many = draft(f"{names}|กิน|*ข้าวเหนียวมะม่วง*|ครับ", "*ข้าวเหนียวมะม่วง*|ครับ")
    model = ScriptedModel(too_many, GOOD)
    result = run(model, TextRequest("food", (MANGO,)))
    assert result.attempts == 2
    assert f"Mark at most {MAX_NAMES} different names" in str(model.sent[1][-1])


def test_the_prompts_state_the_name_limit() -> None:
    for language in ("th", "es"):
        assert f"at most {MAX_NAMES} different names" in system_prompt(ENTRIES, language)


def test_the_prompts_match_a_name_to_where_the_person_is_from() -> None:
    for language in ("th", "es"):
        assert "A name fits where the person is from" in system_prompt(ENTRIES, language)


def test_a_draft_hiding_words_as_names_is_never_kept_as_the_closest() -> None:
    names = "|".join(f"~ชื่อ{i}~" for i in range(MAX_NAMES + 1))
    too_many = draft(f"{names}|กิน|*ข้าวเหนียวมะม่วง*|ครับ", "*ข้าวเหนียวมะม่วง*|ครับ")
    result = run(ScriptedModel(too_many, too_many, too_many), TextRequest("food", (MANGO,)))
    assert not result.passed and not result.names_ok


def test_a_closest_draft_counts_only_the_stretch_words_it_used() -> None:
    missing = draft("ผม|อยาก|กิน|ครับ")
    result = run(ScriptedModel(missing, missing, missing), TextRequest("food", (MANGO,)))
    assert result.passed and result.stretch == ()
    assert result.glosses["ข้าวเหนียวมะม่วง"] == MANGO.meaning  # still glossed, from the deck


def test_a_stretch_word_is_glossed_with_its_cards_meaning_not_the_models() -> None:
    own = dict(GOOD, glosses=[{"word": "ข้าวเหนียวมะม่วง", "english": "sweet sticky rice dessert"}])
    result = run(ScriptedModel(own), TextRequest("food", (MANGO,)))
    assert result.glosses["ข้าวเหนียวมะม่วง"] == "mango sticky rice"
    assert result.stretch == ("ข้าวเหนียวมะม่วง",)


def _quoted_episode(
    quotes: list[str], speakers: list[dict[str, str]] | None, text: str
) -> dict[str, Any]:
    """A story episode whose first line is one quotation."""
    d = dict(GOOD)
    d["lines"] = [
        {**GOOD["lines"][0], "speaker": "N", "text": text, "quotes": quotes},
        {**GOOD["lines"][1], "speaker": "N"},
    ]
    if speakers is not None:
        d["speakers"] = speakers
    return d


NOI = {"name": "Noi", "gender": "male", "age": "adult"}
SAY = "“ผม|อยาก|กิน|*ข้าวเหนียวมะม่วง*|ครับ”"


def test_a_story_episode_asks_who_speaks_and_lists_the_voices_the_story_has() -> None:
    from franki_reader.cast import Speaker
    from franki_reader.generator import StoryContext

    first = request_message(TextRequest("a stall", story=StoryContext(1, "a stall")))
    assert '"quotes"' in first and '"speakers"' in first
    assert "No character has a voice yet" in first
    later = request_message(
        TextRequest(
            "a stall",
            story=StoryContext(
                2,
                "",
                "Noi's stall",
                speakers=(Speaker("Noi", "male", "adult"), Speaker("Ploy", "female", "child")),
            ),
        )
    )
    assert "- Noi (male, adult)\n- Ploy (female, child)" in later
    assert "No character has a voice yet" not in later
    # Only a story episode is asked: the system prompt's cached text stays what it was.
    assert '"speakers"' not in request_message(TextRequest("food"))


def test_a_story_episode_is_told_how_its_characters_talk_and_asked_for_new_ones() -> None:
    from franki_reader.generator import StoryContext

    first = request_message(TextRequest("a stall", story=StoryContext(1, "a stall")))
    assert '"speech"' in first and "How the characters talk so far" not in first
    later = request_message(
        TextRequest(
            "a stall",
            story=StoryContext(
                5, "", "Noi's stall", speech=(("Noi", "says ผม and ครับ"), ("Ploy", "says ฉัน"))
            ),
        )
    )
    assert (
        "How the characters talk so far; keep to it:\n- Noi: says ผม and ครับ\n- Ploy: says ฉัน"
        in later
    )
    assert "changes only when the story changes how two people stand" in later
    assert '"speech"' not in request_message(TextRequest("food"))


def test_a_story_episode_keeps_how_its_characters_talk() -> None:
    told = dict(GOOD, speech=[{"name": "Noi", "speech": "says ผม and ครับ"}])
    assert run(ScriptedModel(told), _episode()).speech == (("Noi", "says ผม and ครับ"),)
    # Only a story episode's reply is read for it.
    assert run(ScriptedModel(told), TextRequest("food")).speech == ()


def test_thai_says_how_children_and_adults_address_each_other() -> None:
    prompt = system_prompt(ENTRIES, "th")
    assert "A child calls a young adult พี่ and an older one น้า, ลุง or ป้า" in prompt
    assert "A speaker keeps the word they call themselves" in prompt


def test_a_story_episode_keeps_who_says_each_quotation_and_the_speakers_it_adds() -> None:
    result = run(ScriptedModel(_quoted_episode(["Noi"], [NOI], SAY)), _episode())
    assert result.passed and result.gender_ok
    assert [ln.quotes for ln in result.lines] == [("Noi",), ()]
    assert [(s.name, s.gender, s.age) for s in result.speakers] == [("Noi", "male", "adult")]


def test_a_quotation_with_no_one_named_is_sent_back() -> None:
    model = ScriptedModel(_quoted_episode([], [NOI], SAY), _quoted_episode(["Noi"], [NOI], SAY))
    result = run(model, _episode())
    assert result.passed and result.attempts == 2
    assert "Line 1 has 1 quotation but" in model.sent[1][-1]["content"]


def test_a_speaker_nobody_listed_is_sent_back_and_a_known_one_needs_no_listing() -> None:
    from franki_reader.cast import Speaker
    from franki_reader.generator import StoryContext

    model = ScriptedModel(_quoted_episode(["Noi"], [], SAY), _quoted_episode(["Noi"], [NOI], SAY))
    assert run(model, _episode()).attempts == 2
    assert '"Noi" says a quotation but isn\'t in "speakers"' in model.sent[1][-1]["content"]

    knows = TextRequest(
        "a stall",
        story=StoryContext(2, "", "Noi's stall", speakers=(Speaker("Noi", "male", "adult"),)),
    )
    assert run(ScriptedModel(_quoted_episode(["Noi"], [], SAY)), knows).attempts == 1


def test_a_thai_quotation_with_the_other_genders_word_is_never_kept() -> None:
    woman = {"name": "Ploy", "gender": "female", "age": "adult"}
    d = _quoted_episode(["Ploy"], [woman], SAY)  # ผม and ครับ in a woman's mouth
    model = ScriptedModel(d, d, d)
    result = run(model, _episode())
    assert not result.passed and not result.gender_ok
    assert "Ploy is a woman, but says ผม" in model.sent[1][-1]["content"]


def test_who_speaks_is_not_asked_of_a_dialogue_and_is_ignored_there() -> None:
    d = _quoted_episode(["Noi"], [NOI], SAY)
    result = run(ScriptedModel(d), TextRequest("food"))
    assert result.speakers == () and [ln.quotes for ln in result.lines] == [(), ()]


def test_haiku_is_priced_for_the_cheap_calls() -> None:
    assert Usage(1_000_000, 1_000_000, model="claude-haiku-5-5").cost_usd() == pytest.approx(0.60)


def _client_replying(model: str) -> Any:
    reply = SimpleNamespace(
        stop_reason="end_turn",
        content=[SimpleNamespace(type="text", text="{}")],
        usage=SimpleNamespace(
            input_tokens=1,
            output_tokens=1,
            cache_read_input_tokens=0,
            cache_creation_input_tokens=0,
        ),
        model=model,
    )
    calls: list[dict[str, Any]] = []

    async def create(**kwargs: Any) -> Any:
        calls.append(kwargs)
        return reply

    return SimpleNamespace(beta=SimpleNamespace(messages=SimpleNamespace(create=create))), calls


def test_a_text_can_be_asked_of_haiku_without_the_refusal_fallback() -> None:
    client, calls = _client_replying("claude-haiku-5-5")
    ask = claude_ask(client, [], "th", "claude-haiku-5-5")
    asyncio.run(ask([{"role": "user", "content": "x"}]))
    assert calls[0]["model"] == "claude-haiku-5-5"
    assert "fallbacks" not in calls[0] and "betas" not in calls[0]


def test_a_text_asked_of_sonnet_keeps_the_refusal_fallback() -> None:
    client, calls = _client_replying("claude-sonnet-5-5")
    asyncio.run(claude_ask(client, [], "th")([{"role": "user", "content": "x"}]))
    assert calls[0]["model"] == "claude-sonnet-5-5" and calls[0]["fallbacks"] == "default"


def _client_replying_each(*replies: Any) -> tuple[Any, list[dict[str, Any]]]:
    calls: list[dict[str, Any]] = []
    queue = list(replies)

    async def create(**kwargs: Any) -> Any:
        calls.append(kwargs)
        return queue.pop(0)

    return SimpleNamespace(beta=SimpleNamespace(messages=SimpleNamespace(create=create))), calls


def test_a_response_cut_off_is_asked_again_with_less_thinking_and_more_room() -> None:
    import json

    cut = response("max_tokens", '{"title"')
    client, calls = _client_replying_each(cut, response("end_turn", json.dumps(GOOD)))
    draft, _, used = asyncio.run(claude_ask(client, ENTRIES)([]))
    assert draft == GOOD
    assert [c["max_tokens"] for c in calls] == [MAX_TOKENS, RETRY_MAX_TOKENS]
    assert [c["output_config"]["effort"] for c in calls] == [EFFORT, RETRY_EFFORT]
    assert used.output_tokens == 1800  # both calls were paid for
    assert all(c["timeout"] == REQUEST_TIMEOUT_SECONDS for c in calls)


def test_a_response_cut_off_twice_fails_and_counts_both_calls() -> None:
    cut = response("max_tokens", '{"title"')
    client, calls = _client_replying_each(cut, cut)
    with pytest.raises(GenerationFailed, match="cut off") as failed:
        asyncio.run(claude_ask(client, ENTRIES)([]))
    assert len(calls) == 2
    assert failed.value.usage.output_tokens == 1800


def test_a_story_episode_asks_with_its_own_effort() -> None:
    client, calls = _client_replying("claude-sonnet-5-5")
    asyncio.run(claude_ask(client, [], "th", MODEL, STORY_EFFORT)([]))
    assert calls[0]["output_config"]["effort"] == STORY_EFFORT


def test_story_request_quotes_the_last_episodes_ending() -> None:
    from franki_reader.generator import StoryContext

    msg = request_message(
        TextRequest(
            "a stall",
            story=StoryContext(2, "", "Noi's stall", ending=("The cake is not done yet.",)),
        )
    )
    assert "> The cake is not done yet." in msg
    none = request_message(TextRequest("a stall", story=StoryContext(2, "", "Noi's stall")))
    assert "How the last episode ended" not in none


def test_a_title_written_like_a_line_loses_its_markup() -> None:
    barred = {**draft("ฉัน|กิน"), "title": "ทาง|*ป่า*"}
    assert run(ScriptedModel(barred), TextRequest("food")).title == "ทางป่า"
    series = {**_episode_draft(), "series": "ร้าน|~มะลิ~"}
    assert run(ScriptedModel(series), _episode()).series == "ร้านมะลิ"


def test_a_thai_title_and_series_lose_the_spaces_between_words() -> None:
    spaced = {**_episode_draft(), "title": "แกง ที่ แม่ ชอบ", "series": "ร้าน ของ มะลิ"}
    result = run(ScriptedModel(spaced), _episode())
    assert (result.title, result.series) == ("แกงที่แม่ชอบ", "ร้านของมะลิ")


def test_a_gloss_marked_like_a_word_in_a_line_is_found_by_the_word() -> None:
    # The model copied the line's markup into the gloss (*klebt*, ~พลอย~), and no lookup found it.
    marked = draft("ผม|กิน|ข้าว|ทอน|ครับ", glosses={"*ทอน*": "to give change"})
    marked["glosses"][0]["translit"] = "thaawn"
    result = run(ScriptedModel(marked, marked, marked), TextRequest("food"))
    assert result.glosses["ทอน"] == "to give change"
    assert result.translits == {"ทอน": "thaawn"}


def test_an_episodes_lines_choices_and_recap_are_punctuated_as_the_language_writes() -> None:
    said = "~Noi~|ถาม|แม่ «กิน|ไหม»"
    line = {"speaker": "N", "text": said, "english": "Noi asks.", "quotes": ["Noi"]}
    episode = _episode_draft((said, "Noi asks."), ("ฉัน|กิน", "I eat.")) | {
        "lines": [line],
        "recap_line": {"text": said, "english": "Noi asks."},
    }
    result = run(ScriptedModel(episode, episode, episode), _episode())
    right = "~Noi~|ถาม|แม่|ว่า “กิน|ไหม”"
    assert (result.lines[0].text, result.choices[0].text, result.recap_line) == (right,) * 3


def test_every_prompt_says_a_known_word_never_stands_in_for_the_right_one() -> None:
    for language in ("th", "es", "ja"):
        prompt = system_prompt(ENTRIES, language)
        assert generator.RIGHT_WORD in prompt and "{right_word}" not in prompt
        assert "Sense comes before coverage" in prompt


def test_the_thai_prompt_says_how_speech_is_reported_and_a_title_written() -> None:
    prompt = system_prompt(ENTRIES)
    assert "ถาม|ว่า before a question" in prompt
    assert "no space between its words" in prompt


def test_an_episode_is_asked_for_its_own_languages_quotation_marks() -> None:
    from franki_reader.generator import StoryContext

    expected: dict[Code, str] = {"th": "“ ”", "ru": "« »", "pl": "„ ”", "ja": "「 」"}
    for language, marks in expected.items():
        sent = request_message(
            TextRequest("a stall", language=language, story=StoryContext(2, "", "Noi's stall"))
        )
        assert f"always {marks}." in sent


def test_a_choices_english_is_asked_to_say_only_what_its_line_says() -> None:
    from franki_reader.generator import StoryContext

    sent = request_message(TextRequest("a stall", story=StoryContext(2, "", "Noi's stall")))
    assert "an option's English says only what its line says" in sent


def test_name_spellings_count_the_episodes_using_each_most_used_first() -> None:
    from franki_reader.generator import name_spellings

    episodes = [
        ["~มะลิ~|กิน", "~ต้น~|กิน|กับ|~มะลิ~"],
        ["~มาลี~|กิน", "~ต้น~|ยิ้ม"],
        ["~มะลิ~|ไป"],
    ]
    assert name_spellings(episodes, spaced=False) == (("มะลิ", 2), ("ต้น", 2), ("มาลี", 1))
    assert name_spellings([["~Anna|Maria~|isst"]], spaced=True) == (("Anna Maria", 1),)


def test_a_later_episode_is_told_the_name_spellings_and_titles_before_it() -> None:
    from franki_reader.generator import StoryContext

    sent = request_message(
        TextRequest(
            "a stall",
            story=StoryContext(
                3, "", "Noi's stall", names=(("มะลิ", 2), ("มาลี", 1)), titles=("แหวน", "เรือ")
            ),
        )
    )
    assert "มะลิ (2), มาลี (1)" in sent and "never invent a new spelling" in sent
    assert "titles: แหวน, เรือ" in sent and "a title of its own" in sent
    plain = request_message(TextRequest("a stall", story=StoryContext(2, "", "Noi's stall")))
    assert "spelling" not in plain and "a title of its own" not in plain


def test_the_finale_resolves_in_a_scene_rather_than_a_report() -> None:
    from franki_reader.generator import SEASON_EPISODES, StoryContext

    finale = request_message(
        TextRequest("a stall", story=StoryContext(SEASON_EPISODES, "", "Noi's stall"))
    )
    assert "in a scene the reader sees" in finale and "rather than being reported" in finale
    # Not every story is a mystery: the finale asks for no secret or villain.
    assert "hidden" not in finale and "worked against" not in finale


def test_quotations_and_grammar_are_asked_not_to_be_forced() -> None:
    from franki_reader.generator import StoryContext

    sent = request_message(
        TextRequest("a stall", story=StoryContext(2, "", "Noi's stall"), practice=("th.ever",))
    )
    assert 'rather than opening line after line with "X said"' in sent
    assert "never add one to a line that is complete without it" in sent


def test_the_thai_prompt_fits_particles_to_who_is_talking_and_verbs_to_their_nouns() -> None:
    prompt = system_prompt([])
    assert "A parent talking to their own child" in prompt and "out of habit" in prompt
    assert "นั่ง|เรือ" in prompt and "ขี่ only for" in prompt


def test_every_language_asks_for_natural_english_translations() -> None:
    # A line's English came back in the source's tense and word order when the language has no
    # tenses (Thai "tomorrow ... is waiting"); every kind of prompt carries the same instruction.
    from franki_reader.generator import NATURAL_ENGLISH

    for language in ("th", "es"):
        prompt = system_prompt(ENTRIES, language)
        assert NATURAL_ENGLISH in prompt
        assert "{natural_english}" not in prompt


def test_a_language_prompt_shows_only_its_own_names_and_grammar_traps() -> None:
    # The examples were French and Polish for every language, and the model wrote them back.
    spaced = [c for c, info in LANGUAGES.items() if info.spaced and c != "th"]
    for code in spaced:
        info = LANGUAGES[code]
        prompt = generator._instructions(code)
        assert f'"{info.names[0]}" and "{info.names[1]}"' in prompt
        for other in spaced:
            if LANGUAGES[other].names[0] != info.names[0]:
                assert LANGUAGES[other].names[0] not in prompt
        if info.traps:
            assert info.traps in prompt
    assert "Kasia" not in generator._instructions("es")
    assert "z kotem" in generator._instructions("pl")
