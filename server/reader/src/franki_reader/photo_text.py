"""Read a photo (docs/read-and-listen/architecture.md, "Read a photo"): the text in a photo of a
menu, a sign or a page, read by Claude for a language the phone's own text recognition can't read
(Apple's Vision reads Thai and Japanese, not Polish, Greek or Norwegian). The app asks first, each
time, with the price, and only once the owner has turned it on.

The image is sent to Claude and not kept: it isn't written to the database or to disk, and only its
cost is recorded. Reads are counted and capped per study day like a topic image's (topic_image.py).
"""

import json
import logging
from collections.abc import Awaitable, Callable
from typing import Any, cast

import anthropic
from anthropic.types.beta import BetaMessageParam, BetaOutputConfigParam

from franki_reader.claude_errors import CUT_OFF, CutOff, NoAnswer, answer_text, spend_limit_message
from franki_reader.generator import MODEL, Usage, usage_of
from franki_reader.languages import LANGUAGES, Code

log = logging.getLogger(__name__)

MAX_READS_PER_DAY = 30
MAX_TOKENS = 3000
# What's kept of an answer: a menu or a page, not a book.
MAX_LINES = 120
MAX_LINE_CHARS = 400

NO_TEXT = "Couldn't find any {language} text in this photo. Try a closer, sharper photo."
DIDNT_ANSWER = "Claude didn't answer. Try again in a moment."

_PROMPT = """\
This is a photo (a menu, a sign, a label, a page, a screenshot) taken by a learner of {language}.
Write out the {language} text in it exactly as it is written, one entry in `lines` for each line of
text as it appears, in reading order. Keep numbers, prices and punctuation as written. Don't
translate, correct, or add anything. Leave out text in other languages unless it sits on the same
line as {language}. If there's no {language} text you can read, set `found` to false and leave
`lines` empty."""

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "found": {"type": "boolean"},
        "lines": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["found", "lines"],
    "additionalProperties": False,
}


class ReadFailed(Exception):
    """Claude couldn't read the photo; the message is shown to the owner as it is."""

    def __init__(self, message: str, usage: Usage | None = None) -> None:
        super().__init__(message)
        self.usage = usage or Usage()


# Reads the text in a photo (base64 data, its media type) in a language: its lines, or None when
# there's none to read, and what the call cost.
ReadPhoto = Callable[[Code, str, str], Awaitable[tuple[list[str] | None, Usage]]]


def clean_lines(raw: object) -> list[str]:
    """The lines worth keeping: each on one line of its own, none empty, at most `MAX_LINES` of
    at most `MAX_LINE_CHARS` characters."""
    if not isinstance(raw, list):
        return []
    lines = [" ".join(x.split()) for x in raw if isinstance(x, str)]
    return [line[:MAX_LINE_CHARS] for line in lines if line][:MAX_LINES]


def claude_photo_reader(client: anthropic.AsyncAnthropic) -> ReadPhoto:
    output: BetaOutputConfigParam = {
        "effort": "low",
        "format": {"type": "json_schema", "schema": SCHEMA},
    }

    async def read(language: Code, data: str, media_type: str) -> tuple[list[str] | None, Usage]:
        messages = [
            {
                "role": "user",
                "content": [
                    {
                        "type": "image",
                        "source": {"type": "base64", "media_type": media_type, "data": data},
                    },
                    {"type": "text", "text": _PROMPT.format(language=LANGUAGES[language].name)},
                ],
            }
        ]
        try:
            response = await client.beta.messages.create(
                model=MODEL,
                max_tokens=MAX_TOKENS,
                messages=cast(list[BetaMessageParam], messages),
                output_config=output,
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
        except anthropic.APIError as e:
            raise ReadFailed(spend_limit_message(e) or DIDNT_ANSWER) from e
        used = usage_of(response)
        try:
            text = answer_text(response)
        except CutOff as e:
            raise ReadFailed(CUT_OFF, used) from e
        except NoAnswer as e:
            raise ReadFailed(DIDNT_ANSWER, used) from e
        try:
            answer = json.loads(text)
        except json.JSONDecodeError as e:
            raise ReadFailed(DIDNT_ANSWER, used) from e
        if not isinstance(answer, dict) or answer.get("found") is not True:
            return None, used
        lines = clean_lines(answer.get("lines"))
        return (lines or None), used

    return read
