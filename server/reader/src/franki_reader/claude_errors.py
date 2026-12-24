"""What to tell the owner when a call to Claude fails.

The API reports a spent monthly limit or an empty credit balance as a 400 (BadRequestError), which
reads as a bug in the app. It's a setting on the Claude Console, so it gets its own message.

Every failed call goes through `didnt_answer`, which also logs the API's own message: the person
sees only the error's class name, and what a 400 objected to is what says why.

A call that did answer is read through `answer_text` (and `is_cut_off`), the only code that
compares a response's stop reason (`tests/test_no_bare_stop_reason.py`): a refusal and an answer
cut off at `max_tokens` are different failures, and a cut-off told as "Claude didn't answer"
sends the learner to retry something that is likely to be cut off again.
"""

import logging

import anthropic
from anthropic.types.beta import BetaMessage

log = logging.getLogger(__name__)

SPEND_LIMIT = (
    "Claude's monthly spend limit is reached, so nothing can be written until it resets. "
    "Raise the limit in the Claude Console, under Settings, Limits."
)

# Phrases the API uses for a limit or balance rather than for a malformed request.
_LIMIT_PHRASES = ("usage limit", "spend limit", "credit balance")


def spend_limit_message(e: anthropic.APIError) -> str | None:
    """SPEND_LIMIT when `e` is the API refusing because of the organization's limit or balance."""
    if isinstance(e, anthropic.BadRequestError):
        text = str(e).lower()
        if any(phrase in text for phrase in _LIMIT_PHRASES):
            return SPEND_LIMIT
    return None


def didnt_answer(e: anthropic.APIError, ending: str = "", *, doing: str = "answer") -> str:
    """The message for a failed call: the limit's own message, else "Claude didn't answer
    (ErrorName)" followed by `ending`, which brings its own punctuation.

    Logs the API's own message first, as "Claude couldn't <doing>", so the server log says why
    whichever call failed. `doing` names the call ("explain kot") where that helps.
    """
    log.warning("Claude couldn't %s: %s: %s", doing, type(e).__name__, e, stacklevel=2)
    return spend_limit_message(e) or f"Claude didn't answer ({type(e).__name__}){ending}"


# What to tell the learner when an answer stopped at `max_tokens`. Retrying can help, since an
# answer's length varies; a caller whose request the learner sizes says how to ask for less instead
# (lesson_writer's "Try again with fewer words").
CUT_OFF = "Claude's answer ran too long and was cut off. Try again."


class NoAnswer(Exception):
    """Claude's response holds no text to use. `reason` is its stop reason, for a log line.

    Raised as is when the response simply has no text block; `Refused` and `CutOff` say why when
    the response does. Catch `NoAnswer` to treat all three alike, `CutOff` before it to tell the
    learner the answer ran too long."""

    def __init__(self, reason: str | None) -> None:
        super().__init__(f"No answer ({reason})")
        self.reason = reason


class Refused(NoAnswer):
    """Claude declined to answer (stop reason "refusal")."""


class CutOff(NoAnswer):
    """The answer stopped at `max_tokens`, so it is unfinished (`CUT_OFF` says so)."""


def is_cut_off(response: BetaMessage) -> bool:
    """Whether the answer stopped at `max_tokens`, for a caller that asks again with more room."""
    return response.stop_reason == "max_tokens"


def answer_text(response: BetaMessage, *, keep_cut_off: bool = False) -> str:
    """The text of Claude's answer. Raises `Refused` for a refusal, `CutOff` for an answer that
    stopped at `max_tokens`, and `NoAnswer` for a response with no text, or with text that never
    matched the schema it was asked for (which the 5.6 models can stop on, and the API says to discard).

    `keep_cut_off` returns a cut-off answer's text as it is, for a caller that can show part of
    one (a free-text reply to a question); with no text at all it still raises `CutOff`."""
    reason = response.stop_reason
    text = next((b.text for b in response.content if b.type == "text"), None)
    if reason == "refusal":
        raise Refused(reason)
    if is_cut_off(response) and (text is None or not keep_cut_off):
        raise CutOff(reason)
    if text is None or str(reason) == "schema_enforcement_failed":
        raise NoAnswer(reason)
    return text
