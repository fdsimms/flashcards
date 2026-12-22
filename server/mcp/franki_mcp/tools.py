"""
The MCP's tools: the user's Anki collection, read and changed through Anki's own engine.

Every tool goes through the CollectionManager, which syncs with the user's Anki sync server
before reading and after writing. Notes, cards and decks are named by Anki's ids; searches use
Anki's search syntax. Results are plain dicts. A problem the caller can fix comes back as an
error naming what to change, never as a silent skip.
"""

from __future__ import annotations

import base64
import html
import os
import re
import statistics
import time
import urllib.parse
from datetime import date, datetime, timedelta
from typing import TYPE_CHECKING, Any, Literal

from anki.collection import Collection  # first: the anki package's modules import each other
from anki.cards import Card
from anki.consts import QUEUE_TYPE_DAY_LEARN_RELEARN, QUEUE_TYPE_LRN, QUEUE_TYPE_NEW, QUEUE_TYPE_REV
from anki import deck_config_pb2
from anki.decks_pb2 import Deck as DeckProto
from anki.errors import InvalidInput
from anki.notes import Note
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError  # its message reaches the model; any other error doesn't
from mcp.types import ToolAnnotations
from pydantic import BaseModel, Field

from . import native as native_module
from . import fsrs, omnilanguage
from .articles import article_for, marker_for, with_article
from .collection import CollectionManager
from .decks import deck_id
from .downloads import AudioFetcher, DownloadError, linked_filename, published_credit
from .native import CREDIT_FIELD, NativeRecorder
from .pronunciation import LANGUAGE_CODES
from .presets import GATHER_ORDERS, MIXES, REVIEW_ORDERS, SORT_ORDERS, TIER_PRESET_KEY, tier_presets_for
from .reader import ReaderClient

if TYPE_CHECKING:
    from .audits import AuditStore
from .speech import (
    TARGET_LUFS,
    TOLERANCE_LU,
    LoudnessError,
    LoudnessUnavailable,
    SpeechClient,
    SpeechError,
    audio_filename,
    leveled_filename,
    locale_of,
    measure_loudness,
    normalize_loudness,
    text_locale,
)

MAX_NOTES_PER_CALL = 100
MAX_AUDIO_NOTES_PER_CALL = 10
# Azure recordings kept in memory until they're saved in a note (`add_tts_audio`), the oldest dropped first.
MAX_UNSAVED_RECORDINGS = 50
MAX_LINKED_AUDIO_PER_CALL = 50
MAX_LEVEL_NOTES_PER_CALL = 20
FILTER_ORDERS = {name.lower(): value for name, value in DeckProto.Filtered.SearchTerm.Order.items()}
SOUND = re.compile(r"\[sound:[^\]]*\]")
MATURE_DAYS = 21
# Franki's progress gates (`DeckSettings.gateCap`, src/anki/progressGates.ts): a collection config
# value mapping a deck's id to its cap, which Anki keeps and syncs though it doesn't know it.
PROGRESS_GATES_KEY = "frankiProgressGates"
MAINTAINING_KEY = "frankiMaintaining"  # MAINTAINING_KEY in src/anki/maintaining.ts
MAX_GATE_CAP = 5000  # MAX_GATE_CAP in src/core/progress.ts
# Franki's daily goals (`DeckSettings.dailyGoal`, src/anki/dailyGoals.ts): deck id to cards a day, or, in
# `frankiDailyGoalMinutes`, to minutes a day (its own value so an older reader never takes minutes for cards).
# Each study day Franki sets a goal deck's own new cards per day to keep to it. A deck has a goal or a gate, never both.
DAILY_GOALS_KEY = "frankiDailyGoals"
DAILY_GOAL_MINUTES_KEY = "frankiDailyGoalMinutes"
# The goal decks that keep the average of the next 30 days at the goal instead of every day (deck id to 1).
DAILY_GOAL_AVERAGE_KEY = "frankiDailyGoalAverage"
MAX_DAILY_GOAL = 9999  # MAX_DAILY_GOAL in src/core/dailyGoal.ts
MAX_DAILY_MINUTES = 1440  # MAX_DAILY_MINUTES in src/core/dailyGoal.ts
# Franki's daily time budget (src/anki/timeBudget.ts): `{"minutes": 45, "decks": {deck id: weight}}`, one total across
# the decks in it. A deck in it has its new cards per day set by Franki each study day, as a goal deck does.
TIME_BUDGET_KEY = "frankiTimeBudget"
MAX_BUDGET_MINUTES = 1440  # MAX_BUDGET_MINUTES in src/core/timeBudget.ts
MAX_BUDGET_WEIGHT = 16  # MAX_BUDGET_WEIGHT in src/core/timeBudget.ts
# What the app prices a day at where a deck has too little timing (`goalSeconds`, src/core/dailyGoal.ts): the
# deck's own average needs this many timed answers of the kind, else the collection's, else the default.
MIN_TIMED_REVIEWS = 50
MIN_TIMED_NEW_CARDS = 10
# The same for skill cards, timed apart from words (`deckSeconds`).
MIN_TIMED_SKILL_REVIEWS = 10
MIN_TIMED_SKILL_NEW_CARDS = 5
DEFAULT_REVIEW_SECONDS = 8
DEFAULT_NEW_SECONDS = 25
BUDGET_LEVELS = {1: "less", 2: "normal", 4: "more"}
# The Azure voice each language's new notes are recorded with: a collection config value mapping a
# language code ("th") to {voice, rate, locale}. The app writes it when an Azure voice is chosen in
# Settings > Voices (`AUDIO_VOICES_KEY` in src/anki/audioVoices.ts), and `set_audio_voice` writes it too,
# so a new note is recorded the same wherever it's added. Kept in the collection because the phone's own
# Voices choice is stored on the phone, where the MCP can't read it.
AUDIO_VOICES_KEY = "frankiAudioVoices"
# Languages with no voice of their own, by the Language field's name, to the code their voice is saved under:
# a nearby language's Azure voice, Finnish for Toki Pona (#932). The app has no Settings > Voices row for one,
# so it records them from this saved voice too (`STAND_IN_LANGUAGES` in src/core/recording.ts, the same names).
STAND_IN_CODES = {"toki pona": "tok"}
# Every language a voice can be saved for, by name.
VOICE_CODES = {**LANGUAGE_CODES, **STAND_IN_CODES}
# Franki's "Flag for an agent" (src/core/agentFlag.ts): the purple flag on a card, a flag::<reason> tag on its
# note and, when the user typed one, a flagnote::<hex> tag with their note (its UTF-8 bytes in lowercase hex,
# since a tag can't hold a space and Anki merges tags that differ only by case).
AGENT_FLAG = 7
FLAG_TAG_PREFIX = "flag::"
FLAG_NOTE_PREFIX = "flagnote::"
# The reasons Franki's flag sheet offers, by their tag's last part (AGENT_FLAG_REASONS there; test_audits.py
# checks the two match). An audit's checks flag what they find with one of these, so Franki names it.
FLAG_REASONS = ("typo", "audio", "translation", "other")


def _flag_note(tags: list[str]) -> str | None:
    """What the user typed when flagging, from the note's flagnote:: tag, or None."""
    for t in tags:
        if t.lower().startswith(FLAG_NOTE_PREFIX):
            try:
                return bytes.fromhex(t[len(FLAG_NOTE_PREFIX):]).decode("utf-8") or None
            except ValueError:
                return None
    return None


def _is_flag_tag(tag: str) -> bool:
    return tag.lower().startswith((FLAG_TAG_PREFIX, FLAG_NOTE_PREFIX))


READ = ToolAnnotations(readOnlyHint=True, openWorldHint=False)
WRITE = ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False)
DESTRUCTIVE = ToolAnnotations(readOnlyHint=False, destructiveHint=True, openWorldHint=False)


# ---- reading rows ----


def _text(col: Collection, html: str) -> str:
    """A field or card side as one line of text, as Anki's browser shows it (media kept as file names)."""
    return col._backend.html_to_text_line(text=html, preserve_media_filenames=True).strip()


# A note type's stylesheet and scripts, which Anki puts in every rendered card: often many KB, and
# nothing a reader of the card needs.
STYLE_SCRIPT = re.compile(r"<(style|script)\b[^>]*>.*?</\1\s*>", re.S | re.I)


def _bare_html(html: str) -> str:
    """A rendered card side without its styles and scripts."""
    return STYLE_SCRIPT.sub("", html).strip()


def _deck_name(col: Collection, did: int) -> str:
    d = col.decks.get(did, default=False)
    return d["name"] if d else f"(missing deck {did})"


def _stage(card: Card) -> str:
    if card.queue == -1:
        return "suspended"
    if card.queue in (-2, -3):
        return "buried"
    return {0: "new", 1: "learning", 2: "review", 3: "relearning"}.get(card.type, "unknown")


def _totals_by_deck(col: Collection) -> dict[str, dict[str, dict[str, int]]]:
    """Every deck's notes and cards by state, subdecks rolled up into their parents. A card counts in its
    home deck (a filtered deck's cards in the deck they came from), as `get_stats`' search does. The states
    are `get_stats`' (new means new and not suspended or buried), except that a skill card (its note is
    tagged `skill`) is counted only under `skills`, in any state. A state with nothing in it is left out.
    A note counts once per state, however many of its cards are in it."""
    names: dict[int, str] = {}
    cards: dict[str, dict[str, int]] = {}
    notes: dict[str, dict[str, set[int]]] = {}
    for nid, did, odid, queue, ctype, ivl, tags in col.db.all(
            "select c.nid, c.did, c.odid, c.queue, c.type, c.ivl, n.tags from cards c join notes n on n.id = c.nid"):
        home = odid or did
        if home not in names:
            names[home] = _deck_name(col, home)
        if "skill" in tags.split():
            state = "skills"
        elif queue == -1:
            state = "suspended"
        elif queue in (-2, -3):
            state = "buried"
        elif ctype == 0:
            state = "new"
        elif ctype == 2:
            state = "mature" if ivl >= MATURE_DAYS else "young"
        else:
            state = "learning"
        parts = names[home].split("::")
        for i in range(1, len(parts) + 1):
            deck = "::".join(parts[:i])
            by_card = cards.setdefault(deck, {})
            by_card[state] = by_card.get(state, 0) + 1
            notes.setdefault(deck, {}).setdefault(state, set()).add(nid)
    return {deck: {state: {"notes": len(notes[deck][state]), "cards": n} for state, n in by_card.items()} for deck, by_card in cards.items()}


def _due(col: Collection, card: Card) -> str | int | None:
    """When a card is next due: a date (or date and time, for a learning step), or its position if new."""
    if card.queue == QUEUE_TYPE_NEW:
        return card.due  # position in the new-card order
    if card.queue == QUEUE_TYPE_LRN:
        return datetime.fromtimestamp(card.due).isoformat(timespec="minutes")
    if card.queue in (QUEUE_TYPE_REV, QUEUE_TYPE_DAY_LEARN_RELEARN) or card.odid:
        days = (card.odue if card.odid else card.due) - col.sched.today
        # Anki's day numbers count study days, which roll over at its "next day starts at" hour: between
        # midnight and then it is still the day before, so date.today() would name tomorrow.
        study_day = datetime.fromtimestamp(col.sched.day_cutoff - 86400).date()
        return (study_day + timedelta(days=days)).isoformat()
    return None


# Anki's flags by number, and the name each takes unless the user renamed it (Anki's and Franki's Rename flag).
FLAG_COLORS = ["", "red", "orange", "green", "blue", "pink", "turquoise", "purple"]


def _flag_name(col: Collection, flag: int) -> str | None:
    """What the user calls flag `flag`: their own name from the collection's `flagLabels`, else its color."""
    if not 1 <= flag <= 7:
        return None
    labels = col.get_config("flagLabels", {}) or {}
    own = labels.get(str(flag)) if isinstance(labels, dict) else None
    return own.strip() if isinstance(own, str) and own.strip() else FLAG_COLORS[flag]


def _card_dict(col: Collection, card: Card) -> dict[str, Any]:
    home = card.odid or card.did
    return {
        "card_id": card.id,
        "card_type": card.template()["name"],
        "deck": _deck_name(col, home),
        "filtered_deck": _deck_name(col, card.did) if card.odid else None,
        "stage": _stage(card),
        "due": _due(col, card),
        "interval_days": card.ivl if card.type == 2 else 0,
        "reviews": card.reps,
        "lapses": card.lapses,
        "flag": card.user_flag(),
        # The flag as the user names it (their own name for it, else its color), so a renamed flag's meaning is plain.
        "flag_name": _flag_name(col, card.user_flag()),
    }


def _note_dict(col: Collection, note: Note, full: bool = True, fields: list[str] | None = None) -> dict[str, Any]:
    nt = note.note_type()
    cards = note.cards()
    out: dict[str, Any] = {
        "note_id": note.id,
        "note_type": nt["name"] if nt else None,
        "deck": _deck_name(col, cards[0].odid or cards[0].did) if cards else None,
        "tags": note.tags,
    }
    if full and fields is not None:
        have = dict(note.items())
        unknown = [f for f in fields if f not in have]
        if unknown:
            raise ToolError(f"This note has no field {', '.join(unknown)}. Its fields are: {', '.join(have)}.")
        out["fields"] = {f: have[f] for f in fields}
    elif full:
        out["fields"] = dict(note.items())
        out["cards"] = [_card_dict(col, c) for c in cards]
    else:
        out["preview"] = _text(col, note.fields[nt["sortf"]] if nt else note.fields[0])
    return out


