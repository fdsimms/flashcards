"""
Filling the Omnilanguage note type's Pronunciation field, which Franki shows as a card's IPA.

The IPA is Read & Listen's (`/api/pronunciations`, ipa.py there): Wiktionary's tables (CC BY-SA 4.0),
a Thai compound put together from its words' entries where it agrees with the note's Transliteration,
Japanese written by rule from the note's KanaReading, and the IPA Claude wrote for texts where a
table has none. So a card shows what the reader's word popup shows for the same word. The server
does the lookup; this module finds the notes with an empty field and writes what comes back.

A word no table has is, unless `ask_claude` is off, written by Claude from the note's example sentence
(a few cents a batch, and asked once per word: Read & Listen keeps the answer). A field that already
holds anything is never overwritten: a correction made in Anki stays. A note whose IPA was written by
Claude gets the tag `ipa-unverified`, so it can be found and checked.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from typing import Any

import anyio

from anki.collection import Collection  # first: the anki package's modules import each other
from anki.errors import NotFoundError
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations

from .collection import CollectionManager
from . import omnilanguage
from .forms import _plain
from .reader import ReaderClient

NOTE_TYPE = "Omnilanguage"
FIELD = "Pronunciation"
UNVERIFIED_TAG = "ipa-unverified"
MAX_PER_CALL = 100
SHOWN_NOT_FOUND = 50
AUTO_FILL_KEY = "frankiPronunciationAutoFill"
FIRST_RUN_DELAY = 15 * 60
EVERY = 24 * 60 * 60

log = logging.getLogger(__name__)

# Read & Listen's language codes, by the names the Language field uses (`LANG_TAGS` in src/core/cards.ts).
# A language left out here is counted under `other_languages`. English is here since 17 December 2026:
# its cards play no sound (`isSilentLanguage`, src/core/cards.ts), so the IPA is how a rare word is learned.
LANGUAGE_CODES = {
    "english": "en",
    "thai": "th", "ภาษาไทย": "th",
    "spanish": "es", "español": "es", "espanol": "es",
    "german": "de", "deutsch": "de",
    "french": "fr", "français": "fr", "francais": "fr",
    "russian": "ru", "русский": "ru",
    "greek": "el", "ελληνικά": "el",
    "polish": "pl", "polski": "pl",
    "norwegian": "nb", "norsk": "nb",
    "japanese": "ja", "日本語": "ja",
}  # fmt: skip


class MissingField(Exception):
    MESSAGE = (
        "The Omnilanguage note type has no Pronunciation field yet. Add it with add_field (note_type "
        "Omnilanguage, field Pronunciation). That makes every device download the whole collection, so "
        "ask the user to sync Anki, AnkiMobile and Franki first."
    )


@dataclass
class Candidate:
    note_id: int
    word: str
    code: str
    reading: str = ""  # a Japanese word's KanaReading, a Thai word's Transliteration
    line: str = ""  # the note's first example sentence, which tells Claude which word it is


@dataclass
class Survey:
    candidates: list[Candidate]
    # Notes with an empty field in a language Read & Listen has no table for, by the name the note gives.
    unsupported: dict[str, int]


@dataclass
class Planned:
    note_id: int
    word: str
    ipa: str
    source: str


@dataclass
class FillPlan:
    # "not asked", "ok", "off" (no Claude key on the server) or "failed": how asking Claude for the words no table has went.
    claude: str
    filled: list[Planned]
    not_found: list[str]
    unsupported: dict[str, int]
    # Words that have IPA beyond the limit, for the next call.
    remaining: int


def first_example(context: str) -> str:
    """The note's first example sentence as plain text (a Context with numbered senses has one a line)."""
    return _plain(re.split(r"<br\s*/?>|\n", context, maxsplit=1)[0])


def code_of(language: str, deck: str) -> str:
    """Read & Listen's code for a note: its Language field, else a language named in its deck, as the app does."""
    name = _plain(language).lower()
    if name in LANGUAGE_CODES:
        return LANGUAGE_CODES[name]
    deck = deck.lower()
    return next((code for key, code in LANGUAGE_CODES.items() if key in deck), "")


