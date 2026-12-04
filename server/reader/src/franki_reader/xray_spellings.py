"""How a story's lines spell its characters' names, for X-Ray (xray.py), worked out once for a
series that was running before the characters were asked for in the lines' own writing.

The story keeps each character under the Latin name its English cast and recaps use ("Mali"), but a
Thai episode writes it มะลิ, so a tap on the name found no one. The lines already mark every name
(`~มะลิ~`), so this asks Claude only which marked name is which character, and the answer is kept
only when it is one of those marked names: nothing here is trusted to invent a spelling.
"""

import json
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any, cast

import anthropic
from anthropic.types.beta import BetaMessageParam, BetaOutputConfigParam

from franki_reader.claude_errors import CUT_OFF, CutOff, NoAnswer, answer_text, didnt_answer
from franki_reader.generator import CHEAP_MODEL, Usage, usage_of
from franki_reader.languages import LANGUAGES, Code

MAX_TOKENS = 1200

_SYSTEM = """\
You match the characters of a {language} story to the way its lines write their names. You are \
given each character's name in Latin letters with what is known of them, and the names the lines \
mark, each with a line it appears in and that line's English. For each character, give the marked \
name that is them, exactly as marked. A character that no marked name is (a "Woman", someone only \
called by a title) gets an empty string. Never give a spelling that is not in the marked list. Plain \
text only. Do not use em dashes."""

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "matches": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"name": {"type": "string"}, "written": {"type": "string"}},
                "required": ["name", "written"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["matches"],
    "additionalProperties": False,
}


@dataclass(frozen=True)
class Mark:
    """A name the lines mark, with one line it is in and that line's English."""

    written: str
    line: str
    english: str


@dataclass(frozen=True)
class SpellingsRequest:
    language: Code
    characters: tuple[tuple[str, str], ...]  # name in Latin letters, what is known of them
    marks: tuple[Mark, ...]


class SpellingsFailed(Exception):
    def __init__(self, message: str, usage: Usage | None = None) -> None:
        super().__init__(message)
        self.usage = usage


WriteSpellings = Callable[[SpellingsRequest], Awaitable[tuple[dict[str, str], Usage]]]


def request_message(request: SpellingsRequest) -> str:
    people = "\n".join(f"- {name}: {facts}" for name, facts in request.characters)
    marked = "\n".join(f"- {m.written}: {m.line} ({m.english})" for m in request.marks)
    return f"Characters:\n{people}\n\nNames the lines mark:\n{marked}"


def clean(answer: dict[str, Any], request: SpellingsRequest) -> dict[str, str]:
    """The character name to its spelling, only where the spelling is one the lines mark and the
    name is one of the characters, and no marked name is given to two characters."""
    marked = {m.written for m in request.marks}
    names = {name.casefold(): name for name, _ in request.characters}
    out: dict[str, str] = {}
    for item in answer.get("matches") or []:
        if not isinstance(item, dict):
            continue
        name = names.get(str(item.get("name") or "").strip().casefold())
        written = str(item.get("written") or "").strip()
        if name and written in marked and written not in out.values():
            out.setdefault(name, written)
    return out


def claude_spellings(client: anthropic.AsyncAnthropic) -> WriteSpellings:
    output_config: BetaOutputConfigParam = {
        "effort": "low",
        "format": {"type": "json_schema", "schema": SCHEMA},
    }

    async def write(request: SpellingsRequest) -> tuple[dict[str, str], Usage]:
        messages = [{"role": "user", "content": request_message(request)}]
        try:
            response = await client.beta.messages.create(
                model=CHEAP_MODEL,
                max_tokens=MAX_TOKENS,
                system=_SYSTEM.format(language=LANGUAGES[request.language].name),
                messages=cast(list[BetaMessageParam], messages),
                output_config=output_config,
            )
        except anthropic.APIError as e:
            raise SpellingsFailed(didnt_answer(e, ".", doing="match character names")) from e
        used = usage_of(response)
        try:
            text = answer_text(response)
        except CutOff as e:
            raise SpellingsFailed(CUT_OFF, used) from e
        except NoAnswer as e:
            raise SpellingsFailed("Claude didn't match the names.", used) from e
        try:
            answer = json.loads(text)
        except json.JSONDecodeError as e:
            raise SpellingsFailed("Claude's answer couldn't be read.", used) from e
        if not isinstance(answer, dict):
            raise SpellingsFailed("Claude's answer couldn't be read.", used)
        return clean(answer, request), used

    return write