def _time_stats(db: Any, ids: str, since_ms: int) -> dict[str, Any] | None:
    """What studying the cards `ids` (a comma-separated id list) cost since `since_ms`, from the review log's
    `time` (ms, capped at the preset's "Maximum answer seconds" when answered). A new card is every card with a
    learning answer (type 0), so its time is all its learning steps in the window; a review is a review or a
    cram answer (types 1 and 3), a relearning answer is type 2. Manual rows (ease 0) aren't answers. None when
    nothing was answered."""
    rows = db.all(f"select cid, type, time, id from revlog where id >= ? and cid in ({ids}) and ease > 0", since_ms)
    if not rows:
        return None
    new_ms: dict[int, int] = {}
    new_answers = 0
    review_secs: list[float] = []
    relearn_secs: list[float] = []
    days = set()
    total_ms = 0
    for cid, kind, ms, rid in rows:
        total_ms += ms
        days.add((rid - since_ms) // 86_400_000)
        if kind == 0:
            new_ms[cid] = new_ms.get(cid, 0) + ms
            new_answers += 1
        elif kind == 2:
            relearn_secs.append(ms / 1000)
        else:
            review_secs.append(ms / 1000)

    def per_answer(secs: list[float]) -> dict[str, Any]:
        return {"answers": len(secs), "seconds_per_answer": round(sum(secs) / len(secs), 1) if secs else None,
                "median_seconds": round(statistics.median(secs), 1) if secs else None}

    return {
        "days_studied": len(days), "minutes_per_day_studied": round(total_ms / 60000 / len(days), 1),
        "new_cards": {"cards": len(new_ms), "seconds_per_card": round(sum(new_ms.values()) / 1000 / len(new_ms), 1) if new_ms else None,
                      "answers_per_card": round(new_answers / len(new_ms), 1) if new_ms else None},
        "reviews": per_answer(review_secs), "relearning": per_answer(relearn_secs),
    }


def _answer_times(db: Any, ids: str, since_ms: int, day_cutoff: int) -> dict[str, Any]:
    """How long answering the cards `ids` took since `since_ms`, as the app's `answerTimes` reads it: the mean
    seconds of a review (one card on one study day, with its relearning and cram answers added in) and of a new
    card (all its learning answers added up). An answer with no time isn't counted, so it can't pull a mean toward
    nothing. `day_cutoff` is when today's study day ends."""
    rows = db.all(f"select cid, type, time, id from revlog where id >= ? and cid in ({ids}) and ease > 0 and time > 0", since_ms)
    new_ms: dict[int, int] = {}
    reviewed: set[tuple[int, int]] = set()
    review_ms = 0
    for cid, kind, ms, rid in rows:
        if kind == 0:
            new_ms[cid] = new_ms.get(cid, 0) + ms
        elif kind in (1, 2, 3):
            review_ms += ms
            reviewed.add((cid, (day_cutoff * 1000 - rid) // 86_400_000))
    reviews = len(reviewed)
    return {
        "reviews": reviews, "review_secs": review_ms / reviews / 1000 if reviews else None,
        "new_cards": len(new_ms), "new_secs": sum(new_ms.values()) / len(new_ms) / 1000 if new_ms else None,
    }


def _budget_seconds(own: dict[str, Any], everything: dict[str, Any]) -> dict[str, Any]:
    """The seconds the app prices a deck's words at (`goalSeconds`): its own average once it has enough timed
    answers of each kind, else the whole collection's, else the default."""
    def pick(mine: float | None, enough: bool, others: float | None, default: float) -> tuple[float, bool]:
        return (mine, True) if mine is not None and enough else (others if others is not None else default, False)
    review, own_review = pick(own["review_secs"], own["reviews"] >= MIN_TIMED_REVIEWS, everything["review_secs"], DEFAULT_REVIEW_SECONDS)
    new, own_new = pick(own["new_secs"], own["new_cards"] >= MIN_TIMED_NEW_CARDS, everything["new_secs"], DEFAULT_NEW_SECONDS)
    return {"seconds_per_review": round(review, 1), "seconds_per_new_card": round(new, 1), "borrowed": not (own_review and own_new)}


def _skill_seconds(own: dict[str, Any], everything: dict[str, Any], words: dict[str, Any]) -> dict[str, Any]:
    """The seconds a deck's skill cards are priced at (`deckSeconds`): its own, else every deck's skill cards',
    else what its words take."""
    def pick(mine: float | None, enough: bool, others: float | None, fallback: float) -> float:
        return round(mine if mine is not None and enough else others if others is not None else fallback, 1)
    return {
        "seconds_per_skill_review": pick(own["review_secs"], own["reviews"] >= MIN_TIMED_SKILL_REVIEWS, everything["review_secs"], words["seconds_per_review"]),
        "seconds_per_new_skill_card": pick(own["new_secs"], own["new_cards"] >= MIN_TIMED_SKILL_NEW_CARDS, everything["new_secs"], words["seconds_per_new_card"]),
    }


_DAY_KEY = re.compile(r"\d{4}-\d{2}-\d{2}")


def maintained_languages(col: Collection) -> dict[str, str]:
    """The languages set to Maintaining rather than Learning in Franki (src/core/maintaining.ts), each with the study day
    it was set. Franki stops their new cards itself; here it stops the hourly skill cards (`_work` in skills.py)."""
    raw = col.get_config(MAINTAINING_KEY, {}) or {}
    return {k: v for k, v in raw.items() if isinstance(v, str) and _DAY_KEY.fullmatch(v)} if isinstance(raw, dict) else {}


def search_text(text: str) -> str:
    """`text` as a literal inside a quoted Anki search term: \\ " * _ are escaped, so a deck called
    "A_B" or one with a quote in it matches itself and doesn't raise a search error."""
    return re.sub(r'([\\"*_])', r"\\\1", text)


def _deck_id(col: Collection, name: str) -> int:
    """The deck `name` finds, its emoji and parents optional (`decks.deck_id`)."""
    return deck_id(col, name, missing="Create it with create_deck first if it's new.")


def _repeats_in_language(col: Collection, nt: dict[str, Any], note: Note) -> bool:
    """Whether Anki's duplicate flag on `note` is a real one. One Omnilanguage note type holds every
    language, so there a word repeats only a word of its own language (German "in" and Norwegian
    "in" are two notes, as lint_notes and the app's own check count them); a note with no Language
    on either side is compared with all, as Anki does. Any other note type: Anki's flag stands."""
    if nt["name"] != omnilanguage.NOTE_TYPE:
        return True
    names = [f["name"] for f in nt["flds"]]
    if "Language" not in names:
        return True
    mine = omnilanguage.plain(note["Language"]).lower()
    first = omnilanguage.plain(note[names[0]]).lower()
    rows = col.db.all("select flds from notes where mid = ? and lower(sfld) = ?", nt["id"], first)
    if not rows:
        return True  # Anki saw a match this lookup can't, so its flag stands
    for (flds,) in rows:
        theirs = omnilanguage.plain(flds.split("\x1f")[names.index("Language")]).lower()
        if not mine or not theirs or mine == theirs:
            return True
    return False



def _note_type(col: Collection, name: str) -> dict[str, Any]:
    nt = col.models.by_name(name)
    if not nt:
        names = sorted(n.name for n in col.models.all_names_and_ids())
        raise ToolError(f'There\'s no note type called "{name}". Note types: {", ".join(names)}.')
    return nt


def _check_fields(nt: dict[str, Any], fields: dict[str, str]) -> None:
    known = [f["name"] for f in nt["flds"]]
    unknown = [k for k in fields if k not in known]
    if unknown:
        raise ToolError(f'"{nt["name"]}" has no field {", ".join(repr(u) for u in unknown)}. Its fields: {", ".join(known)}.')


def _check_field_name(name: str) -> None:
    """Anki's own rule for a field name: a template couldn't name one that broke it."""
    if not name or name[0] in "#/^" or any(ch in name for ch in ':"{}'):
        raise ToolError('A field name can\'t be empty, start with #, / or ^, or hold :, ", { or }.')


def _house_style(refused: list[str]) -> str:
    """Why an Omnilanguage note wasn't written, and the way out."""
    return ("Not written: it departs from the house style (note_guide has it). " + " ".join(refused)
            + " Fix these and send it again, or pass allow_nonstandard for an exception the user asked for.")


def _get_note(col: Collection, nid: int) -> Note:
    try:
        return col.get_note(nid)
    except Exception as e:  # noqa: BLE001 - NotFoundError
        raise ToolError(f"There's no note {nid}. find_notes gives note ids.") from e


def _get_card(col: Collection, cid: int) -> Card:
    try:
        return col.get_card(cid)
    except Exception as e:  # noqa: BLE001
        raise ToolError(f"There's no card {cid}. get_notes lists a note's cards.") from e


# ---- inputs ----


class NewNote(BaseModel):
    deck: str = Field(description='Deck name, with "::" between levels, e.g. "Polski::Odmiana". Must exist.')
    note_type: str = Field(description='Note type name, e.g. "Basic" or "Omnilanguage". list_note_types names them and their fields.')
    fields: dict[str, str] = Field(description="Field name to content (HTML). Fields left out stay empty.")
    tags: list[str] = Field(default_factory=list)


class CardTemplate(BaseModel):
    front: str | None = Field(default=None, description="The question side's template.")
    back: str | None = Field(default=None, description="The answer side's template, usually starting {{FrontSide}}<hr id=answer>.")


class NewCardType(BaseModel):
    name: str = Field(description='The card type\'s name, e.g. "Card 1" or "Reply".')
    front: str = Field(description="The question side's template, naming fields as {{Field}}.")
    back: str = Field(description="The answer side's template, usually starting {{FrontSide}}<hr id=answer>.")


FilteredOrder = Literal[
    "oldest_reviewed_first", "random", "intervals_ascending", "intervals_descending", "lapses", "added", "due",
    "reverse_added", "retrievability_ascending", "retrievability_descending", "relative_overdueness",
]


class Replacement(BaseModel):
    find: str
    replace: str = ""


class LinkedAudio(BaseModel):
    note_id: int
    url: str = Field(description="An https link to the recording, e.g. a dictionary's file for the word.")
    credit: str | None = Field(
        default=None,
        description="The credit its license asks for (speaker, license and link, the file's page), kept in the note's "
                    "AudioCredit when the target is Audio. Left out, a link from Lipu Linku is credited on its own.")


class NoteUpdate(BaseModel):
    note_id: int
    fields: dict[str, str] | None = Field(default=None, description="Only the fields given change; others keep their content.")
    tags: list[str] | None = Field(default=None, description="Replaces all the note's tags.")
    add_tags: list[str] | None = None
    remove_tags: list[str] | None = None


INSTRUCTIONS = """\
Franki's MCP: the user's Anki collection (the same one Franki, AnkiMobile and Anki on their
computer use), reached through their own Anki sync server. Every change syncs right away, so it
reaches their devices at their next sync. Kept short on purpose: a client may cut long
instructions off, so each tool's own description holds its details.

- Only change or delete notes the user asked about. delete_notes can't be undone here.
- Studying: call study_next for a deck, show the user the question, and wait for their answer. Then
  show the answer (present_card with show_answer=true), suggest a rating (1 Again, 2 Hard, 3 Good,
  4 Easy) and wait for them to confirm or change it. Only then call rate_card. Never rate a card
  the user hasn't seen the answer to, or with a rating they didn't agree to.
- Flagged cards: the user flags a card in Franki for you to check (a typo, audio that sounds wrong).
  flagged_cards lists them with their note's fields, the reason and `note_from_user`, what they typed
  about it (that is the request, do it). Show the user what you'd change (the old and new text, or
  the voice and text for a re-record) before calling update_notes or add_tts_audio. Only after they
  approve, and once the fix is made, call resolve_flag. Leave a flag in place when the user declines
  or you're unsure.
- Content audits check what needs judgment (does Meaning gloss the right sense? is a Read & Listen
  text natural?) a batch at a time: list_audits says what each has covered and when it last ran,
  next_audit_batch gives the items due, and record_audit saves what you checked. A note's findings
  are flagged for flagged_cards; a page's or text's wait in audit_findings.
- Find notes with find_notes, using Anki's search syntax: words, "deck:Polski", "tag:travel",
  "note:Basic", "Front:kot", "is:due", "is:new", "added:7", "rated:1", combined with spaces (and),
  "or", "-" (not) and parentheses. Read them in full with get_notes.
- Omnilanguage notes (the language decks) follow one house style. Read note_guide for the language
  before writing one: add_notes and update_notes tidy what needs no judgment and refuse the rest,
  saying what to change. lint_notes checks the notes already there.
- Words the user met somewhere (a game, a show, a screenshot): check_words says in one call which
  the collection already has and how well each is known, before you suggest cards. A note for one
  gets the title's source:: tag (note_guide).
- For any other note type, check its field names with list_note_types first. add_notes refuses a
  duplicate first field unless allow_duplicates is true; tell the user about any it refused.
- A tool that changes many notes or cards at once previews first (fill_forms, fill_pronunciation, fill_stress,
  order_new_by_frequency, the tier tools, normalize_audio, lint_notes, empty_cards): show the user
  the preview and write only once they agree. Turn a daily fill on only after they've checked a batch.
- FSRS settings and limits belong to a deck's options preset, which several decks can share:
  say which decks a change affects before making it.
- add_field makes every device download the whole collection: ask the user to sync every device
  first, and only then pass every_device_synced=true.
- Audio: add_tts_audio records a field's text with an Azure voice (list_voices names them). Record
  a noun from `Entry`: its article is read with it, from Gender. add_audio_from_url puts a real
  speaker's recording from a link instead.
- Crams: Franki's Practice, Cram is the plan for a day coming up (a lesson, a trip). Its words
  are the notes with its tag, `cram::` then its name in lowercase words joined by hyphens, then its
  date (`cram::thai-lesson-2026-11-20`). To add words to a cram, add its tag to their notes, only
  for notes in the cram's language and never for skill cards (tag `skill`); find_notes "tag:cram::*" lists the words of every cram.
  list_crams and get_cram read the rest; add_talking_point, add_cram_questions and add_cram_phrases add to it, once the user
  has agreed what to add. During or after the lesson, take_lesson_notes keeps what they tell you (words, lines said, notes). Practice stays Franki's.
- Sentence frames: patterns with a slot ("I want to go to the ___") drilled with the user's own words, which
  a note joins with a cat:: tag (note_guide). list_frames, suggest_frames, add_frames and remove_frames
  read and change them; suggest_frames says how to write one, and the user approves each before it is saved.
- Step-by-step guides (study-session, flagged-cards, words-from-media) are skill://franki/ resources
  and get_franki_skill's answer: read the one that fits before starting that routine.
"""


def register(server: MCPServer, cm: CollectionManager, speech: SpeechClient | None = None,
             reader: ReaderClient | None = None, downloads: AudioFetcher | None = None,
             native: NativeRecorder | None = None, audits: AuditStore | None = None) -> None:
    """Adds every tool to the server. Without `speech`, the audio tools say how to turn them on.
    `reader` (Read & Listen) says which Japanese words to record from their reading. `downloads`
    fetches add_audio_from_url's links (tests pass one with a faked network). `audits` holds what
    the content audits found, which flagged_cards shows and resolve_flag closes."""
    fetcher = downloads or AudioFetcher()

    # ---- what's in the collection ----

    @server.tool(annotations=READ)
    async def list_decks() -> dict[str, Any]:
        """Every deck, with how many new, learning and review cards are due in it today (subdecks
        included, within the deck's daily limits, as Anki's deck list shows them), and its `totals`: the
        notes and cards in each state (new = new and not suspended, learning, young, mature, suspended,
        buried; skill cards apart under skills), subdecks included and not limited by the day. A state with none is left out. A note
        counts in every state one of its cards is in."""

        def run(col: Collection) -> dict[str, Any]:
            decks = []
            totals = _totals_by_deck(col)

            def walk(node, parent: str = "") -> None:
                for child in node.children:
                    name = f"{parent}::{child.name}" if parent else child.name
                    decks.append({"deck": name, "deck_id": child.deck_id, "new": child.new_count,
                                  "learning": child.learn_count, "review": child.review_count,
                                  "totals": totals.get(name, {})})
                    walk(child, name)

            walk(col.sched.deck_due_tree())
            return {"decks": decks}

        return await cm.read(run)

    @server.tool(annotations=WRITE)
    async def create_deck(name: str) -> dict[str, Any]:
        """Creates a deck ("Polski::Odmiana" makes it under Polski). Does nothing if it exists."""

        parts = [p.strip() for p in name.split("::")]
        if not name.strip() or not all(parts):
            raise ToolError('A deck name can\'t be empty or have an empty level ("A::" or "::B"). Use e.g. "Polski::Odmiana".')

        def run(col: Collection) -> dict[str, Any]:
            existing = col.decks.id_for_name(name)
            if existing:
                return {"deck_id": existing, "created": False}
            return {"deck_id": col.decks.id(name), "created": True}

        return await cm.write(run)

    @server.tool(annotations=READ)
    async def list_note_types() -> dict[str, Any]:
        """Every note type with its fields and card types, in Anki's order."""

        def run(col: Collection) -> dict[str, Any]:
            out = []
            for entry in col.models.all_names_and_ids():
                nt = col.models.get(entry.id)
                out.append({
                    "note_type": nt["name"], "is_cloze": nt["type"] == 1,
                    "fields": [f["name"] for f in nt["flds"]],
                    "card_types": [t["name"] for t in nt["tmpls"]],
                    "notes": col.models.use_count(nt),
                })
            return {"note_types": out}

        return await cm.read(run)

    # ---- notes ----

    @server.tool(annotations=READ)
    async def find_notes(query: str, limit: int = 50, offset: int = 0) -> dict[str, Any]:
        """Notes matching an Anki search (see the server instructions for the syntax), sorted as
        Anki's browser sorts them, `limit` at a time from `offset`. Each has its id, note type,
        deck, tags and a preview of its sort field; get_notes gives everything."""

        def run(col: Collection) -> dict[str, Any]:
            try:
                ids = list(col.find_notes(query))
            except Exception as e:  # noqa: BLE001 - Anki's search error says what's wrong
                raise ToolError(f"Anki couldn't read the search: {e}") from e
            page = ids[offset : offset + max(1, min(limit, 500))]
            return {"total": len(ids), "offset": offset,
                    "notes": [_note_dict(col, col.get_note(i), full=False) for i in page]}

        return await cm.read(run)

    @server.tool(annotations=READ)
    async def get_notes(note_ids: list[int], fields: list[str] | None = None) -> dict[str, Any]:
        """Notes in full: every field (as HTML), tags, and each card with its deck, stage
        (new, learning, review, relearning, suspended, buried), due date, interval and flag.
        `fields` names the only fields to return, and leaves the cards out: much shorter, for
        reading one or two fields across many notes."""
        if len(note_ids) > MAX_NOTES_PER_CALL:
            raise ToolError(f"Up to {MAX_NOTES_PER_CALL} notes a call; send the rest in another.")

        def run(col: Collection) -> dict[str, Any]:
            return {"notes": [_note_dict(col, _get_note(col, i), fields=fields) for i in note_ids]}

        return await cm.read(run)

    @server.tool(annotations=WRITE)
    async def add_notes(notes: list[NewNote], allow_duplicates: bool = False, allow_nonstandard: bool = False,
                        record_audio: bool = True) -> dict[str, Any]:
        """Adds notes (up to 100 a call) with their cards, as Anki's Add window would. A note whose
        first field matches another note of its type is refused unless allow_duplicates is true;
        one that would make no cards is refused too. Each result has the new note id or the reason
        it wasn't added.

        An Omnilanguage note is written in the house style: read note_guide for its language
        first. What needs no judgment is tidied for you (`tidied` says what), grammar a finished
        note carries and this one lacks is listed in `still_to_fill`, and a note that breaks a rule
        is refused with what to change. A Sense that only repeats the Meaning is saved, with the reason
        in `to_review`. allow_nonstandard skips that check, for a deliberate
        exception the user asked for.

        An Omnilanguage note with an empty Audio is recorded as it's added, as Franki does for a note
        saved on the phone, when a voice is saved for its Language (set_audio_voice). Each result
        then has `audio` (the file) or `audio_error`; the note is added either way. Pass
        record_audio=false to add notes with no recording."""
        if len(notes) > MAX_NOTES_PER_CALL:
            raise ToolError(f"Up to {MAX_NOTES_PER_CALL} notes a call; send the rest in another.")

        def run(col: Collection) -> dict[str, Any]:
            from anki.notes import NoteFieldsCheckResult

            results = []
            for i, n in enumerate(notes):
                try:
                    nt = _note_type(col, n.note_type)
                    _check_fields(nt, n.fields)
                    did = _deck_id(col, n.deck)
                    fields, tags, said = dict(n.fields), list(n.tags), {}
                    if nt["name"] == omnilanguage.NOTE_TYPE and not allow_nonstandard:
                        ready = omnilanguage.prepare(fields, tags, field_names=[f["name"] for f in nt["flds"]])
                        if ready.refused:
                            raise ToolError(_house_style(ready.refused))
                        fields, tags = ready.fields, ready.tags
                        said = {k: v for k, v in (("tidied", ready.tidied), ("still_to_fill", ready.gaps), ("to_review", ready.review)) if v}
                    note = col.new_note(nt)
                    for k, v in fields.items():
                        note[k] = v
                    note.tags = tags
                    state = note.fields_check()
                    if state == NoteFieldsCheckResult.EMPTY:
                        raise ToolError(f'The first field ("{nt["flds"][0]["name"]}") is empty.')
                    if (state == NoteFieldsCheckResult.DUPLICATE and not allow_duplicates
                            and _repeats_in_language(col, nt, note)):
                        raise ToolError("Another note of this type has the same first field. A word spelled alike is another numbered sense of that note: "
                                    "add it to its Meaning with update_notes. Pass allow_duplicates to add it anyway.")
                    col.add_note(note, did)
                    results.append({"index": i, "note_id": note.id, "cards": len(note.cards()), **said})
                except ToolError as e:
                    results.append({"index": i, "error": str(e)})
                except Exception as e:  # noqa: BLE001 - e.g. a note that makes no cards
                    results.append({"index": i, "error": f"Anki refused it: {e}"})
            return {"added": sum(1 for r in results if "note_id" in r), "results": results}

        added = await cm.write(run)
        if record_audio:
            await record_new_audio(added["results"])
        return added

    async def record_new_audio(results: list[dict[str, Any]]) -> None:
        """Records the Entry of each note just added that has no Audio, with the voice saved for its
        Language, by the same path as add_tts_audio. A failure is set on the note's result as
        `audio_error`: the note is already added, and a missing recording is fixed by recording it."""
        rows = [r for r in results if "note_id" in r]
        if not rows:
            return
        # A native speaker's recording first, where Settings, Voices has them on for the language
        # (native.py); the rest are recorded with Azure as before.
        if native is not None and native.commons is not None:
            try:
                kept = await native.keep([r["note_id"] for r in rows][: native_module.MAX_NOTES], only_silent=True)
            except Exception as e:  # noqa: BLE001 - Commons out of reach: Azure records them instead
                kept = [{"note_id": r["note_id"], "error": str(e)} for r in rows]
            by_id = {k["note_id"]: k for k in kept}
            for r in rows:
                k = by_id.get(r["note_id"], {})
                if "audio" in k:
                    r["audio"] = k["audio"]
                    r["audio_credit"] = k["recording"]["credit"]
                elif "error" in k:
                    r["native_error"] = k["error"]
            rows = [r for r in rows if "audio" not in r]
            if not rows:
                return

        def survey(col: Collection) -> tuple[dict[str, Any], dict[int, str]]:
            voices = col.get_config(AUDIO_VOICES_KEY, {}) or {}
            languages: dict[int, str] = {}
            for r in rows:
                note = _get_note(col, r["note_id"])
                if note.note_type()["name"] != omnilanguage.NOTE_TYPE or "Audio" not in note or "Language" not in note:
                    continue
                if SOUND.search(note["Audio"]):
                    continue
                languages[r["note_id"]] = VOICE_CODES.get(_text(col, note["Language"]).strip().lower(), "")
            return voices, languages

        try:
            voices, languages = await cm.read(survey)
        except Exception as e:  # noqa: BLE001 - the sync out of reach: the notes stay added
            for r in rows:
                r["audio_error"] = f"Couldn't look up which voice to record it with: {e}"
            return
        groups: dict[tuple[str, float, str | None], list[dict[str, Any]]] = {}
        for r in rows:
            setting = voices.get(languages.get(r["note_id"], ""))
            if not isinstance(setting, dict) or not setting.get("voice"):
                continue
            key = (str(setting["voice"]), float(setting.get("rate", 1.0)), setting.get("locale"))
            groups.setdefault(key, []).append(r)
        for (voice, rate, locale), group in groups.items():
            for i in range(0, len(group), MAX_AUDIO_NOTES_PER_CALL):
                chunk = group[i : i + MAX_AUDIO_NOTES_PER_CALL]
                try:
                    done = await add_tts_audio(
                        note_ids=[r["note_id"] for r in chunk], source_fields=["Entry"], target_field="Audio",
                        voice=voice, rate=rate, language=locale,
                    )
                except Exception as e:  # noqa: BLE001 - Azure or the sync out of reach: the notes stay added
                    for r in chunk:
                        r["audio_error"] = str(e) or "Recording failed."
                    continue
                by_id = {x["note_id"]: x for x in done["results"]}
                for r in chunk:
                    x = by_id.get(r["note_id"], {})
                    if "audio" in x:
                        r["audio"] = x["audio"]
                    elif "error" in x:
                        r["audio_error"] = x["error"]
                    if "warning" in x:
                        r["audio_warning"] = x["warning"]

    @server.tool(annotations=WRITE)
    async def update_notes(updates: list[NoteUpdate], allow_nonstandard: bool = False) -> dict[str, Any]:
        """Changes notes' fields and tags (up to 100 a call). Only the fields given change. A note
        that now makes a card it didn't gets that card, as in Anki.

        The fields written to an Omnilanguage note are held to the house style (note_guide), as in
        add_notes: tidied where that needs no judgment (`tidied`), refused with what to change
        otherwise. Fields the update leaves alone aren't checked, so an old note can be corrected a
        field at a time. allow_nonstandard skips the check."""
        if len(updates) > MAX_NOTES_PER_CALL:
            raise ToolError(f"Up to {MAX_NOTES_PER_CALL} notes a call; send the rest in another.")

        def run(col: Collection) -> dict[str, Any]:
            results = []
            for u in updates:
                try:
                    note = _get_note(col, u.note_id)
                    said = {}
                    if u.fields:
                        nt = note.note_type()
                        _check_fields(nt, u.fields)
                        fields = dict(u.fields)
                        if nt["name"] == omnilanguage.NOTE_TYPE and not allow_nonstandard:
                            ready = omnilanguage.prepare(fields, list(note.tags), existing=dict(note.items()),
                                                         field_names=[f["name"] for f in nt["flds"]])
                            if ready.refused:
                                raise ToolError(_house_style(ready.refused))
                            fields = ready.fields
                            said = {k: v for k, v in (("tidied", ready.tidied), ("to_review", ready.review)) if v}
                        for k, v in fields.items():
                            note[k] = v
                    if u.tags is not None:
                        note.tags = list(u.tags)
                    for t in u.add_tags or []:
                        note.add_tag(t)
                    for t in u.remove_tags or []:
                        note.remove_tag(t)
                    col.update_note(note)
                    results.append({"note_id": u.note_id, "updated": True, **said})
                except ToolError as e:
                    results.append({"note_id": u.note_id, "error": str(e)})
                except Exception as e:  # noqa: BLE001 - one note Anki refuses doesn't fail the rest
                    results.append({"note_id": u.note_id, "error": f"Anki refused it: {e}"})
            return {"results": results}

        return await cm.write(run)

    @server.tool(annotations=DESTRUCTIVE)
    async def delete_notes(note_ids: list[int]) -> dict[str, Any]:
        """Deletes notes and all their cards, on every device after their next sync. Their review
        history is kept, as in Anki. Only for notes the user asked to delete."""

        def run(col: Collection) -> dict[str, Any]:
            missing = [i for i in note_ids if not col.db.scalar("select 1 from notes where id = ?", i)]
            if missing:
                raise ToolError(f"There's no note {', '.join(map(str, missing))}. Nothing was deleted.")
            return {"deleted": col.remove_notes(note_ids).count}

        return await cm.write(run)

    @server.tool(annotations=WRITE)
    async def manage_tags(
        action: Literal["list", "add", "remove", "rename"],
        note_ids: list[int] | None = None,
        tags: list[str] | None = None,
        old_name: str | None = None,
        new_name: str | None = None,
    ) -> dict[str, Any]:
        """Tags: "list" every tag; "add" or "remove" `tags` on `note_ids`; "rename" a tag (and its
        subtags) from `old_name` to `new_name` on every note."""
        if action == "list":
            return await cm.read(lambda col: {"tags": col.tags.all()})

        def run(col: Collection) -> dict[str, Any]:
            if action == "rename":
                if not old_name or not new_name:
                    raise ToolError("rename needs old_name and new_name.")
                return {"notes_changed": col.tags.rename(old_name, new_name).count}
            if not note_ids or not tags:
                raise ToolError(f"{action} needs note_ids and tags.")
            joined = " ".join(tags)
            changed = col.tags.bulk_add(note_ids, joined) if action == "add" else col.tags.bulk_remove(note_ids, joined)
            return {"notes_changed": changed.count}

        return await cm.write(run)

    # ---- cards ----

    @server.tool(annotations=WRITE)
    async def manage_cards(
        action: Literal["suspend", "unsuspend", "bury", "unbury_deck", "set_flag", "change_deck", "set_due_date", "forget", "reposition"],
        card_ids: list[int] | None = None,
        deck: str | None = None,
        flag: int | None = None,
        days: str | None = None,
        reset_counts: bool = False,
        starting_from: int = 0,
        randomize: bool = False,
    ) -> dict[str, Any]:
        """Card actions, as Anki's browser has them:
        - suspend / unsuspend `card_ids`; bury `card_ids` until tomorrow; unbury_deck: every buried card in `deck`
        - set_flag on `card_ids`: `flag` 0 none, 1 red, 2 orange, 3 green, 4 blue, 5 pink, 6 turquoise, 7 purple.
          The user may have renamed flags for what they use them for: `flag_names` in the result, and each
          card's `flag_name`, say what each is called
        - change_deck: move `card_ids` to `deck` (which must exist)
        - set_due_date: `days` "0" due today, "5" in five days, "5-7" a random day in that range, "5!" also resets the interval
        - forget: make `card_ids` new again (keeping their review history), optionally `reset_counts`
        - reposition: give new `card_ids` new-card positions from `starting_from`, optionally `randomize`d
        """

        def run(col: Collection) -> dict[str, Any]:
            ids = card_ids or []
            if action != "unbury_deck" and not ids:
                raise ToolError(f"{action} needs card_ids.")
            for cid in ids:
                _get_card(col, cid)
            s = col.sched
            if action == "suspend":
                return {"changed": s.suspend_cards(ids).count}
            if action == "unsuspend":
                s.unsuspend_cards(ids)
                return {"changed": len(ids)}
            if action == "bury":
                return {"changed": s.bury_cards(ids).count}
            if action == "unbury_deck":
                if not deck:
                    raise ToolError("unbury_deck needs deck.")
                did = _deck_id(col, deck)
                s.unbury_deck(did)
                return {"unburied_in": col.decks.name(did)}
            if action == "set_flag":
                if flag is None or not 0 <= flag <= 7:
                    raise ToolError("set_flag needs flag, 0 to 7.")
                changed = col.set_user_flag_for_cards(flag, ids).count
                return {"changed": changed, "flag_names": {str(f): _flag_name(col, f) for f in range(1, 8)}}
            if action == "change_deck":
                if not deck:
                    raise ToolError("change_deck needs deck.")
                did = _deck_id(col, deck)
                if col.decks.is_filtered(did):
                    raise ToolError(f'"{col.decks.name(did)}" is a filtered deck, and Anki doesn\'t let cards be moved into one by hand. Move them to a regular deck instead.')
                return {"changed": col.set_deck(ids, did).count}
            if action == "set_due_date":
                if not days:
                    raise ToolError('set_due_date needs days, e.g. "0", "5", "5-7" or "5!".')
                try:
                    s.set_due_date(ids, days)
                except InvalidInput as e:
                    raise ToolError(f'Anki couldn\'t read days "{days}" ({e}). Use e.g. "0", "5", "5-7" or "5!".') from e
                return {"changed": len(ids)}
            if action == "forget":
                s.schedule_cards_as_new(ids, restore_position=True, reset_counts=reset_counts)
                return {"changed": len(ids)}
            if action == "reposition":
                return {"changed": s.reposition_new_cards(ids, starting_from, 1, randomize, False).count}
            raise ToolError(f"Unknown action {action}.")

        return await cm.write(run)

    @server.tool(annotations=READ)
    async def flagged_cards(deck: str | None = None, limit: int = 20) -> dict[str, Any]:
        """Cards the user flagged in Franki for an agent to check (the purple flag), oldest note
        first, with the reason they gave (typo, audio, translation, other), what they wrote about it
        (`note_from_user`, or null: do what it says, it is the actual request), the note's fields as
        HTML and its tags. `deck` narrows it to one deck and its subdecks. `audit_findings` is what a
        content audit (record_audit) found on the note: each problem, the check, and the fix it
        suggested; show them to the user as you would their own note. Fix a card with update_notes or
        add_tts_audio after the user approves, then clear it with resolve_flag."""

        def run(col: Collection) -> dict[str, Any]:
            query = f"flag:{AGENT_FLAG}"
            if deck:
                query += f' "deck:{search_text(_deck_name(col, _deck_id(col, deck)))}"'
            ids = list(col.find_cards(query))
            page = ids[: max(1, min(limit, 100))]
            findings: dict[int, list[dict[str, Any]]] = {}
            if audits is not None and page:
                for f in audits.open_findings(sorted({str(col.get_card(cid).nid) for cid in page})):
                    findings.setdefault(int(f.pop("item_id")), []).append(f)
            out = []
            for cid in page:
                card = col.get_card(cid)
                note = card.note()
                reasons = [t[len(FLAG_TAG_PREFIX):] for t in note.tags if t.lower().startswith(FLAG_TAG_PREFIX)]
                out.append({
                    "card_id": cid, "card_type": card.template()["name"], "reason": reasons[0] if reasons else None,
                    "note_from_user": _flag_note(note.tags), "audit_findings": findings.get(note.id, []),
                    **_note_dict(col, note, full=False), "fields": dict(note.items()),
                })
            return {"total": len(ids), "cards": out}

        return await cm.read(run)

    @server.tool(annotations=WRITE)
    async def resolve_flag(card_ids: list[int]) -> dict[str, Any]:
        """Clears the agent flag on `card_ids` once the user has approved the fix (or decided
        there's nothing to fix). A note's flag:: reason and flagnote:: tags go too when none of its
        cards is still flagged, and so do its audit_findings: the note as it is then counts as checked
        for the audit that found them."""

        def run(col: Collection) -> dict[str, Any]:
            cards = [_get_card(col, cid) for cid in card_ids]
            not_flagged = [c.id for c in cards if c.user_flag() != AGENT_FLAG]
            if not_flagged:
                raise ToolError(f"Card {', '.join(map(str, not_flagged))} isn't flagged for an agent. flagged_cards lists the ones that are. Nothing was changed.")
            col.set_user_flag_for_cards(0, [c.id for c in cards])
            cleared = []
            unflagged: dict[int, dict[str, str]] = {}
            for nid in {c.nid for c in cards}:
                if col.find_cards(f"nid:{nid} flag:{AGENT_FLAG}"):
                    continue
                note = col.get_note(nid)
                unflagged[nid] = dict(note.items())
                stale = [t for t in note.tags if _is_flag_tag(t)]
                if stale:
                    for t in stale:
                        note.remove_tag(t)
                    col.update_note(note)
                    cleared.append(nid)
            return {"resolved": len(cards), "notes_untagged": cleared}, unflagged

        result, unflagged = await cm.write(run)
        if audits is not None:
            closed = {nid: audits.close_findings(str(nid), fields, "resolved") for nid, fields in unflagged.items()}
            result["audit_findings_closed"] = sorted(nid for nid, found in closed.items() if found)
        return result

    # ---- studying ----

    # When study_next showed each card: rate_card's card is a new object, so its own timer would
    # start at the answer and log about 0 ms. Anki caps the time at the preset's limit (time_taken).
    shown_at: dict[int, float] = {}

    @server.tool(annotations=WRITE)
    async def study_next(deck: str, include_html: bool = False) -> dict[str, Any]:
        """The next card to study in a deck (with its subdecks), in Anki's order and within its
        limits, with the question as text (image and sound file names kept), and when each rating
        would bring it back. include_html adds the card's HTML, without its styles and scripts.
        Show the user the question and wait for their answer before present_card(show_answer=true)."""

        def run(col: Collection) -> dict[str, Any]:
            did = _deck_id(col, deck)
            col.decks.select(did)
            queued = col.sched.get_queued_cards(fetch_limit=1)
            if not queued.cards:
                return {"card": None, "message": f"Nothing is due in {col.decks.name(did)} right now."}
            card = Card(col, backend_card=queued.cards[0].card)
            shown_at.clear()  # only the card on screen is answered
            shown_at[card.id] = time.time()
            intervals = col.sched.describe_next_states(queued.cards[0].states)
            return {
                "card": _card_dict(col, card),
                "question_text": _text(col, card.question()),
                **({"question_html": _bare_html(card.question())} if include_html else {}),
                "next_if": dict(zip(["again", "hard", "good", "easy"], [i.replace("⁨", "").replace("⁩", "") for i in intervals])),
                "remaining": {"new": queued.new_count, "learning": queued.learning_count, "review": queued.review_count},
            }

        # Selecting the deck changes the collection's "current deck" setting, as studying in Anki does.
        return await cm.write(run)

    @server.tool(annotations=READ)
    async def present_card(card_id: int, show_answer: bool = False, include_html: bool = False) -> dict[str, Any]:
        """A card's question, and its answer only with show_answer=true (after the user has
        answered), as text. include_html adds the HTML, without its styles and scripts."""

        def run(col: Collection) -> dict[str, Any]:
            card = _get_card(col, card_id)
            out = {"card": _card_dict(col, card), "question_text": _text(col, card.question())}
            if include_html:
                out["question_html"] = _bare_html(card.question())
            if show_answer:
                out["answer_text"] = _text(col, card.answer())
                if include_html:
                    out["answer_html"] = _bare_html(card.answer())
            return out

        return await cm.read(run)

    @server.tool(annotations=WRITE)
    async def rate_card(card_id: int, rating: Literal[1, 2, 3, 4]) -> dict[str, Any]:
        """Answers the card study_next gave, with the rating the user confirmed after seeing the
        answer: 1 Again, 2 Hard, 3 Good, 4 Easy. Anki only takes an answer for the card at the top
        of its queue; if the queue moved on, call study_next again."""

        def run(col: Collection) -> dict[str, Any]:
            queued = col.sched.get_queued_cards(fetch_limit=1)
            if not queued.cards or queued.cards[0].card.id != card_id:
                raise ToolError(f"Card {card_id} isn't the next card to study any more. Call study_next for the deck again.")
            card = Card(col, backend_card=queued.cards[0].card)
            card.timer_started = shown_at.get(card_id, time.time())
            col.sched.answer_card(col.sched.build_answer(card=card, states=queued.cards[0].states, rating=rating))
            shown_at.pop(card_id, None)
            card.load()
            return {"card": _card_dict(col, card)}

        return await cm.write(run)

    # ---- stats ----

    @server.tool(annotations=READ)
    async def get_stats(deck: str | None = None) -> dict[str, Any]:
        """Study statistics for a deck (with its subdecks) or the whole collection: cards by stage,
        today's answers and time, how many come due over the next week, and the share of reviews
        remembered (not Again) over the last 30 days, mature cards (interval 21+ days) apart. It also
        gives the last 30 days' study time, for tuning daily limits: minutes per day studied, seconds
        per new card (all its learning answers), and seconds per review answer (mean and median), for
        the deck and for each deck directly under it (`time_by_subdeck`; the top-level decks when no
        deck is given). Times are capped per answer at the preset's "Maximum answer seconds"."""

        def run(col: Collection) -> dict[str, Any]:
            # The deck's full name, so a name given without its emoji or parents searches the deck it found.
            name = col.decks.name(_deck_id(col, deck)) if deck else None
            search = f'"deck:{search_text(name)}"' if name else ""
            cids = list(col.find_cards(search))
            ids = ",".join(map(str, cids)) or "0"
            db = col.db
            stage = {"new": 0, "learning": 0, "young": 0, "mature": 0, "suspended": 0, "buried": 0}
            for queue, ctype, ivl in db.all(f"select queue, type, ivl from cards where id in ({ids})"):
                if queue == -1:
                    stage["suspended"] += 1
                elif queue in (-2, -3):
                    stage["buried"] += 1
                elif ctype == 0:
                    stage["new"] += 1
                elif ctype == 2:
                    stage["mature" if ivl >= MATURE_DAYS else "young"] += 1
                else:
                    stage["learning"] += 1
            day_start_ms = (col.sched.day_cutoff - 86400) * 1000
            answered, ms = db.first(f"select count(), coalesce(sum(time), 0) from revlog where id >= ? and cid in ({ids}) and ease > 0", day_start_ms)
            today = col.sched.today
            due_week = [db.scalar(f"select count() from cards where id in ({ids}) and queue in (2, 3) and due = ?", today + d) for d in range(7)]
            overdue = db.scalar(f"select count() from cards where id in ({ids}) and queue in (2, 3) and due < ?", today)
            month_ms = (col.sched.day_cutoff - 30 * 86400) * 1000

            def rate(mature_only: bool) -> dict[str, Any]:
                extra = f"and lastIvl >= {MATURE_DAYS}" if mature_only else ""
                total, passed = db.first(
                    f"select count(), coalesce(sum(ease > 1), 0) from revlog where id >= ? and cid in ({ids}) and type = 1 {extra}", month_ms)
                return {"reviews": total, "remembered_percent": round(100 * passed / total) if total else None}

            # The decks directly under this one (the top-level decks for the whole collection), each timed alike.
            level = name.count("::") + 1 if name else 0
            prefix = f"{name}::" if name else ""
            parts = [d.name for d in col.decks.all_names_and_ids(include_filtered=False)
                     if d.name.startswith(prefix) and d.name.count("::") == level and d.name != "Default"]
            by_deck = {}
            for part in sorted(parts):
                part_ids = ",".join(map(str, col.find_cards(f'"deck:{search_text(part)}"'))) or "0"
                if (part_time := _time_stats(db, part_ids, month_ms)):
                    by_deck[part] = part_time
            return {
                "deck": name or "all decks", "cards": stage,
                "today": {"answers": answered, "minutes": round(ms / 60000)},
                "due": {"overdue": overdue, "next_7_days": due_week},
                "last_30_days": {"all_reviews": rate(False), "mature_reviews": rate(True), "time": _time_stats(db, ids, month_ms),
                                 "time_by_subdeck": by_deck},
            }

        return await cm.read(run)

    # ---- FSRS and limits ----

    def _time_budget(col: Collection) -> dict[str, Any] | None:
        """The daily time budget as Franki reads it: `minutes`, its `fit` ("every_day" or "average", as a deck's
        goal has) and each deck's `weight` by deck id; None when
        there is none (a total that isn't one is no budget, a weight that isn't one is dropped)."""
        raw = col.get_config(TIME_BUDGET_KEY, None)
        if not isinstance(raw, dict):
            return None
        minutes = raw.get("minutes")
        if not isinstance(minutes, int) or isinstance(minutes, bool) or not 1 <= minutes <= MAX_BUDGET_MINUTES:
            return None
        decks = raw.get("decks") if isinstance(raw.get("decks"), dict) else {}
        return {"minutes": minutes, "fit": "average" if raw.get("fit") == "average" else "every_day",
                "decks": {i: w for i, w in decks.items() if isinstance(w, int) and not isinstance(w, bool) and 1 <= w <= MAX_BUDGET_WEIGHT}}

    def _daily_goals(col: Collection) -> dict[str, dict[str, Any]]:
        """Each deck's daily goal by deck id, as Franki reads them: `goal`, its `unit` ("cards" or "minutes") and its
        `fit` ("every_day": no day of the next 30 over the goal, or "average": their average at the goal).
        A deck in the daily time budget is one too, with the budget's total as its goal in minutes, `shared_budget`
        and its `weight`. A value that isn't a goal is left out, and a deck in two kinds (two devices changing it
        at once) reads as in the budget, then minutes, as Franki does."""
        def valid(raw: Any, top: int) -> dict[str, int]:
            return {i: g for i, g in (raw or {}).items() if isinstance(g, int) and not isinstance(g, bool) and 1 <= g <= top}
        average = {i for i, v in (col.get_config(DAILY_GOAL_AVERAGE_KEY, {}) or {}).items() if v == 1 and not isinstance(v, bool)}
        fit = lambda i: "average" if i in average else "every_day"  # noqa: E731
        out = {i: {"goal": g, "unit": "cards", "fit": fit(i)} for i, g in valid(col.get_config(DAILY_GOALS_KEY, {}), MAX_DAILY_GOAL).items()}
        out.update({i: {"goal": g, "unit": "minutes", "fit": fit(i)} for i, g in valid(col.get_config(DAILY_GOAL_MINUTES_KEY, {}), MAX_DAILY_MINUTES).items()})
        if (budget := _time_budget(col)):
            out.update({i: {"goal": budget["minutes"], "unit": "minutes", "fit": budget["fit"], "shared_budget": True, "weight": w} for i, w in budget["decks"].items()})
        return out

    def _new_cards_today(col: Collection, deck_id: int) -> dict[str, int]:
        """A deck's new cards today as Anki's queue reads them: the limit in force (a limit for today only,
        else the deck's own, else its preset's), how many new cards it and its subdecks have started today
        (a count from an earlier study day is none), and how many Anki would still offer."""
        deck = col.decks.get(deck_id)
        assert deck is not None
        today = col.sched.today
        for_today = deck.get("newLimitToday") or {}
        if for_today.get("today") == today:
            limit = for_today["limit"]
        elif deck.get("newLimit") is not None:
            limit = deck["newLimit"]
        else:
            limit = col.decks.config_dict_for_deck_id(deck_id)["new"]["perDay"]
        day, started = deck.get("newToday") or (0, 0)
        left = 0
        stack = list(col.sched.deck_due_tree().children)
        while stack:
            node = stack.pop()
            if node.deck_id == deck_id:
                left = node.new_count
                break
            stack.extend(node.children)
        return {"new_limit": limit, "new_studied_today": started if day == today else 0, "new_left": left}

    def _goal_set_limits(col: Collection, names: list[str]) -> list[str]:
        """Of these decks, the ones whose new cards per day Franki sets itself each study day: those with a daily goal."""
        goals = _daily_goals(col)
        ids = {n.name: str(n.id) for n in col.decks.all_names_and_ids()}
        return [n for n in names if ids.get(n) in goals]

    def _preset(col: Collection, deck: str) -> tuple[dict[str, Any], list[str]]:
        conf = col.decks.config_dict_for_deck_id(_deck_id(col, deck))
        sharing = sorted(d.name for d in col.decks.all_names_and_ids()
                         if col.decks.config_dict_for_deck_id(d.id)["id"] == conf["id"])
        return conf, sharing

    def _named_preset(col: Collection, name: str) -> dict[str, Any]:
        found = next((c for c in col.decks.all_config() if c["name"] == name), None)
        if found is None:
            names = sorted(c["name"] + ("" if col.decks.decks_using_config(c) else " (no decks)")
                           for c in col.decks.all_config() if TIER_PRESET_KEY not in c)
            raise ToolError(f'There\'s no preset called "{name}". Presets: {", ".join(names)}.')
        return found

    def _order_label(choices: dict[int, str], conf: dict[str, Any], key: str) -> str:
        """A preset's display-order choice as the app's Deck options names it; an unknown number reads as Anki's default."""
        return choices.get(int(conf.get(key) or 0), choices[0])

    @server.tool(annotations=READ)
    async def get_fsrs_settings(deck: str | None = None, preset: str | None = None) -> dict[str, Any]:
        """A deck's options preset, or a preset by name (`preset`, one or the other), which also reads a
        preset no deck uses (fsrs_overview lists those as `unused`): its FSRS parameters, desired retention, daily limits and the
        other decks that share it. `new_per_day_set_by_daily_goal` lists the decks on it whose new
        cards per day Franki sets itself each study day (a daily goal on Deck options), which
        new_per_day here doesn't reach. It also names the preset's display order: how new cards are
        gathered across decks (`new_card_gather_order`), how the gathered ones are sorted
        (`new_card_sort_order`), and whether new cards and day-long learning mix with reviews, which
        decide how soon a new card, a released reverse card included, comes up. `bury_new_siblings`,
        `bury_review_siblings` and `bury_interday_learning_siblings` are Deck options' Burying
        switches: on, a card's siblings (other cards of its note) wait until the next day once it's
        studied. `new_weights_ready` is
        what the monthly check found and Franki is waiting to be told about (the user applies them or
        keeps the current ones in Franki, or here with set_fsrs_settings), and `last_weights_change`
        the weights before and after the latest change, with when (seconds since 1970). A frequency
        tier (Tier 1, 2, 3) has a preset of its own for retention and limits but takes its FSRS
        parameters from its parent deck: `params_follow_deck` names that deck, so optimize and set
        the parameters there. On a parent, `tier_decks_following_it` lists the tiers that take
        its parameters."""

        if (deck is None) == (preset is None):
            raise ToolError("Pass deck (whose preset to read) or preset (a preset's name), not both.")

        def run(col: Collection) -> dict[str, Any]:
            if deck is not None:
                conf, sharing = _preset(col, deck)
            else:
                conf = _named_preset(col, preset)
                sharing = sorted(col.decks.name(d) for d in col.decks.decks_using_config(conf))
            auto = fsrs.read_auto(col).get(str(conf["id"]), {})
            marker = conf.get(TIER_PRESET_KEY)
            parent = col.decks.name(int(marker["deck"])) if marker else None
            return {
                **({"params_follow_deck": parent} if parent else {"tier_decks_following_it": fsrs.tier_decks(col, conf)}),
                "new_weights_ready": auto.get("ready"), "last_weights_change": auto.get("last"),
                "new_per_day_set_by_daily_goal": _goal_set_limits(col, sharing),
                "preset": conf["name"], "decks_sharing_it": sharing, "fsrs_enabled": bool(col.get_config("fsrs", False)),
                "params": conf.get("fsrsParams6") or conf.get("fsrsParams5") or conf.get("fsrsWeights") or [],
                "desired_retention": conf.get("desiredRetention"),
                "new_per_day": conf["new"]["perDay"], "reviews_per_day": conf["rev"]["perDay"],
                "maximum_interval_days": conf["rev"]["maxIvl"],
                "new_card_gather_order": _order_label(GATHER_ORDERS, conf, "newGatherPriority"),
                "new_card_sort_order": _order_label(SORT_ORDERS, conf, "newSortOrder"),
                "new_cards_mix": _order_label(MIXES, conf, "newMix"),
                "day_long_learning_mix": _order_label(MIXES, conf, "interdayLearningMix"),
                "review_order": _order_label(REVIEW_ORDERS, conf, "reviewOrder"),
                "bury_new_siblings": bool(conf["new"].get("bury", False)),
                "bury_review_siblings": bool(conf["rev"].get("bury", False)),
                "bury_interday_learning_siblings": bool(conf.get("buryInterdayLearning", False)),
            }

        return await cm.read(run)

    @server.tool(annotations=WRITE)
    async def set_fsrs_settings(
        deck: str,
        desired_retention: float | None = None,
        new_per_day: int | None = None,
        reviews_per_day: int | None = None,
        params: list[float] | None = None,
        new_card_gather_order: str | None = None,
        bury_new_siblings: bool | None = None,
        bury_review_siblings: bool | None = None,
        bury_interday_learning_siblings: bool | None = None,
        reschedule: bool = False,
    ) -> dict[str, Any]:
        """Changes a deck's options preset, which every deck sharing it uses (get_fsrs_settings
        lists them; tell the user first). new_card_gather_order is how new cards are gathered, named
        as get_fsrs_settings shows it ("Deck", "Ascending position", "Random cards"...); the tier
        presets of a deck filed into frequency tiers get it too. The three bury_ switches are Deck
        options' Burying ones, as get_fsrs_settings names them; a frequency tier has a preset of its
        own, so set them on the tier deck. desired_retention is 0.7 to 0.99. Saved as Anki's deck
        options save it: a new retention or new params reach the cards' memory states, and with
        reschedule (Anki's "Reschedule cards on change") every review card on the preset also gets
        a new due date for them; ask the user before turning it on, and say how many
        cards_rescheduled moved."""

        def run(col: Collection) -> dict[str, Any]:
            conf, sharing = _preset(col, deck)
            did = _deck_id(col, deck)
            if desired_retention is not None and not 0.7 <= desired_retention <= 0.99:
                raise ToolError("desired_retention must be between 0.7 and 0.99.")
            if params is not None and len(params) not in (19, 21):
                raise ToolError("params must be FSRS's 19 or 21 numbers.")
            gather = None
            if new_card_gather_order is not None:
                gather = next((n for n, label in GATHER_ORDERS.items() if label.lower() == new_card_gather_order.strip().lower()), None)
                if gather is None:
                    raise ToolError(f"new_card_gather_order must be one of: {', '.join(GATHER_ORDERS.values())}.")
            current = col.decks.get_deck_configs_for_update(did)
            chosen = next(c.config for c in current.all_config if c.config.id == conf["id"])
            inner = chosen.config
            if desired_retention is not None:
                inner.desired_retention = desired_retention
            if new_per_day is not None:
                inner.new_per_day = new_per_day
            if reviews_per_day is not None:
                inner.reviews_per_day = reviews_per_day
            if gather is not None:
                inner.new_card_gather_priority = gather
            if bury_new_siblings is not None:
                inner.bury_new = bury_new_siblings
            if bury_review_siblings is not None:
                inner.bury_reviews = bury_review_siblings
            if bury_interday_learning_siblings is not None:
                inner.bury_interday_learning = bury_interday_learning_siblings
            if params is not None:
                # Anki's deck options keep the parameters in the FSRS-6 field whatever their count
                # (19 are FSRS-5's), and schedule with that field over the older ones.
                inner.fsrs_params_6[:] = params
                del inner.fsrs_params_5[:]
            rescheduled_before = col.db.scalar("select count() from revlog where type = 5")
            # Anki's deck options save (rslib deckconfig/update.rs), not the legacy update_config: it
            # writes a new retention into the cards and reschedules them when asked, as the app does.
            col.decks.update_deck_configs(deck_config_pb2.UpdateDeckConfigsRequest(
                target_deck_id=did,
                configs=[chosen],
                mode=deck_config_pb2.UpdateDeckConfigsMode.UPDATE_DECK_CONFIGS_MODE_NORMAL,
                card_state_customizer=current.card_state_customizer,
                limits=current.current_deck.limits,
                new_cards_ignore_review_limit=current.new_cards_ignore_review_limit,
                apply_all_parent_limits=current.apply_all_parent_limits,
                fsrs=current.fsrs,
                fsrs_reschedule=reschedule,
            ))
            # A deck filed into frequency tiers (tiers.py): its tiers' presets keep these parameters,
            # saved the same way, so their cards' memory states follow them too.
            if params is not None:
                fsrs.save_tier_params(col, col.decks.get_config(conf["id"]), list(params), reschedule)
                fsrs.record_change(col, conf["id"], fsrs.current_params(conf), list(params))
            out: dict[str, Any] = {"preset": conf["name"], "decks_affected": sharing}
            if gather is not None:
                tiers = tier_presets_for(col, col.decks.get_config(conf["id"]))
                for tier in tiers:
                    tier["newGatherPriority"] = gather
                    col.decks.update_config(tier)
                out["tier_presets_changed"] = [t["name"] for t in tiers]
            if reschedule:
                out["cards_rescheduled"] = col.db.scalar("select count() from revlog where type = 5") - rescheduled_before
            # A deck kept to a daily goal sets its own new cards per day, which wins over the preset's.
            if new_per_day is not None and (kept := _goal_set_limits(col, sharing)):
                out["new_per_day_set_by_daily_goal"] = kept
            return out

        return await cm.write(run)

    @server.tool(annotations=WRITE)
    async def set_deck_preset(
        decks: list[str],
        preset: str,
        copy_from: str | None = None,
        include_subdecks: bool = False,
    ) -> dict[str, Any]:
        """Puts decks on the options preset named `preset`, so they stop sharing another's limits and
        retention. With no preset by that name, one is made as a copy of `copy_from`'s preset (a deck
        name: its FSRS parameters, retention, limits and steps). Only the decks named move, and their
        subdecks with include_subdecks; the preset they leave keeps its other decks. A frequency tier
        subdeck keeps the preset its tiers use, and a filtered deck has none, so both are refused. A
        deck filed into tiers takes them along: their presets get the new preset's FSRS parameters
        (`tier_presets_given_its_params` names them), and keep their own retention and limits."""

        def run(col: Collection) -> dict[str, Any]:
            dids = [_deck_id(col, d) for d in decks]
            if include_subdecks:
                every = {n.id: n.name for n in col.decks.all_names_and_ids()}
                prefixes = tuple(f"{every[i]}::" for i in dids)
                dids += [i for i, n in every.items() if n.startswith(prefixes) and i not in dids]
            for did in dids:
                deck = col.decks.get(did)
                if deck is None or deck.get("dyn"):
                    raise ToolError(f'"{col.decks.name(did)}" is a filtered deck, which has no options preset of its own.')
                if TIER_PRESET_KEY in col.decks.config_dict_for_deck_id(did):
                    raise ToolError(f'"{col.decks.name(did)}" is a frequency tier, whose preset is kept with its parent deck by tier_deck_by_frequency. Move the parent deck, or untier_deck first.')
            found = next((c for c in col.decks.all_config() if c["name"] == preset), None)
            created = found is None
            if found is not None:
                if copy_from is not None:
                    raise ToolError(f'There\'s already a preset called "{preset}". Leave out copy_from to put the decks on it, or choose another name.')
                if TIER_PRESET_KEY in found:
                    raise ToolError(f'"{preset}" belongs to a deck\'s frequency tiers. Choose another name.')
                conf = found
            else:
                if copy_from is None:
                    names = sorted(c["name"] for c in col.decks.all_config() if TIER_PRESET_KEY not in c)
                    raise ToolError(f'There\'s no preset called "{preset}". To make it, pass copy_from (a deck whose preset to copy). Presets: {", ".join(names)}.')
                conf = col.decks.add_config(preset, clone_from=col.decks.config_dict_for_deck_id(_deck_id(col, copy_from)))
                conf.pop(TIER_PRESET_KEY, None)
                col.decks.update_config(conf)
            moved = []
            for did in dids:
                before = col.decks.config_dict_for_deck_id(did)
                if before["id"] == conf["id"]:
                    continue
                deck = col.decks.get(did)
                assert deck is not None
                col.decks.set_config_id_for_deck_dict(deck, conf["id"])
                moved.append({"deck": col.decks.name(did), "was_on": before["name"]})
            out: dict[str, Any] = {"preset": preset, "created": created, "moved": moved}
            # A deck filed into frequency tiers takes its tiers to the new preset's FSRS parameters.
            if synced := fsrs.sync_tier_params(col):
                out["tier_presets_given_its_params"] = synced
            return out

        return await cm.write(run)

    @server.tool(annotations=WRITE)
    async def rename_preset(preset: str, new_name: str) -> dict[str, Any]:
        """Renames an options preset, as Anki's deck options do. Every deck on it keeps it under the new
        name, and the change syncs like any other (no full sync). A frequency tier's preset is named
        after its deck by tier_deck_by_frequency, so it is refused, and so is a name another preset
        already has."""
        name = new_name.strip()
        if not name:
            raise ToolError("The new name can't be empty.")

        def run(col: Collection) -> dict[str, Any]:
            conf = _named_preset(col, preset)
            if TIER_PRESET_KEY in conf:
                raise ToolError(f'"{preset}" belongs to a deck\'s frequency tiers, which name it. Leave it as it is.')
            taken = next((c for c in col.decks.all_config() if c["name"].casefold() == name.casefold() and c["id"] != conf["id"]), None)
            if taken is not None:
                raise ToolError(f'There\'s already a preset called "{taken["name"]}". Choose another name.')
            if conf["name"] == name:
                return {"preset": name, "renamed": False}
            conf["name"] = name
            col.decks.update_config(conf)
            return {"preset": name, "renamed": True, "was": preset, "decks": sorted(col.decks.name(d) for d in col.decks.decks_using_config(conf))}

        return await cm.write(run)

    @server.tool(annotations=DESTRUCTIVE)
    async def delete_presets(presets: list[str], every_device_synced: bool = False) -> dict[str, Any]:
        """Deletes options presets that no deck uses. Anki treats this as a change to the collection's
        structure, so (like add_field) the whole collection is uploaded to the sync server, replacing its
        copy, and every other device has to download it at its next sync; anything a device hadn't synced
        yet is lost in that download. So before calling: ask the user to sync every device, and pass
        every_device_synced=true only once they say they have. Afterwards, tell them to sync each device
        and choose Download when asked. All the presets go in one upload, so name them all in one call.
        A preset any deck still uses is refused, naming the decks (move them with set_deck_preset first),
        and so is Anki's Default. Nothing is deleted unless every preset named can be."""
        if not presets:
            raise ToolError("Name at least one preset to delete.")
        if not every_device_synced:
            raise ToolError(
                "Deleting a preset makes every device download the whole collection, losing anything it hasn't synced. "
                "Ask the user to sync Anki on their computer, AnkiMobile and Franki first, then call again with "
                "every_device_synced=true."
            )

        def run(col: Collection) -> dict[str, Any]:
            found = [_named_preset(col, p) for p in dict.fromkeys(presets)]
            for conf in found:
                if conf["id"] == 1:
                    raise ToolError("Anki's Default preset can't be deleted.")
                if using := sorted(col.decks.name(d) for d in col.decks.decks_using_config(conf)):
                    raise ToolError(f'"{conf["name"]}" is still used by {", ".join(using)}. Move them to another preset with set_deck_preset first. Nothing was deleted.')
            for conf in found:
                col.decks.remove_config(conf["id"])
            return {"deleted": [c["name"] for c in found]}

        out = await cm.change_schema(run)
        out["next"] = (
            "The collection was uploaded to the sync server. Sync each other device now and choose Download "
            "when it asks: Anki on the computer, AnkiMobile and Franki (Franki downloads on its own unless it "
            "has changes the server lacks, and then asks)."
        )
        return out

    @server.tool(annotations=READ)
    async def get_progress_gates() -> dict[str, Any]:
        """The decks with a Franki progress gate: new cards come in only while fewer than `cap` cards
        in the deck and its subdecks are in progress (started, and not yet scheduled a week or more out).
        `daily_goals` lists the decks kept to a daily goal, set on Franki's Deck options and counted in
        `unit`: "cards" a day (reviews and new together) or "minutes" of study a day, priced by how long the
        deck's own answers take. Each study day Franki sets such a deck's own new cards per day to
        the most that keeps the next 30 days at or under the goal: with `fit` "every_day" no one of those days
        goes over it, with "average" their average stays at it while new cards are coming in, and some days run longer. A deck has a goal or a
        gate, never both.
        `time_budget` is the daily time budget, if it is on: one total of minutes a day across several decks (also
        listed in `daily_goals` with `shared_budget`), where each deck's reviews come first and what is left goes
        to new cards by weight (1 Less, 2 Normal, 4 More, a share of the new card time).
        For each goal deck, `new_limit` is its new cards per day today (what the goal set), `new_studied_today`
        how many new cards it has started today, and `new_left` how many Anki would still offer. So
        `new_left` 0 with `new_studied_today` at `new_limit` means today's room is used up, and a
        `new_limit` of 0 means the goal turned new cards off. The goal itself counts only the cards still
        to study today, not the ones already answered.
        `maintaining` is the languages set to Maintaining on Franki's Languages page (language code to the day it was
        set): Franki offers no new cards in their decks and no new skill cards are added, whatever the limits here say,
        while their reviews go on. study_next and Anki on a computer still offer them. It is changed in Franki,
        Settings, Decks and cards, Languages."""

        def run(col: Collection) -> dict[str, Any]:
            names = {str(n.id): n.name for n in col.decks.all_names_and_ids()}
            gates = col.get_config(PROGRESS_GATES_KEY, {}) or {}
            goals = _daily_goals(col)
            budget = _time_budget(col)
            return {
                "time_budget": budget and {
                    "minutes": budget["minutes"],
                    "fit": budget["fit"],
                    "decks": sorted(({"deck": names[i], "weight": w} for i, w in budget["decks"].items() if i in names), key=lambda d: d["deck"]),
                },
                "gates": sorted(({"deck": names[i], "cap": cap} for i, cap in gates.items() if i in names), key=lambda g: g["deck"]),
                "daily_goals": sorted((
                    {"deck": names[i], **goal, "sets": "new cards per day", **_new_cards_today(col, int(i))}
                    for i, goal in goals.items() if i in names
                ), key=lambda g: g["deck"]),
                "maintaining": maintained_languages(col),
            }

        return await cm.read(run)

    @server.tool(annotations=READ)
    async def get_time_budget() -> dict[str, Any]:
        """The daily time budget, if it is on: one total of minutes a day across several decks (set on Franki's
        Settings, Decks and cards, Daily time budget). Each study day Franki sets every deck's new cards per day
        so the decks together take about `minutes` a day over the next 30 days: with `fit` "every_day" no one of
        those days goes over it, with "average" their average stays at it while new cards are coming in, and some days run longer. Reviews come first and are never
        held back; what is left goes to new cards, shared by weight: a deck's `level` (less, normal or more,
        weights 1, 2 and 4) is its share of the new card time, so a deck whose cards take longer gets fewer of them.
        Per deck: `new_limit`, `new_studied_today` and `new_left` (new cards per day as get_progress_gates reads
        them), the seconds a review and a new card take (its own average over the last 30 days, or the collection's
        or a default where it has too little timing, then `borrowed` is true; a review is timed per card per day, repeats
        after Again included, and a deck's skill cards are timed apart), `reviews_due_today`, and the minutes
        today should take (`new_minutes`, for the new cards that can come today, plus `review_minutes`, for what is due
        now, not the month's peak the budget is kept to). `minutes_today` adds them up, to compare with `minutes`. An empty `decks` means the
        budget is on and nothing is in it yet. Nothing here changes the budget: that is done in Franki."""

        def run(col: Collection) -> dict[str, Any]:
            budget = _time_budget(col)
            if not budget:
                return {"time_budget": None}
            names = {str(n.id): n.name for n in col.decks.all_names_and_ids()}
            db = col.db
            month_ms = (col.sched.day_cutoff - 30 * 86400) * 1000
            cutoff = col.sched.day_cutoff
            skill = set(col.find_cards("tag:skill"))
            every = col.find_cards("")

            def times(cards: Any) -> dict[str, Any]:
                return _answer_times(db, ",".join(map(str, cards)) or "0", month_ms, cutoff)

            everything = times(c for c in every if c not in skill)
            every_skill = times(skill)
            today = col.sched.today
            decks = []
            for i, weight in sorted(budget["decks"].items(), key=lambda kv: names.get(kv[0], "")):
                if i not in names:
                    continue
                own = col.find_cards(f'"deck:{search_text(names[i])}"')
                ids = ",".join(map(str, own)) or "0"
                secs = _budget_seconds(times(c for c in own if c not in skill), everything)
                own_skill = [c for c in own if c in skill]
                if own_skill:
                    secs |= _skill_seconds(times(own_skill), every_skill, secs)
                new = _new_cards_today(col, int(i))
                due = db.scalar(f"select count() from cards where id in ({ids}) and queue in (2, 3) and due <= ?", today)
                skill_ids = ",".join(map(str, own_skill)) or "0"
                skill_due = db.scalar(f"select count() from cards where id in ({skill_ids}) and queue in (2, 3) and due <= ?", today)
                decks.append({
                    "deck": names[i], "weight": weight, "level": BUDGET_LEVELS.get(weight, f"weight {weight}"), **new, **secs,
                    "reviews_due_today": due,
                    # The new cards that can come today: the limit, or fewer where the deck has fewer left to start.
                    "new_minutes": round(min(new["new_limit"], new["new_studied_today"] + new["new_left"]) * secs["seconds_per_new_card"] / 60, 1),
                    "review_minutes": round(((due - skill_due) * secs["seconds_per_review"]
                                             + skill_due * secs.get("seconds_per_skill_review", 0)) / 60, 1),
                })
            minutes_today = round(sum(d["new_minutes"] + d["review_minutes"] for d in decks), 1)
            return {"time_budget": {"minutes": budget["minutes"], "fit": budget["fit"], "minutes_today": minutes_today, "decks": decks}}

        return await cm.read(run)

    @server.tool(annotations=WRITE)
    async def set_progress_gate(decks: list[str], cap: int | None = None) -> dict[str, Any]:
        """Turns Franki's progress gate on for decks at `cap` (1 to 5000), or off with no cap. A gated
        deck lets in new cards only while fewer than `cap` cards in it and its subdecks are in
        progress, and never more in a day than its own preset's new cards per day (raise that with
        set_fsrs_settings, or the gate can't admit more than the daily limit). Gate a language's top
        deck, not its subdecks: under a gate only the gated deck's own daily limit counts. Franki
        picks the change up at its next sync. A deck kept to a daily goal (get_progress_gates) can't be
        gated: the goal sets its new cards per day, and is turned off on Franki's Deck options first."""
        if cap is not None and not 1 <= cap <= MAX_GATE_CAP:
            raise ToolError(f"cap must be a whole number from 1 to {MAX_GATE_CAP}, or left out to turn the gate off.")

        def run(col: Collection) -> dict[str, Any]:
            ids = [str(_deck_id(col, d)) for d in decks]
            for i in ids:
                if (deck := col.decks.get(int(i))) and deck.get("dyn"):
                    raise ToolError(f'"{col.decks.name(int(i))}" is a filtered deck, which has no new cards to gate.')
            goals = _daily_goals(col)
            if cap is not None and (kept := [col.decks.name(int(i)) for i in ids if i in goals]):
                named = ", ".join('"%s"' % n for n in kept)
                raise ToolError(
                    f"{named} {'is' if len(kept) == 1 else 'are'} kept to a daily goal, which sets new cards per day "
                    "and can't be used with a gate. Turn the goal off on Franki's Deck options, then set the gate."
                )
            gates = dict(col.get_config(PROGRESS_GATES_KEY, {}) or {})
            for i in ids:
                if cap is None:
                    gates.pop(i, None)
                else:
                    gates[i] = cap
            col.set_config(PROGRESS_GATES_KEY, gates)
            return {"cap": cap, "decks": [col.decks.name(int(i)) for i in ids]}

        return await cm.write(run)

    @server.tool(annotations=WRITE)
    async def set_daily_goal_fit(decks: list[str], fit: str) -> dict[str, Any]:
        """Sets whether decks kept to a daily goal (get_progress_gates) hold to it `fit` "every_day" (no one of
        the next 30 days goes over the goal) or "average" (their average stays at the goal while new cards are coming in, and some days run
        longer), as Franki's Deck options "Every day" and "On average" do. It changes only that, never the goal
        itself, and Franki picks it up at its next sync. A deck must already have a goal: one without is
        refused, and so is one in the daily time budget, whose fit is the budget's (set on Franki's Settings).
        Each deck's result says whether it changed."""
        if fit not in ("every_day", "average"):
            raise ToolError('fit must be "every_day" or "average".')

        def run(col: Collection) -> dict[str, Any]:
            ids = [str(_deck_id(col, d)) for d in decks]
            goals = _daily_goals(col)
            problems = []
            for i in ids:
                name = col.decks.name(int(i))
                if i not in goals:
                    problems.append(f'"{name}" has no daily goal. Set one on Franki\'s Deck options first.')
                elif goals[i].get("shared_budget"):
                    problems.append(f'"{name}" is in the daily time budget, whose fit is the budget\'s. Change it on Franki\'s Settings, Decks and cards.')
            if problems:
                raise ToolError(" ".join(problems))
            average = dict(col.get_config(DAILY_GOAL_AVERAGE_KEY, {}) or {})
            changed = {}
            for i in ids:
                changed[i] = goals[i]["fit"] != fit
                if fit == "average":
                    average[i] = 1
                else:
                    average.pop(i, None)
            col.set_config(DAILY_GOAL_AVERAGE_KEY, average)
            return {"fit": fit, "decks": [{"deck": col.decks.name(int(i)), "changed": changed[i]} for i in ids]}

        return await cm.write(run)

    @server.tool(annotations=WRITE)
    async def optimize_fsrs(deck: str, apply: bool = False, reschedule: bool = False) -> dict[str, Any]:
        """Runs Anki's FSRS optimizer on the review history of a deck's preset (every deck sharing
        it). Returns the new parameters and how well the current and new ones each fit the history
        (log loss and RMSE, lower is better); saves them only with apply=true, as Anki's deck options
        do: every card's memory state is worked out again, and with reschedule each review card gets
        a new due date (ask the user first). Needs a few hundred reviews to be worth it; Anki keeps
        the current ones when it can't do better. Give the parent deck, not a Tier 1/2/3 subdeck: the
        history it reads includes its tiers' reviews, and `tier_decks_following_it` lists the tiers
        that take the parameters when they are applied. To compare presets or decks without
        changing anything, see fsrs_overview and fsrs_deck_fit."""

        def run(col: Collection) -> dict[str, Any]:
            try:
                out = fsrs.optimize(col, deck)
            except fsrs.FsrsRefused as e:
                raise ToolError(str(e)) from e
            out["applied"] = False
            if apply and out["changed"]:
                conf = col.decks.get_config(out["preset_id"])
                out["cards_rescheduled"] = fsrs.save_params(col, conf, out["new_params"], reschedule)
                out["applied"] = True
            return out

        return await cm.write(run) if apply else await cm.read(run)

    @server.tool(annotations=READ)
    async def fsrs_overview(optimize: bool = False) -> list[dict[str, Any]]:
        """Every FSRS preset a deck uses, worst fit first: the decks on it (its frequency tiers
        follow it, listed apart), how many reviews its history has (`enough_reviews` is Anki's
        suggested 1,000; a fit on fewer is noise), desired retention and how well its weights fit
        that history (log loss and RMSE in percent, lower is better). With optimize=true each row
        also has `new_fit`, what Anki's optimizer would reach, which is slower. Presets no deck uses
        come last, marked `unused` (read one with get_fsrs_settings(preset=...)). Saves nothing; to
        apply new weights use optimize_fsrs on the parent deck. To see which deck on a preset fits
        worse than the rest, use fsrs_deck_fit."""
        return await cm.read(lambda col: fsrs.overview(col, optimize))

    @server.tool(annotations=READ)
    async def fsrs_deck_fit(deck: str, optimize: bool = False) -> dict[str, Any]:
        """How well a deck's preset weights fit this deck's own reviews (its subdecks included),
        beside how they fit the whole preset: a deck whose `deck_fit` is clearly worse than
        `preset_fit` is the one pulling the shared weights off. With optimize=true also `own_fit`,
        the fit of weights worked out from this deck's reviews alone, which is what a preset of its
        own would reach (it flatters a deck with few reviews, since the weights are scored on the
        reviews they were fitted to). Saves nothing and moves no deck."""
        try:
            return await cm.read(lambda col: fsrs.deck_fit(col, deck, optimize))
        except fsrs.FsrsRefused as e:
            raise ToolError(str(e)) from e

    # ---- media and sync ----

    @server.tool(annotations=WRITE)
    async def store_media(filename: str, data_base64: str) -> dict[str, Any]:
        """Saves an image or sound into the collection's media, to use in a field as
        <img src="name"> or [sound:name]. Anki may change the name if one is taken; use the name
        returned. It reaches devices with the next media sync."""
        try:
            data = base64.b64decode(data_base64, validate=True)
        except Exception as e:  # noqa: BLE001
            raise ToolError("data_base64 isn't valid base64.") from e
        name = await cm.write(lambda col: col.media.write_data(filename, data), media=True)
        return {"filename": name}

    @server.tool(annotations=WRITE)
    async def sync_now(take_server: bool = False) -> dict[str, Any]:
        """Syncs with the Anki sync server now (it also happens before and after every tool), then
        starts a media sync. take_server=true is only for after a sync refused because the server's
        collection was replaced while changes made here hadn't reached it: it downloads the server's
        copy and loses those changes. Ask the user first."""
        started = time.monotonic()
        message = await cm.sync_now(take_server=take_server)
        return {"message": message, "seconds": round(time.monotonic() - started, 1)}

    # ---- note types ----

    @server.tool(annotations=READ)
    async def get_note_type(note_type: str) -> dict[str, Any]:
        """A note type's fields, each card type's front and back templates (Anki's {{Field}}
        syntax), and its styling (CSS), to read before changing them with update_note_type."""

        def run(col: Collection) -> dict[str, Any]:
            nt = _note_type(col, note_type)
            return {
                "note_type": nt["name"], "fields": [f["name"] for f in nt["flds"]],
                "card_types": [{"name": t["name"], "front": t["qfmt"], "back": t["afmt"]} for t in nt["tmpls"]],
                "css": nt["css"], "notes": col.models.use_count(nt),
            }

        return await cm.read(run)

    @server.tool(annotations=WRITE)
    async def create_note_type(
        name: str,
        fields: list[str],
        card_types: list[NewCardType],
        css: str | None = None,
    ) -> dict[str, Any]:
        """Makes a new note type, as Anki's Manage Note Types > Add does: its fields in order (the
        first is the sort field, and add_notes refuses a duplicate of it), one card per card type for
        each note, and its styling (CSS; left out, Anki's default). A new note type syncs like any
        other change, with no full sync (unlike add_field). Use it when no type fits the cards, rather
        than writing styling into every note; update_note_type changes it later. Anki refuses a
        template that's broken (a field that doesn't exist, a front that names no field)."""
        clean = name.strip()
        if not clean:
            raise ToolError("Give the note type a name.")
        names = [f.strip() for f in fields]
        if not names:
            raise ToolError("Give at least one field.")
        for f in names:
            _check_field_name(f)
        lowered = [f.lower() for f in names]
        twice = sorted({f for f, low in zip(names, lowered) if lowered.count(low) > 1})
        if twice:
            raise ToolError(f'Each field needs its own name: {", ".join(repr(t) for t in twice)} is given twice.')
        if not card_types:
            raise ToolError("Give at least one card type.")
        type_names = [t.name.strip() for t in card_types]
        if any(not t for t in type_names) or len({t.lower() for t in type_names}) < len(type_names):
            raise ToolError("Each card type needs a name of its own.")

        def run(col: Collection) -> dict[str, Any]:
            mm = col.models
            taken = next((n.name for n in mm.all_names_and_ids() if n.name.lower() == clean.lower()), None)
            if taken:
                raise ToolError(f'There\'s already a note type called "{taken}". Change it with update_note_type, or pick another name.')
            nt = mm.new(clean)
            for f in names:
                mm.add_field(nt, mm.new_field(f))
            for t, type_name in zip(card_types, type_names):
                tmpl = mm.new_template(type_name)
                tmpl["qfmt"], tmpl["afmt"] = t.front, t.back
                mm.add_template(nt, tmpl)
            if css is not None:
                nt["css"] = css
            try:
                mm.add_dict(nt)
            except Exception as e:  # noqa: BLE001 - Anki's template check says what's wrong
                raise ToolError(f"Anki refused the note type: {e}") from e
            made = mm.by_name(clean)
            assert made is not None
            return {"note_type": made["name"], "fields": mm.field_names(made), "card_types": [t["name"] for t in made["tmpls"]]}

        return await cm.write(run)

    @server.tool(annotations=WRITE)
    async def update_note_type(
        note_type: str,
        card_types: dict[str, CardTemplate] | None = None,
        css: str | None = None,
    ) -> dict[str, Any]:
        """Changes a note type's card templates (by card type name: a new front, back or both) or
        its styling. Every note of the type shows the change; Anki refuses a template that's
        broken (say, a field that doesn't exist) and nothing changes. To add a field, use add_field;
        removing or renaming fields, and card types, isn't offered (do it in Anki)."""
        if not card_types and css is None:
            raise ToolError("Pass card_types, css or both.")

        def run(col: Collection) -> dict[str, Any]:
            nt = _note_type(col, note_type)
            by_name = {t["name"]: t for t in nt["tmpls"]}
            unknown = [n for n in card_types or {} if n not in by_name]
            if unknown:
                raise ToolError(f'"{nt["name"]}" has no card type {", ".join(repr(u) for u in unknown)}. Its card types: {", ".join(by_name)}.')
            for name, t in (card_types or {}).items():
                if t.front is not None:
                    by_name[name]["qfmt"] = t.front
                if t.back is not None:
                    by_name[name]["afmt"] = t.back
            if css is not None:
                nt["css"] = css
            try:
                col.models.update_dict(nt)
            except Exception as e:  # noqa: BLE001 - Anki's template check says what's wrong
                raise ToolError(f"Anki refused the change: {e}") from e
            return {"note_type": nt["name"], "updated": True}

        return await cm.write(run)

    @server.tool(annotations=DESTRUCTIVE)
    async def add_field(note_type: str, field: str, every_device_synced: bool = False) -> dict[str, Any]:
        """Adds a field at the end of a note type. This changes the note type's structure, so the
        whole collection is uploaded to the sync server, replacing its copy, and every other device
        (Anki on a computer, AnkiMobile, Franki) has to download it at its next sync. Anything a
        device hadn't synced yet is lost in that download. So before calling: ask the user to sync
        every device, and pass every_device_synced=true only once they say they have. Afterwards,
        tell them to sync each device and choose Download when asked."""
        name = field.strip()
        if not every_device_synced:
            raise ToolError(
                "Adding a field makes every device download the whole collection, losing anything it hasn't synced. "
                "Ask the user to sync Anki on their computer, AnkiMobile and Franki first, then call again with "
                "every_device_synced=true."
            )
        _check_field_name(name)

        def run(col: Collection) -> dict[str, Any]:
            nt = _note_type(col, note_type)
            existing = col.models.field_names(nt)
            same = next((n for n in existing if n.lower() == name.lower()), None)
            if same:
                raise ToolError(f'"{nt["name"]}" already has a field called "{same}".')
            col.models.add_field(nt, col.models.new_field(name))
            col.models.update_dict(nt)
            return {"note_type": nt["name"], "fields": col.models.field_names(nt)}

        out = await cm.change_schema(run)
        out["next"] = (
            "The collection was uploaded to the sync server. Sync each other device now and choose Download "
            "when it asks: Anki on the computer, AnkiMobile and Franki (Franki downloads on its own unless it "
            "has changes the server lacks, and then asks)."
        )
        return out

    # ---- filtered decks ----

    @server.tool(annotations=WRITE)
    async def filtered_deck(
        action: Literal["create", "rebuild", "empty", "delete"],
        name: str,
        search: str | None = None,
        limit: int = 100,
        order: FilteredOrder = "due",
        reschedule: bool = True,
    ) -> dict[str, Any]:
        """Filtered decks, as Anki's Create Filtered Deck has them:
        - create: a deck `name` gathering up to `limit` cards matching `search` (Anki's syntax,
          e.g. "deck:Polski is:due" or "rated:1:1" for today's Again answers), in `order`; with
          reschedule=false, studying them doesn't change their schedule. Creating one that exists
          changes its search and rebuilds it.
        - rebuild: gather its cards again; empty: send its cards back to their own decks;
          delete: empty it and remove it.
        """

        def run(col: Collection) -> dict[str, Any]:
            did = col.decks.id_for_name(name)
            if did and not col.decks.is_filtered(did):
                raise ToolError(f'"{name}" is a normal deck, not a filtered one.')
            if action == "create":
                if not search:
                    raise ToolError("create needs search.")
                deck = col.sched.get_or_create_filtered_deck(did or 0)
                deck.name = name
                term = deck.config.search_terms[0]
                term.search, term.limit = search, max(1, min(limit, 9999))
                term.order = FILTER_ORDERS[order]
                # A new filtered deck has a second, empty search term, which Anki's own dialog drops when it is off and
                # which otherwise gathers cards no search asked for.
                del deck.config.search_terms[1:]
                deck.config.reschedule = reschedule
                try:
                    new_id = col.sched.add_or_update_filtered_deck(deck).id
                except Exception as e:  # noqa: BLE001 - e.g. no cards match
                    raise ToolError(f"Anki couldn't build it: {e}") from e
                return {"deck_id": new_id, "cards": len(col.find_cards(f"did:{new_id}"))}
            if not did:
                raise ToolError(f'There\'s no filtered deck called "{name}".')
            if action == "rebuild":
                return {"cards": col.sched.rebuild_filtered_deck(did).count}
            if action == "empty":
                col.sched.empty_filtered_deck(did)
                return {"emptied": name}
            col.decks.remove([did])
            return {"deleted": name}

        return await cm.write(run)

    # ---- memory state ----

    @server.tool(annotations=READ)
    async def card_memory_state(card_ids: list[int]) -> dict[str, Any]:
        """FSRS's view of cards: stability (days until recall drops to 90%), difficulty (1 to 10,
        and as Anki shows it, 0 to 100%), and retrievability (the chance of recalling it now),
        with the deck preset's desired retention. Cards never reviewed under FSRS have none."""
        if len(card_ids) > MAX_NOTES_PER_CALL:
            raise ToolError(f"Up to {MAX_NOTES_PER_CALL} cards a call; send the rest in another.")

        def run(col: Collection) -> dict[str, Any]:
            out = []
            for cid in card_ids:
                _get_card(col, cid)
                stats = col.card_stats_data(cid)
                entry: dict[str, Any] = {"card_id": cid, "preset": stats.preset,
                                         "desired_retention": round(stats.desired_retention, 3) if stats.desired_retention else None}
                if stats.HasField("memory_state"):
                    m = stats.memory_state
                    entry.update(stability_days=round(m.stability, 2), difficulty=round(m.difficulty, 2),
                                 difficulty_percent=round((m.difficulty - 1) / 9 * 100))
                else:
                    entry["memory_state"] = None
                entry["retrievability"] = round(stats.fsrs_retrievability, 3) if stats.HasField("fsrs_retrievability") else None
                out.append(entry)
            return {"cards": out}

        return await cm.read(run)

    # ---- deleting media ----

    def _spellings(col: Collection, name: str) -> list[str]:
        # A field or a template holds the name as written in HTML: Anki's editor percent-encodes a space in
        # <img src> (encode_iri_paths), and an & is &amp; in a field like any other text. Looking
        # for the bare name alone called a file in use unused.
        encoded = col.media.escape_media_filenames(f'<img src="{name}">')[len('<img src="'):-len('">')]
        spellings = {name, encoded, urllib.parse.quote(name)}
        return sorted(spellings | {html.escape(s, quote=False) for s in spellings})

    def _notes_using(col: Collection, name: str) -> list[int]:
        likes = ["%" + s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%" for s in _spellings(col, name)]
        where = " or ".join("flds like ? escape '\\'" for _ in likes)
        return col.db.list(f"select id from notes where {where} limit 5", *likes)

    def _note_types_using(col: Collection, name: str) -> list[str]:
        """The note types whose cards show it from a template or the styling (a logo, a font)."""
        spellings = [s.lower() for s in _spellings(col, name)]
        sides = ("qfmt", "afmt", "bqfmt", "bafmt")
        return [nt["name"] for nt in col.models.all()
                if any(s in text.lower() for text in [nt["css"], *(t.get(k) or "" for t in nt["tmpls"] for k in sides)] for s in spellings)]

    @server.tool(annotations=DESTRUCTIVE)
    async def delete_media(filenames: list[str], even_if_used: bool = False) -> dict[str, Any]:
        """Deletes media files (to Anki's media trash, and from other devices at their next media
        sync). A file a note still uses, or a note type's card template or styling, is kept unless
        even_if_used is true, since the cards would show a missing image, sound or font."""

        def run(col: Collection) -> dict[str, Any]:
            results, trash = [], []
            for name in filenames:
                if not col.media.have(name):
                    results.append({"filename": name, "error": "There's no media file by that name."})
                    continue
                notes, note_types = _notes_using(col, name), _note_types_using(col, name)
                if (notes or note_types) and not even_if_used:
                    row: dict[str, Any] = {"filename": name}
                    users = []
                    if notes:
                        users.append(f"Notes still use it ({', '.join(map(str, notes))}).")
                        row["used_by"] = notes
                    if note_types:
                        users.append(f"Note types still use it in their cards ({', '.join(note_types)}).")
                        row["used_by_note_types"] = note_types
                    results.append({**row, "error": f"{' '.join(users)} Pass even_if_used to delete it anyway."})
                    continue
                trash.append(name)
                results.append({"filename": name, "deleted": True})
            if trash:
                col.media.trash_files(trash)
            return {"deleted": len(trash), "results": results}

        return await cm.write(run, media=True)

    # ---- audio ----

    def _speech() -> SpeechClient:
        if speech is None:
            raise ToolError("Audio needs an Azure Speech key. Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in server/.env and restart the MCP.")
        return speech

    # Recordings Azure has made (and charged for) that no note holds yet, by what was asked of it: a save
    # that fails, the sync server out of reach for one, uses them when it's tried again.
    unsaved: dict[tuple[Any, ...], bytes] = {}

    @server.tool(annotations=READ)
    async def list_voices(locale: str | None = None) -> dict[str, Any]:
        """Azure's voices, or those for one language ("th", "th-TH", "pl", "de-DE"). Pass a voice's
        name to add_tts_audio."""
        try:
            voices = await _speech().voices()
        except SpeechError as e:
            raise ToolError(str(e)) from e
        if locale:
            want = locale.lower()
            voices = [v for v in voices if (v["locale"] or "").lower() == want or (v["locale"] or "").lower().startswith(want + "-")]
        return {"voices": voices}

    @server.tool(annotations=WRITE)
    async def add_tts_audio(
        note_ids: list[int],
        source_fields: list[str],
        target_field: str,
        voice: str,
        join: str = " ",
        rate: float = 1.0,
        language: str | None = None,
        replacements: list[Replacement] | None = None,
        text_overrides: dict[str, str] | None = None,
        article: bool = True,
        ipa_field: str | None = None,
        overwrite: bool = False,
        preview: bool = False,
    ) -> dict[str, Any]:
        """Records audio for notes (up to 10 a call) with an Azure voice and puts it in a field as
        [sound:...], for Anki, AnkiMobile and Franki to play. Each recording is leveled to the same
        loudness, so cards don't play louder or quieter than one another.
        - The text is `source_fields`' text (formatting and media left out) joined by `join`, then
          each `replacements` find/replace in order; `text_overrides` (note id to text) replaces it
          outright for the notes named.
        - An Omnilanguage noun is read with its article (die Einstellung, l'amertume, ten wrzesień), as
          Franki says it: when `Entry` is the first source field and the note's Gender and Language give
          one (Spanish, Norwegian, German, French, Greek, and Polish's and Russian's ten/ta/to and
          этот/эта/это, te/ci for a plural). An Entry that already starts with its article
          (el agua) is read as it is. A Norwegian verb is read with its å (å huske), from
          PartOfSpeech. `article=false` reads the Entry alone.
        - `rate` is the speed (0.5 to 2.0, 1 is normal).
        - `language` is the text's language and region ("th-TH", "ja-JP"). Pass it with a
          Multilingual voice (en-US-AvaMultilingualNeural), which otherwise guesses the language
          from the text and can guess a short word wrong. Other voices read their own language
          and ignore it.
        - A note whose target field already has audio is skipped unless `overwrite`, which replaces
          that audio; other text in the field stays. Replacing Audio clears AudioCredit, the credit
          of the recording replaced.
        - A Japanese Entry (a Japanese voice, or `language` ja-JP) with a KanaReading is recorded
          from that reading wherever Read & Listen's Sudachi reads the kanji otherwise (今日 meant as
          こんにち), and from the kanji as written everywhere else, which keeps the word's pitch.
          `reading` in a result says which reading was said. Without Read & Listen, the kanji are
          recorded as written and the result says so.
        - `ipa_field` (e.g. Pronunciation) has the voice say each note's IPA from that field in the
          text's place: for a word the voice misreads, or a language no voice speaks, read by a
          voice whose language has its sounds. The voice can only make its own language's sounds.
          The slashes or brackets around it are left out; a note with none there is skipped.
        - `preview` returns the text each note would be read as, recording nothing.
        """
        note_ids = list(dict.fromkeys(note_ids))  # a note listed twice is one note
        if len(note_ids) > MAX_AUDIO_NOTES_PER_CALL:
            raise ToolError(f"Up to {MAX_AUDIO_NOTES_PER_CALL} notes a call; send the rest in another.")
        if not 0.5 <= rate <= 2.0:
            raise ToolError("rate must be between 0.5 and 2.0.")
        try:
            locale_of(voice)
            if language is not None:
                language = text_locale(language)
        except SpeechError as e:
            raise ToolError(str(e)) from e
        try:
            overrides = {int(k): v for k, v in (text_overrides or {}).items()}
        except ValueError as e:
            raise ToolError("text_overrides keys must be note ids (numbers), each mapped to the text to record.") from e

        async def said_readings(asked: list[dict[str, Any]]) -> None:
            """Sets `reading` on each Japanese row Read & Listen says to record from its reading
            (/api/readings, japanese.spoken_reading); its KanaReading is taken off the row."""
            if not asked:
                return
            try:
                if reader is None:
                    raise ToolError("Read & Listen isn't connected to the MCP.")
                body = {"words": [{"text": p["text"], "reading": p["kana"]} for p in asked]}
                found = (await reader.post("/api/readings", body))["readings"]
            except ToolError as e:
                for p in asked:
                    del p["kana"]
                    p["warning"] = f"Recorded from the kanji as written: its reading couldn't be checked. {e}"
                return
            for p, reading in zip(asked, found, strict=True):
                del p["kana"]
                if reading:
                    p["reading"] = reading

        def spoken(col: Collection, note: Note) -> str:
            if note.id in overrides:
                return overrides[note.id].strip()
            parts = [col._backend.html_to_text_line(text=SOUND.sub("", note[f]), preserve_media_filenames=False).strip() for f in source_fields]
            text = join.join(p for p in parts if p)
            if article and text and source_fields[0] == "Entry" and "Gender" in note and "Language" in note:
                said = article_for(note["Language"], note["Gender"], parts[0])
                if not said and "PartOfSpeech" in note:
                    said = marker_for(note["Language"], note["PartOfSpeech"], parts[0])
                if said:
                    text = with_article(said, text)
            for r in replacements or []:
                text = text.replace(r.find, r.replace)
            return text.strip()

        def ipa_of(col: Collection, note: Note) -> str:
            assert ipa_field is not None
            said = col._backend.html_to_text_line(text=SOUND.sub("", note[ipa_field]), preserve_media_filenames=False)
            return said.strip().strip("/[]").strip()

        def plan(col: Collection) -> list[dict[str, Any]]:
            out = []
            asked = [*source_fields, target_field, *([ipa_field] if ipa_field else [])]
            for nid in note_ids:
                try:
                    note = _get_note(col, nid)
                    _check_fields(note.note_type(), {f: "" for f in asked})
                    text = spoken(col, note)
                    if not text:
                        raise ToolError("There's no text to read: the source fields are empty.")
                    if SOUND.search(note[target_field]) and not overwrite:
                        raise ToolError(f"{target_field} already has audio. Pass overwrite to replace it.")
                    row: dict[str, Any] = {"note_id": nid, "text": text}
                    if ipa_field:
                        row["ipa"] = ipa_of(col, note)
                        if not row["ipa"]:
                            raise ToolError(f"{ipa_field} is empty, so there's no IPA to read.")
                    if japanese and not ipa_field and source_fields == ["Entry"] and nid not in overrides and "KanaReading" in note:
                        kana = omnilanguage.first_reading(note["KanaReading"])
                        if kana:
                            row["kana"] = kana
                    out.append(row)
                except ToolError as e:
                    out.append({"note_id": nid, "error": str(e)})
            return out

        japanese = (language or locale_of(voice)).startswith("ja")
        plans = await cm.read(plan)
        await said_readings([p for p in plans if "kana" in p])
        if preview:
            return {"preview": plans}

        client = _speech()
        audio: dict[int, bytes] = {}
        asked_as: dict[int, tuple[Any, ...]] = {}
        for p in plans:
            if "error" in p:
                continue
            asked = (p["text"], voice, rate, language, p.get("reading"), p.get("ipa"))
            made = unsaved.get(asked)
            if made is None:
                try:
                    made = await client.synthesize(*asked)
                except SpeechError as e:
                    p["error"] = str(e)
                    continue
                unsaved[asked] = made
                while len(unsaved) > MAX_UNSAVED_RECORDINGS:
                    del unsaved[next(iter(unsaved))]
            audio[p["note_id"]], asked_as[p["note_id"]] = made, asked
            try:
                audio[p["note_id"]] = await normalize_loudness(made)
            except LoudnessError as e:
                # Saved as Azure made it, and said so: a recording at its own level beats none.
                p["warning"] = f"Saved without leveling its loudness: {e}"
        if not audio:
            return {"added": 0, "results": plans}

        def save(col: Collection) -> list[dict[str, Any]]:
            for p in plans:
                if p["note_id"] not in audio:
                    continue
                try:
                    note = _get_note(col, p["note_id"])
                except ToolError as e:
                    p["error"] = str(e)
                    continue
                # Recorded from the text as it was; if the note changed while Azure worked, the audio may not match it.
                if spoken(col, note) != p["text"] or (ipa_field and ipa_of(col, note) != p["ipa"]):
                    p["error"] = "The note changed while the audio was being made. Nothing was saved; try it again."
                    continue
                name = col.media.write_data(audio_filename(p["text"], voice, rate, p.get("reading"), p.get("ipa")), audio[p["note_id"]])
                kept = SOUND.sub("", note[target_field]).strip() if overwrite else note[target_field].strip()
                note[target_field] = f"{kept} [sound:{name}]" if kept else f"[sound:{name}]"
                if overwrite and target_field == "Audio" and CREDIT_FIELD in note:
                    # The credit was the replaced recording's. Left there, it names a speaker who isn't
                    # heard, and add_native_recordings passes the note over.
                    note[CREDIT_FIELD] = ""
                col.update_note(note)
                p["audio"] = name
            return plans

        results = await cm.write(save, media=True)
        for r in results:
            if "audio" in r:
                unsaved.pop(asked_as[r["note_id"]], None)
        return {"added": sum(1 for r in results if "audio" in r), "results": results}

    @server.tool(annotations=ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=True))
    async def add_audio_from_url(audio: list[LinkedAudio], target_field: str, overwrite: bool = False) -> dict[str, Any]:
        """Puts a recording from a link in each note's field as [sound:...] (up to 50 notes a
        call): a real speaker's audio that a dictionary publishes, for a language no Azure voice
        speaks or where a person's voice is wanted. The server downloads each file, checks that
        it's audio and levels it to the same loudness as add_tts_audio's recordings.
        - Each `url` is https, to a public host, and must answer with audio, up to 5 MB.
        - A note whose target field already has audio is skipped unless `overwrite`, which replaces
          that audio; other text in the field stays.
        - A link that can't be used fails only its own note, with the reason.
        - With target_field Audio, the recording's credit goes in the note's AudioCredit field: the
          `credit` given for it, else the one made for a known publisher (Lipu Linku's speakers).
          Replacing audio clears the old recording's credit when there is no new one. A note type
          with no AudioCredit field keeps the recording and says so in `warning` (add_field adds one).
        Check the recordings' license first, and credit the speaker where it asks.
        """
        if len(audio) > MAX_LINKED_AUDIO_PER_CALL:
            raise ToolError(f"Up to {MAX_LINKED_AUDIO_PER_CALL} notes a call; send the rest in another.")

        def plan(col: Collection) -> list[dict[str, Any]]:
            out: list[dict[str, Any]] = []
            seen: set[int] = set()
            for item in audio:
                row: dict[str, Any] = {"note_id": item.note_id, "url": item.url}
                out.append(row)
                try:
                    if item.note_id in seen:
                        raise ToolError("This note is in the list twice; give it one link.")
                    seen.add(item.note_id)
                    note = _get_note(col, item.note_id)
                    _check_fields(note.note_type(), {target_field: ""})
                    if SOUND.search(note[target_field]) and not overwrite:
                        raise ToolError(f"{target_field} already has audio. Pass overwrite to replace it.")
                    # Compared when saving: the field is only written if no one changed it meanwhile.
                    row["was"] = note[target_field]
                    row["credit_was"] = note[CREDIT_FIELD] if CREDIT_FIELD in note else ""
                except ToolError as e:
                    row["error"] = str(e)
            return out

        plans = await cm.read(plan)
        # Each row's file goes on the row itself: a note listed twice is two rows, one of them an error.
        files: dict[int, tuple[str, bytes]] = {}
        credits: dict[int, str | None] = {}
        for i, p in enumerate(plans):
            if "error" in p:
                continue
            try:
                got = await fetcher.fetch(p["url"])
            except DownloadError as e:
                p["error"] = str(e)
                continue
            try:
                leveled = await normalize_loudness(got.data, sample_rate=44100)
            except LoudnessUnavailable as e:
                if not got.kind.startswith("audio/"):
                    # With no ffmpeg to read it, only the answer's own type says it's audio.
                    p["error"] = f"The link doesn't say it's audio, and it can't be checked here: {e}"
                    continue
                # Saved as it came, and said so: a recording at its own level beats none.
                p["warning"] = f"Saved without leveling its loudness: {e}"
                leveled = got.data
            except LoudnessError as e:
                p["error"] = f"The file isn't audio that can be played: {e}"
                continue
            files[i] = (linked_filename(got.data, got.kind, got.url, leveled is not got.data), leveled)
            credits[i] = (audio[i].credit or "").strip() or published_credit(p["url"], leveled is not got.data)
        if not files:
            return {"added": 0, "results": [{k: v for k, v in p.items() if k not in ("was", "credit_was")} for p in plans]}

        def save(col: Collection) -> list[dict[str, Any]]:
            for i, p in enumerate(plans):
                if i not in files:
                    continue
                try:
                    note = _get_note(col, p["note_id"])
                except ToolError as e:
                    p["error"] = str(e)
                    continue
                if note[target_field] != p["was"]:
                    p["error"] = "The note changed while the audio was being fetched. Nothing was saved; try it again."
                    continue
                filename, data = files[i]
                # The credit belongs to the Audio field's recording; replacing it takes the old credit with it.
                has_credit = target_field == "Audio" and CREDIT_FIELD in note
                if has_credit and note[CREDIT_FIELD] != p["credit_was"]:
                    p["error"] = "The note changed while the audio was being fetched. Nothing was saved; try it again."
                    continue
                name = col.media.write_data(filename, data)
                kept = SOUND.sub("", note[target_field]).strip() if overwrite else note[target_field].strip()
                note[target_field] = f"{kept} [sound:{name}]" if kept else f"[sound:{name}]"
                if has_credit:
                    note[CREDIT_FIELD] = credits[i] or ("" if overwrite else note[CREDIT_FIELD])
                elif credits[i] and "warning" not in p:
                    p["warning"] = (f"Saved without its credit: the note type has no {CREDIT_FIELD} field."
                                    if target_field == "Audio" else
                                    f"Saved without its credit: it is kept only for the Audio field, not {target_field}.")
                col.update_note(note)
                p["audio"] = name
                if has_credit and credits[i]:
                    p["credit"] = credits[i]
            return plans

        results = [{k: v for k, v in r.items() if k not in ("was", "credit_was")} for r in await cm.write(save, media=True)]
        return {"added": sum(1 for r in results if "audio" in r), "results": results}

    @server.tool(annotations=READ)
    async def audio_voices() -> dict[str, Any]:
        """The voice saved for each language (set_audio_voice): add_notes records a new Omnilanguage
        note's Entry with it. Empty when none is set."""
        return {"audio_voices": await cm.read(lambda col: col.get_config(AUDIO_VOICES_KEY, {}) or {})}

    @server.tool(annotations=WRITE)
    async def set_audio_voice(language: str, voice: str | None = None, rate: float = 1.0, locale: str | None = None) -> dict[str, Any]:
        """Saves the Azure voice that add_notes records a language's new notes with (`language` is the
        notes' Language field, e.g. "thai", or its code, "th"; "toki pona", which has no voice of its own, takes a
        nearby language's, Finnish). Pass no voice to remove it, so that language's new
        notes get no recording. `rate` is the speed (0.5 to 2.0, 1 is normal); `locale` ("th-TH") only
        for a Multilingual voice, as in add_tts_audio. Choose the voice with list_voices, and use the
        one Franki's Settings, Voices has for the language so its cards sound alike. It applies to
        notes added from now on; record the older ones with add_tts_audio."""
        named = language.strip().lower()
        key = VOICE_CODES.get(named) or (named if named in VOICE_CODES.values() else "")
        if not key:
            raise ToolError("Say which language: the notes' Language field (thai) or its code (th).")
        setting: dict[str, Any] | None = None
        if voice is not None:
            if not 0.5 <= rate <= 2.0:
                raise ToolError("rate must be between 0.5 and 2.0.")
            try:
                locale_of(voice)
                setting = {"voice": voice, "rate": rate}
                if locale is not None:
                    setting["locale"] = text_locale(locale)
            except SpeechError as e:
                raise ToolError(str(e)) from e

        def save(col: Collection) -> dict[str, Any]:
            voices = dict(col.get_config(AUDIO_VOICES_KEY, {}) or {})
            if setting is None:
                voices.pop(key, None)
            else:
                voices[key] = setting
            col.set_config(AUDIO_VOICES_KEY, voices)
            return voices

        return {"audio_voices": await cm.write(save)}

    @server.tool(annotations=WRITE)
    async def normalize_audio(
        note_ids: list[int],
        field: str | None = None,
        preview: bool = False,
    ) -> dict[str, Any]:
        """Levels the loudness of audio notes already have (up to 20 notes a call), so cards don't
        play louder or quieter than one another. Each [sound:...] file in `field` (every field when
        omitted) is measured; one more than 1 LU from the target (-16 LUFS) is replaced in the note
        by a leveled MP3 copy, and one close enough is left alone. The old file stays in the media
        folder (other notes may use it); delete_media removes it once nothing does.
        - `preview` measures each file and reports what would change, changing nothing.
        """
        note_ids = list(dict.fromkeys(note_ids))  # a note listed twice is one note
        if len(note_ids) > MAX_LEVEL_NOTES_PER_CALL:
            raise ToolError(f"Up to {MAX_LEVEL_NOTES_PER_CALL} notes a call; send the rest in another.")

        def gather(col: Collection) -> list[dict[str, Any]]:
            out: list[dict[str, Any]] = []
            media = col.media.dir()
            for nid in note_ids:
                try:
                    note = _get_note(col, nid)
                    if field is not None:
                        _check_fields(note.note_type(), {field: ""})
                except ToolError as e:
                    out.append({"note_id": nid, "error": str(e)})
                    continue
                found = False
                for f in [field] if field is not None else note.keys():
                    for name in dict.fromkeys(m[len("[sound:"):-1] for m in SOUND.findall(note[f])):
                        found = True
                        if os.path.basename(name) != name:
                            # A name with a path in it would read outside the media folder.
                            out.append({"note_id": nid, "field": f, "file": name, "error": "The file name has a path in it, so it isn't in the media folder."})
                            continue
                        path = os.path.join(media, name)
                        entry: dict[str, Any] = {"note_id": nid, "field": f, "file": name}
                        if not os.path.isfile(path):
                            entry["error"] = "The file isn't in the media folder."
                        else:
                            with open(path, "rb") as fh:
                                entry["data"] = fh.read()
                        out.append(entry)
                if not found:
                    out.append({"note_id": nid, "error": "The note has no audio" + (f" in {field}." if field else ".")})
            return out

        items = await cm.read(gather)
        for it in items:
            data = it.pop("data", None)
            if data is None:
                continue
            try:
                lufs = await measure_loudness(data)
                if lufs is None:
                    it["status"] = "skipped: nothing to measure (silent or too short)"
                    continue
                it["loudness_lufs"] = round(lufs, 1)
                if abs(lufs - TARGET_LUFS) <= TOLERANCE_LU:
                    it["status"] = "already at the target level"
                elif preview:
                    it["status"] = "would be leveled"
                else:
                    rate = 24000 if it["file"].startswith("franki-tts-") else 44100
                    it["leveled"] = await normalize_loudness(data, sample_rate=rate)
                    it["new_file"] = leveled_filename(data)
            except LoudnessError as e:
                it["error"] = str(e)
        if preview or not any("leveled" in it for it in items):
            return {"changed": 0, "results": [{k: v for k, v in it.items() if k != "leveled"} for it in items]}

        def save(col: Collection) -> list[dict[str, Any]]:
            for it in items:
                if "leveled" not in it:
                    continue
                try:
                    note = _get_note(col, it["note_id"])
                except ToolError as e:
                    it.pop("leveled")
                    it["error"] = str(e)
                    continue
                old = f"[sound:{it['file']}]"
                if old not in note[it["field"]]:
                    it["error"] = "The note changed while the audio was being leveled. Nothing was saved; try it again."
                    continue
                name = col.media.write_data(it["new_file"], it.pop("leveled"))
                note[it["field"]] = note[it["field"]].replace(old, f"[sound:{name}]")
                col.update_note(note)
                it["new_file"], it["status"] = name, "leveled"
            return items

        results = await cm.write(save, media=True)
        for it in results:
            it.pop("leveled", None)
        return {"changed": sum(1 for r in results if r.get("status") == "leveled"), "results": results}
