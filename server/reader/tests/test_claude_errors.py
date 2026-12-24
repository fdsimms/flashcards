import logging
from types import SimpleNamespace
from typing import Any

import anthropic
import httpx2
import pytest

from franki_reader.claude_errors import (
    CUT_OFF,
    SPEND_LIMIT,
    CutOff,
    NoAnswer,
    Refused,
    answer_text,
    didnt_answer,
    is_cut_off,
    spend_limit_message,
)


def bad_request(message: str) -> anthropic.BadRequestError:
    request = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")
    response = httpx2.Response(400, request=request)
    return anthropic.BadRequestError(message, response=response, body=None)


def test_a_spent_limit_gets_its_own_message() -> None:
    e = bad_request("You have reached your specified API usage limits.")
    assert spend_limit_message(e) == SPEND_LIMIT
    assert didnt_answer(e, ". Try again in a moment.") == SPEND_LIMIT


def test_an_empty_balance_is_read_the_same_way() -> None:
    assert spend_limit_message(bad_request("Your credit balance is too low.")) == SPEND_LIMIT


def test_another_bad_request_keeps_the_error_name() -> None:
    e = bad_request("messages: text content blocks must be non-empty")
    assert spend_limit_message(e) is None
    assert didnt_answer(e, ". Try again in a moment.") == (
        "Claude didn't answer (BadRequestError). Try again in a moment."
    )


def test_other_errors_keep_the_error_name() -> None:
    e = anthropic.APIConnectionError(request=httpx2.Request("POST", "https://x"))
    assert didnt_answer(e) == "Claude didn't answer (APIConnectionError)"


def test_a_failed_call_logs_the_apis_own_message(caplog: pytest.LogCaptureFixture) -> None:
    e = bad_request("messages: text content blocks must be non-empty")
    with caplog.at_level(logging.WARNING, logger="franki_reader.claude_errors"):
        didnt_answer(e, doing="explain kot")
    assert "Claude couldn't explain kot: BadRequestError" in caplog.text
    assert "text content blocks must be non-empty" in caplog.text


def answered(stop_reason: str, text: str | None) -> Any:
    content = [] if text is None else [SimpleNamespace(type="text", text=text)]
    return SimpleNamespace(stop_reason=stop_reason, content=content)


def test_an_answer_is_its_text() -> None:
    assert answer_text(answered("end_turn", '{"ok": true}')) == '{"ok": true}'


def test_a_refusal_is_refused() -> None:
    with pytest.raises(Refused):
        answer_text(answered("refusal", "I can't"))


def test_an_answer_cut_off_is_told_apart_from_a_refusal() -> None:
    with pytest.raises(CutOff) as cut:
        answer_text(answered("max_tokens", '{"words"'))
    assert not isinstance(cut.value, Refused)
    assert "cut off" in CUT_OFF
    assert is_cut_off(answered("max_tokens", "")) and not is_cut_off(answered("end_turn", ""))


def test_a_cut_off_answer_can_be_kept_for_a_caller_that_shows_part_of_one() -> None:
    assert answer_text(answered("max_tokens", "Kot is"), keep_cut_off=True) == "Kot is"
    with pytest.raises(CutOff):
        answer_text(answered("max_tokens", None), keep_cut_off=True)


def test_an_answer_that_never_matched_its_schema_is_no_answer() -> None:
    with pytest.raises(NoAnswer):
        answer_text(answered("schema_enforcement_failed", '{"half": '))


def test_no_text_is_no_answer_with_its_reason() -> None:
    with pytest.raises(NoAnswer) as none:
        answer_text(answered("end_turn", None))
    assert type(none.value) is NoAnswer and none.value.reason == "end_turn"
