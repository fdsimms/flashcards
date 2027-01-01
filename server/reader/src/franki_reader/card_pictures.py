"""Claude draws a card's picture, for a new word that none of Franki's own drawings is exactly of and no card
has a picture for (note_queue.py). It draws by the shared instructions (franki_speech.drawing_guide), so the picture looks
like the rest, and the owner sees it beside the word before the note is saved, with a way to take it off.

A card is as good without a picture as it was before there were any, so nothing here fails a word: a
drawing that can't be read is asked for once more, and then the word goes without.
"""

import json
import logging
import re
from collections.abc import Awaitable
from dataclasses import dataclass
from typing import Any, Protocol, cast

import anthropic
from anthropic.types.beta import BetaMessageParam, BetaOutputConfigParam
from franki_speech.drawing_guide import how_to_draw
from franki_speech.icons import is_drawing, may_draw

from franki_reader.claude_errors import NoAnswer, answer_text, didnt_answer
from franki_reader.generator import Usage, usage_of
from franki_reader.languages import LANGUAGES, Code

log = logging.getLogger(__name__)

# One of the models that `may_draw`.
MODEL = "claude-sonnet-5-6"
BATCH = 5  # pictures in one call: each takes about 1,000 tokens with its thinking
MAX_TOKENS = 16000
TRIES = 2

_SYSTEM = "You draw small pictures for the flashcards of someone learning a language.\n\n{how}"

_REQUEST = """\
Draw a picture of each of these, by what it means in English. The word itself is there to say which \
sense or kind is meant. Give each picture under its number.
{words}"""

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "pictures": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"number": {"type": "integer"}, "picture": {"type": "string"}},
                "required": ["number", "picture"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["pictures"],
    "additionalProperties": False,
}


@dataclass(frozen=True)
class Word:
    """A word to draw: what it means in English, as it's written, and its part of speech."""

    meaning: str
    spelling: str
    part_of_speech: str


class DrawPictures(Protocol):
    """Draws a picture of each word, in order ("" for one it couldn't), and what that cost (None when
    nothing was asked, or Claude never answered)."""

    def __call__(
        self, language: Code, words: list[Word]
    ) -> Awaitable[tuple[list[str], Usage | None]]: ...


def request_message(language: Code, words: dict[int, Word]) -> str:
    name = LANGUAGES[language].name
    return _REQUEST.format(
        words="\n".join(
            f"{n}. {w.meaning} ({name}: {w.spelling}{f', {w.part_of_speech}' if w.part_of_speech else ''})"
            for n, w in words.items()
        )
    )


# A shape in a see-through color, which a drawing can't have. In each of two trial runs Claude put one that
# can't be seen in a picture that was right (`#00000000 M0,0Z`), so it's left out and the rest is kept.
_SEE_THROUGH = re.compile(r"#[0-9a-f]{8}[ ~]", re.IGNORECASE)


def _as_drawn(picture: str) -> str:
    shapes = (s.strip() for s in picture.split("|"))
    return "|".join(s for s in shapes if not _SEE_THROUGH.match(s))


def _read(text: str) -> dict[int, str]:
    """The pictures in an answer that the app can draw, by their number."""
    try:
        pictures = json.loads(text).get("pictures")
    except (json.JSONDecodeError, AttributeError):
        return {}
    out: dict[int, str] = {}
    for p in pictures if isinstance(pictures, list) else []:
        if isinstance(p, dict) and isinstance(p.get("number"), int):
            picture = p.get("picture")
            if isinstance(picture, str) and is_drawing(drawn := _as_drawn(picture)):
                out[p["number"]] = drawn
    return out


def claude_pictures(client: anthropic.AsyncAnthropic) -> DrawPictures:
    output_config: BetaOutputConfigParam = {
        "effort": "medium",
        "format": {"type": "json_schema", "schema": SCHEMA},
    }

    async def ask(language: Code, words: dict[int, Word]) -> tuple[dict[int, str], Usage | None]:
        messages = [{"role": "user", "content": request_message(language, words)}]
        try:
            response = await client.beta.messages.create(
                model=MODEL,
                max_tokens=MAX_TOKENS,
                system=_SYSTEM.format(how=how_to_draw()),
                messages=cast(list[BetaMessageParam], messages),
                output_config=output_config,
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
        except anthropic.APIError as e:
            didnt_answer(e, doing="draw pictures for new words")
            return {}, None
        used = usage_of(response)
        try:
            text = answer_text(response)
        except NoAnswer as e:
            log.warning("No pictures for new words (%s)", e.reason)
            return {}, used
        # A refusal is answered by an older model (`fallbacks`), which may not draw.
        return (_read(text) if may_draw(response.model) else {}), used

    async def draw(language: Code, words: list[Word]) -> tuple[list[str], Usage | None]:
        drawn: dict[int, str] = {}
        cost: Usage | None = None
        for start in range(0, len(words), BATCH):
            batch = dict(enumerate(words[start : start + BATCH], start + 1))
            for _ in range(TRIES):
                left = {n: w for n, w in batch.items() if n not in drawn}
                if not left:
                    break
                got, used = await ask(language, left)
                if used is None:  # Claude can't be reached: no use in asking again now
                    break
                drawn.update({n: p for n, p in got.items() if n in left})
                cost = used if cost is None else cost + used
        return [drawn.get(n, "") for n in range(1, len(words) + 1)], cost

    return draw
