"""One picture for a thing in every language: the picture a card already has for what a word means, so it's
used again and not drawn twice (the owner's choice, 31 December 2026: "a way to map a single picture to
multiple words across languages").

The note queue asks before it has Claude draw a word (note_queue.py), and the MCP's find_pictures tells
Claude in a chat. src/reader/sharedPictures.ts decides the same on the phone when a queued word turns
ready. What makes two words the same thing has to be the same in both, so each is checked against the
cases in tests/same_thing.json.
"""

import html
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from franki_speech.icons import is_icon, split_icon

_BREAK = re.compile(r"<\s*br\s*/?>|</(?:div|p|li|tr)>", re.IGNORECASE)
_TAG = re.compile(r"<[^>]+>")
# What divides one meaning from the next, outside a bracket.
_BETWEEN = re.compile(r"[;,\n](?![^(]*\))")
_NUMBER = re.compile(r"^\d+[.)]\s+")
_ARTICLE = re.compile(r"^(?:an?|the)\s+")


@dataclass(frozen=True)
class CardPicture:
    """A picture on a note, with the word it's on and that word's language, as the note has them."""

    note_id: int
    word: str
    language: str
    icon: str
    # Which of the note's pictures it is, from 1, when it has one for each meaning.
    number: int = 0


def _plain(value: str) -> str:
    return html.unescape(_TAG.sub("", _BREAK.sub("\n", value))).strip()


def thing_of(fields: Mapping[str, str], tags: Sequence[str] = ()) -> str:
    """What a note stands for, to find another for the same thing: the first meaning it lists, with its
    bracket, so "glass (material)" isn't the glass on a table. An English word is the name itself. An
    adjective is kept apart, or orange the color would get the fruit's picture. Empty when it has none."""
    said = {k: _plain(fields.get(k, "")) for k in ("Entry", "Meaning", "Language", "PartOfSpeech")}
    english = said["Language"].lower() == "english"
    meanings = (
        _NUMBER.sub("", " ".join(m.split())).strip()
        for m in _BETWEEN.split(said["Entry" if english else "Meaning"].lower())
    )
    thing = _ARTICLE.sub("", next((m for m in meanings if m), ""))
    kind = said["PartOfSpeech"].lower()
    adjective = kind == "adjective" or (not kind and any(t.lower() == "adjective" for t in tags))
    return f"adjective: {thing}" if thing and adjective else thing


def things_of(fields: Mapping[str, str], tags: Sequence[str] = (), count: int = 1) -> list[str]:
    """What each of a note's `count` pictures is of, in order. One for each numbered meaning is its own
    meaning's; otherwise only the first is known, and it's what the note stands for (`thing_of`)."""
    lines = [line.strip() for line in _plain(fields.get("Meaning", "")).split("\n") if line.strip()]
    english = _plain(fields.get("Language", "")).lower() == "english"
    if (
        count > 1
        and not english
        and len(lines) == count
        and all(_NUMBER.match(line) for line in lines)
    ):
        return [thing_of({**fields, "Meaning": line}, tags) for line in lines]
    return [thing_of(fields, tags)]


def pictures_in(col: Any) -> dict[str, list[CardPicture]]:
    """Every picture on a note in an open Anki collection, by the thing it's of (`thing_of`), the first
    added first: that one is the thing's picture, so it doesn't change as more cards share it. Reads
    only. (`col` is the anki package's Collection, which this package doesn't depend on.)"""
    found: dict[str, list[CardPicture]] = {}
    for nid in sorted(col.find_notes("Icon:_*")):
        note = col.get_note(nid)
        fields = dict(note.items())
        icon = fields["Icon"].strip()
        if not is_icon(icon):
            continue
        parts = split_icon(icon)
        word, language = (_plain(fields.get(k, "")) for k in ("Entry", "Language"))
        things = things_of(fields, note.tags, len(parts))
        for number, (thing, part) in enumerate(zip(things, parts, strict=False), 1):
            if thing:
                several = number if len(parts) > 1 else 0
                found.setdefault(thing, []).append(CardPicture(nid, word, language, part, several))
    return found