def survey(col: Collection, query: str = "") -> Survey:
    """Omnilanguage notes with an empty Pronunciation field, matching `query` (Anki's search syntax)."""
    nt = col.models.by_name(NOTE_TYPE)
    if nt is None or FIELD not in col.models.field_names(nt):
        raise MissingField()
    search = f'"note:{NOTE_TYPE}" "{FIELD}:"'
    if query.strip():
        search += f" ({query})"
    candidates: list[Candidate] = []
    unsupported: dict[str, int] = {}
    for nid in col.find_notes(search):
        note = col.get_note(nid)
        word = _plain(note["Entry"]) if "Entry" in note else ""
        if not word:
            continue
        language = note["Language"] if "Language" in note else ""
        cards = note.cards()
        deck = col.decks.name(cards[0].did) if cards else ""
        code = code_of(language, deck)
        if not code:
            name = _plain(language).lower() or "(no language)"
            unsupported[name] = unsupported.get(name, 0) + 1
            continue
        reading_field = {"ja": "KanaReading", "th": "Transliteration"}.get(code, "")
        reading = _plain(note[reading_field]) if reading_field in note else ""
        if code == "ja" and reading:
            reading = omnilanguage.first_reading(note[reading_field])
        line = first_example(note["Context"]) if "Context" in note else ""
        candidates.append(Candidate(nid, word, code, reading, line))
    return Survey(candidates, unsupported)


async def lookup(
    reader: ReaderClient, candidates: list[Candidate], ask_claude: bool
) -> tuple[list[dict[str, str] | None], str]:
    """Read & Listen's IPA for each candidate, in order (None where it has none to show), and how asking
    Claude went ("not asked", "ok", or what went wrong: "off" with no key on the server, "failed")."""
    found: list[dict[str, str] | None] = []
    claude = "not asked"
    for start in range(0, len(candidates), MAX_PER_CALL):
        batch = candidates[start : start + MAX_PER_CALL]
        body = {
            "entries": [{"language": c.code, "entry": c.word, "reading": c.reading, "line": c.line} for c in batch],
            "ask_claude": ask_claude,
        }
        answer = await reader.post("/api/pronunciations", body)
        found += answer["pronunciations"]
        said = answer.get("claude", "not asked")
        if claude in ("not asked", "ok"):
            claude = said
    return found, claude


def plan(survey_: Survey, found: list[dict[str, str] | None], limit: int | None, claude: str = "not asked") -> FillPlan:
    """What filling would write. `limit` counts the notes that have IPA, so words the tables lack
    (which stay empty and would come first every time) never use up a batch."""
    filled: list[Planned] = []
    not_found: list[str] = []
    for c, answer in zip(survey_.candidates, found, strict=True):
        if answer and answer.get("ipa"):
            filled.append(Planned(c.note_id, c.word, answer["ipa"], answer.get("source", "")))
        else:
            not_found.append(c.word)
    chosen = filled if limit is None else filled[:limit]
    return FillPlan(claude, chosen, not_found, survey_.unsupported, len(filled) - len(chosen))


def apply(col: Collection, fill: FillPlan) -> int:
    """Writes the planned IPA into fields still empty, tagging what Claude wrote."""
    notes = []
    for p in fill.filled:
        try:
            note = col.get_note(p.note_id)
        except NotFoundError:
            continue  # deleted while its IPA was looked up: the rest are still written
        if FIELD not in note or _plain(note[FIELD]):
            continue  # filled meanwhile, here or on another device
        note[FIELD] = p.ipa
        if p.source == "ai":
            note.add_tag(UNVERIFIED_TAG)
        notes.append(note)
    if notes:
        col.update_notes(notes)
    return len(notes)


@dataclass
class FillResult:
    plan: FillPlan
    written: int


async def fill(
    cm: CollectionManager, reader: ReaderClient, query: str, limit: int | None, dry_run: bool, ask_claude: bool = True
) -> FillResult:
    """Finds the notes (a read), asks Read & Listen for their IPA, then writes it (unless `dry_run`)."""
    found_notes = await cm.read(lambda col: survey(col, query))
    found, claude = await lookup(reader, found_notes.candidates, ask_claude)
    planned = plan(found_notes, found, limit, claude)
    if dry_run or not planned.filled:
        return FillResult(planned, 0)
    return FillResult(planned, await cm.write(lambda col: apply(col, planned)))


