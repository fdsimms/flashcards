"""Pictures the collection's cards already have, for the MCP: find_pictures, an Icon written as the one on
another note (`note:123`), and what to say when a card for the same thing has a different one.

A thing has one picture in every language (franki_speech.shared_pictures). Without this, Claude in a chat
could draw a word that has one already, and the two cards would look different."""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from typing import Any

from anki.collection import Collection  # first: the anki package's modules import each other
from anki.errors import NotFoundError
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations
from pydantic import Field

from franki_speech import icons
from franki_speech.shared_pictures import CardPicture, pictures_in, thing_of, things_of

from .collection import CollectionManager
from .strict import StrictModel

READ = ToolAnnotations(readOnlyHint=True, openWorldHint=False)
MAX_WORDS = 200
_NOTE = re.compile(r"note:\s*(\d+)(?::(\d+))?", re.IGNORECASE)
_BRACKET = re.compile(r"\([^)]*\)")


def stored(col: Collection, value: str) -> str:
    """An Icon as it's written: `note:123` is the picture on that note (`note:123:2` its second), a drawing's
    name the drawing itself (`icons.unnamed`), and anything else what it is. Several are each read so."""
    parts = icons.split_icon(value)
    if len(parts) == 1:
        return _one_stored(col, value)
    return icons.PICTURE_BREAK.join(_one_stored(col, part) for part in parts)


def _one_stored(col: Collection, value: str) -> str:
    there = _NOTE.fullmatch(value.strip())
    if not there:
        return icons.unnamed(value)
    try:
        icon = dict(col.get_note(int(there[1])).items()).get("Icon", "").strip()  # type: ignore[arg-type]
    except NotFoundError:
        raise ToolError(f"There's no note {there[1]} to take a picture from. find_pictures says which notes have one.") from None
    if not icons.is_icon(icon):
        raise ToolError(f"Note {there[1]} has no picture. find_pictures says which notes have one.")
    parts = icons.split_icon(icon)
    number = int(there[2]) if there[2] else 1 if len(parts) == 1 else 0
    if not 1 <= number <= len(parts):
        raise ToolError(f"Note {there[1]} has {len(parts)} pictures: say which, from note:{there[1]}:1.")
    return parts[number - 1]


def _as_written(picture: CardPicture) -> str:
    """What to write as an Icon for a picture on a note: its name when it's one of Franki's, else the note."""
    name = icons.named(picture.icon)
    if name != picture.icon:
        return name
    return f"note:{picture.note_id}:{picture.number}" if picture.number else f"note:{picture.note_id}"


class Pictures:
    """The pictures in the collection, read the first time one is asked about: most writes have no picture."""

    def __init__(self, col: Collection) -> None:
        self._col = col
        self._by_thing: dict[str, list[CardPicture]] | None = None

    def of(self, fields: Mapping[str, str], tags: Sequence[str] = ()) -> list[CardPicture]:
        return self._of(thing_of(fields, tags))

    def _of(self, thing: str) -> list[CardPicture]:
        if self._by_thing is None:
            self._by_thing = pictures_in(self._col)
        return self._by_thing.get(thing, [])

    def differs(self, fields: Mapping[str, str], tags: Sequence[str], note_id: int = 0) -> str | None:
        """What to tell Claude when a note is given a picture and another with the same meaning has a
        different one, or None. Only told, never refused or changed: one English word can be two things."""
        icon = fields.get("Icon", "").strip()
        if not icons.is_icon(icon):
            return None
        parts = icons.split_icon(icon)
        for thing, part in zip(things_of(fields, tags, len(parts)), parts, strict=False):
            others = [p for p in self._of(thing) if p.note_id != note_id]
            if others and not any(p.icon == part for p in others):
                first = others[0]
                return (
                    f"Icon: the note for {first.word} ({first.language}) has the same meaning and a different picture. A thing has one picture in "
                    f"every language, so if they're the same thing, tell the user and give both the same one: {_as_written(first)} is the one there."
                )
        return None


class PictureWanted(StrictModel):
    meaning: str = Field(description="What the word means, as its note's Meaning says it (hoodie; sweatshirt). For an English word, the word.")
    part_of_speech: str = Field(default="", description="Its PartOfSpeech: orange the color and orange the fruit have a picture each.")


def register(server: MCPServer, cm: CollectionManager) -> None:
    @server.tool(annotations=READ)
    async def find_pictures(words: list[PictureWanted]) -> dict[str, Any]:
        """The pictures there are for these words (up to 200): one call for every word you'd give one, before
        writing an Icon and before drawing anything. A thing has one picture in every language, so a word
        takes the one a card with the same meaning has. Each word gets:
        - `on_card`: that picture, with the `word` and `language` it's on. Write `icon` as the note's Icon just as
          it is: note:123 is the picture on that note, note:123:2 its second. The user has already said yes to it. Null when no card
          has one. Leave it only when the two words aren't the same thing.
        - `drawings`: with no card's, the names of Franki's own drawings that share a word with the meaning. One is
          right only when it's exactly what the word means.
        With neither, get_franki_skill("draw-a-picture") says when and how to draw one."""
        if not words:
            raise ToolError("Send at least one word.")
        if len(words) > MAX_WORDS:
            raise ToolError(f"Up to {MAX_WORDS} words a call; send the rest in another.")

        def run(col: Collection) -> dict[str, Any]:
            pictures = Pictures(col)
            out: list[dict[str, Any]] = []
            for w in words:
                found = pictures.of({"Meaning": w.meaning, "PartOfSpeech": w.part_of_speech})
                if found:
                    first = found[0]
                    out.append({"meaning": w.meaning, "on_card": {"icon": _as_written(first), "word": first.word, "language": first.language}})
                    continue
                first_meaning = _BRACKET.sub("", thing_of({"Meaning": w.meaning}))
                out.append({"meaning": w.meaning, "on_card": None,
                            "drawings": [f"{icons.DRAWING_PREFIX}{n}" for n in icons.similar_names(first_meaning)]})
            return {"words": out}

        return await cm.read(run)