async def auto_fill_loop(cm: CollectionManager, reader: ReaderClient, first_delay: float = FIRST_RUN_DELAY, every: float = EVERY) -> None:
    """Once a day, while it's turned on (`set_pronunciation_auto_fill`), fills every Omnilanguage note's empty Pronunciation field."""
    await anyio.sleep(first_delay)
    while True:
        try:
            if await cm.read(lambda col: bool(col.get_config(AUTO_FILL_KEY, False))):
                result = await fill(cm, reader, "", None, dry_run=False)
                log.info("pronunciation filled on %d notes; %d not found", result.written, len(result.plan.not_found))
        except MissingField:
            log.info("pronunciation auto-fill is on, but the Omnilanguage note type has no Pronunciation field yet")
        except ToolError as e:
            log.info("pronunciation auto-fill skipped: %s", e)  # Read & Listen out of reach: the next run tries again
        except Exception:  # noqa: BLE001 - a failed run waits for the next one
            log.exception("pronunciation auto-fill failed")
        await anyio.sleep(every)


def register(server: MCPServer, cm: CollectionManager, reader: ReaderClient) -> None:
    """The pronunciation tool: fill_pronunciation (a batch, previewed first)."""

    @server.tool(annotations=ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False))
    async def fill_pronunciation(
        query: str = "", limit: int = 20, dry_run: bool = True, ask_claude: bool = True
    ) -> dict[str, Any]:
        """Fills the Pronunciation field (IPA) of Omnilanguage notes that have it empty, for Franki to
        show on a card, from Read & Listen's server: Wiktionary's pronunciations (Thai, Spanish,
        German, French, Russian, Greek, Polish, Norwegian, English), a Thai compound or phrase put together
        from its words' entries when it agrees with the note's Transliteration syllable for syllable
        and tone for tone (source "parts"), Japanese written by rule from the note's KanaReading
        (approximate: no pitch accent), and IPA Claude wrote for a text where Wiktionary has none,
        which is tagged ipa-unverified. With ask_claude (the default), a single word no table has is
        written by Claude from the note's example sentence, a few cents a batch, and asked once per
        word; claude_ipa says "off" when the server has no Claude key and "failed" when the call failed
        (those words stay in not_found). Phrases are left empty and listed in not_found. Needs Read & Listen running. `query` narrows the notes (Anki's search
        syntax, e.g. "deck:Polski"); `limit` is how many notes, up to 100, counting only notes that
        have IPA to write. With dry_run (the default) nothing is written: show the user the first
        lines and the not_found count, and write only once they agree. A field that has anything in
        it is never changed. Languages with no table come back in other_languages."""
        if not 1 <= limit <= MAX_PER_CALL:
            raise ToolError(f"limit must be between 1 and {MAX_PER_CALL}.")
        try:
            result = await fill(cm, reader, query, limit, dry_run, ask_claude)
        except MissingField as e:
            raise ToolError(MissingField.MESSAGE) from e
        except ToolError:
            raise  # already says what to change (a sync problem, Read & Listen out of reach)
        except Exception as e:  # noqa: BLE001 - Anki's search errors
            raise ToolError(f"Anki couldn't read the search: {e}") from e
        planned, written = result.plan, result.written
        auto = await cm.read(lambda col: bool(col.get_config(AUTO_FILL_KEY, False)))
        return {
            "would_fill" if dry_run else "filled": [
                {"note_id": p.note_id, "word": p.word, "ipa": p.ipa, "source": p.source} for p in planned.filled
            ],
            "written": written,
            "not_found_count": len(planned.not_found),
            "not_found": planned.not_found[:SHOWN_NOT_FOUND],
            "other_languages": planned.unsupported,
            "remaining": planned.remaining,
            "auto_fill": auto,
            "claude_ipa": planned.claude,
            "source": "Wiktionary (CC BY-SA 4.0) via Read & Listen, a Thai compound from its parts' entries; "
            "Japanese by rule from the kana reading; "
            f"IPA written by Claude is tagged {UNVERIFIED_TAG}",
        }

    @server.tool(annotations=ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False))
    async def set_pronunciation_auto_fill(on: bool) -> dict[str, Any]:
        """Turns the daily fill on or off: once a day, every Omnilanguage note with an empty Pronunciation
        field is filled as fill_pronunciation would (what Read & Listen has IPA for; the rest stay empty).
        Turn it on only after the user has checked a batch."""
        await cm.write(lambda col: col.set_config(AUTO_FILL_KEY, on))
        return {"auto_fill": on}
