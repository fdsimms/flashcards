"""The reader's own copy of the Anki collection, kept in step with the user's Anki sync server.

Like the MCP (server/mcp), the reader is one more Anki client of that server, through Anki's own
engine (the `anki` package), and never touches the server's files. Unlike the MCP it only reads:
nothing here changes the collection, so a normal sync only ever brings the server's changes down,
and when the server asks for a full sync, taking the server's copy can't lose anything. No media is
synced, since the lexicon is text.

Read & Listen never grades or adds cards (CLAUDE.md, Read & Listen), so nothing here may write to
the collection; `tests/test_collection.py` checks a read leaves nothing to send.

The `anki` package isn't safe to use from two threads, so every read runs in a worker thread under
a thread lock. That lock (not an asyncio one) is what keeps a read whose caller gave up
(`with_timeout`) from overlapping the next one: the worker still holds it until it finishes.
"""

from __future__ import annotations

import asyncio
import logging
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from anki.collection import Collection
from anki.sync_pb2 import SyncCollectionResponse
from anki.utils import ids2str
from franki_speech.shared_pictures import CardPicture, pictures_in

from franki_reader.exposure_effect import Review
from franki_reader.gateway import AnkiUnavailable
from franki_reader.languages import COURSE_LANGUAGES, Code, Language
from franki_reader.lexicon import (
    CardRow,
    Entry,
    GrammarCardStage,
    NoteRow,
    build_entries,
    days_until_due,
)
from franki_reader.status import DueStatus, read_due
from franki_reader.study_day import DEFAULT_ROLLOVER

log = logging.getLogger(__name__)

Required = SyncCollectionResponse.ChangesRequired

ENTRY_FIELD = "Entry"
MEANING_FIELD = "Meaning"
REGISTER_FIELD = "Register"
# A grammar point's card in the app's skill cards: its tag names the point (SKILL_DRILL_TAG and the
# grammar step's id in src/tools/skills.ts), e.g. skill::drill::grammar-th.particles.
GRAMMAR_CARD_TAG = "skill::drill::grammar-"
# On a skill note whose card the learner stopped (the app's SKILL_STOPPED_TAG, src/core/skillTag.ts).
STOPPED_TAG = "skill::stopped"
# A card whose next review is this many days out or more has settled (GURU_INTERVAL_DAYS in
# src/core/progress.ts, which the app's course progress reads).
SETTLED_DAYS = 7
# A grammar card whose FSRS memory is this fresh counts as known (retrievability now, Anki's
# `prop:r`). One that has slipped under it, overdue or forgotten, goes back to being practiced.
KNOWN_RETRIEVABILITY = 0.8


@dataclass(frozen=True)
class SyncSettings:
    endpoint: str
    username: str
    password: str


class AnkiDeck:
    def __init__(self, folder: Path, sync: SyncSettings) -> None:
        folder.mkdir(parents=True, exist_ok=True)
        self.path = folder / "collection.anki2"
        self.sync_settings = sync
        self._col: Collection | None = None
        self._auth: Any = None
        self._lock = threading.Lock()
        # The collection's "Next day starts at", as last read (study_day.py).
        self.rollover = DEFAULT_ROLLOVER
        # Each course language's grammar cards, as last read with its deck (store.py, Grammar).
        self.grammar_cards: dict[Code, dict[str, GrammarCardStage]] = {}

    @property
    def col(self) -> Collection:
        if self._col is None:
            self._col = Collection(str(self.path))
        return self._col

    def close(self) -> None:
        with self._lock:
            if self._col is not None:
                self._col.close()
                self._col = None

    async def read(self, language: Language) -> list[Entry]:
        """Syncs, then reads one language's deck. This is lexicon.ReadDeck."""
        return await asyncio.to_thread(self._read, language)

    def _read(self, language: Language) -> list[Entry]:
        with self._lock:
            self._sync()
            self.rollover = self.col.get_preferences().scheduling.rollover
            if language.code in COURSE_LANGUAGES:
                self.grammar_cards[language.code] = read_grammar_cards(self.col, language.code)
            return read_entries(self.col, language)

    async def reviews(self, language: Language) -> list[Review]:
        """Syncs, then reads the review log of one language's notes (exposure_effect.py)."""
        return await asyncio.to_thread(self._reviews, language)

    def _reviews(self, language: Language) -> list[Review]:
        with self._lock:
            self._sync()
            return read_reviews(self.col, language)

    async def due(self) -> DueStatus:
        """Syncs, then reads what's due now (status.py). This is gateway.ReadDue."""
        return await asyncio.to_thread(self._due)

    def _due(self) -> DueStatus:
        with self._lock:
            self._sync()
            self.rollover = self.col.get_preferences().scheduling.rollover
            return read_due(self.col, int(time.time()))

    async def pictures(self) -> dict[str, list[CardPicture]]:
        """Syncs, then reads the pictures the cards have, by the thing each is of (note_queue.py). This
        is gateway.ReadPictures."""
        return await asyncio.to_thread(self._pictures)

    def _pictures(self) -> dict[str, list[CardPicture]]:
        with self._lock:
            self._sync()
            return pictures_in(self.col)

    # ---- sync ----

    def _login(self) -> Any:
        s = self.sync_settings
        if self._auth is None:
            try:
                self._auth = self.col.sync_login(s.username, s.password, s.endpoint)
            except Exception as e:  # Anki raises its own error types
                raise AnkiUnavailable(
                    f"Couldn't sign in to the Anki sync server at {s.endpoint}: {e}"
                ) from e
        return self._auth

    def _sync(self) -> None:
        auth = self._login()
        try:
            out = self.col.sync_collection(auth, False)
        except Exception as e:
            self._auth = None  # sign in again next time, in case the key was the problem
            raise AnkiUnavailable(f"Couldn't sync with the Anki sync server: {e}") from e
        required = out.required
        if required in (Required.NO_CHANGES, Required.NORMAL_SYNC):
            return
        if required == Required.FULL_UPLOAD:
            # The server has no collection, or this copy is the only one: the reader never uploads.
            raise AnkiUnavailable(
                "The Anki sync server has no collection yet. Sync Anki on your computer with it "
                "first (choosing Upload)."
            )
        # FULL_DOWNLOAD, or FULL_SYNC (the two have different histories). The reader never changes
        # the collection, so the server's copy always wins.
        log.info("downloading the whole collection from the sync server")
        try:
            self.col.close_for_full_sync()
            self.col.full_upload_or_download(auth=auth, server_usn=None, upload=False)
        except Exception as e:
            raise AnkiUnavailable(
                f"Couldn't download the collection from the sync server: {e}"
            ) from e
        finally:
            self.col.reopen(after_full_sync=True)


def read_entries(col: Collection, language: Language) -> list[Entry]:
    """Every note in the language's query with its Entry, Meaning and pronunciation
    (`Language.translit_field`), and its cards' state: tier, whether one is due today and not yet
    answered, whether one was answered today, and when the soonest comes due. Reads only."""
    note_ids = list(col.find_notes(language.notes_query))
    notes = []
    for nid in note_ids:
        note = col.get_note(nid)
        fields = dict(note.items())
        if ENTRY_FIELD not in fields:
            continue  # another note type in the deck
        notes.append(
            NoteRow(
                nid,
                fields[ENTRY_FIELD],
                fields.get(MEANING_FIELD, ""),
                fields.get(language.translit_field, ""),
                fields.get(REGISTER_FIELD, ""),
                leech=any(t.lower() == "leech" for t in note.tags),
            )
        )
    if not notes:
        return []
    due = set(col.find_cards(f"({language.notes_query}) is:due"))
    # Answered today on any device, by the collection's "Next day starts at" (as Anki's rated:1 is).
    rated = set(col.find_cards(f"({language.notes_query}) rated:1"))
    today, cutoff = col.sched.today, col.sched.day_cutoff
    assert col.db is not None  # open: find_notes just used it
    rows = col.db.all(
        # A card in a filtered deck keeps its own due date in odue, as Anki's is:due reads it.
        "select id, nid, type, ivl, queue, (case when odue != 0 then odue else due end), ord from cards"
        f" where nid in {ids2str(n.note_id for n in notes)}"
    )
    cards = [
        CardRow(
            nid,
            card_type,
            ivl,
            cid in due,
            suspended=queue == -1,
            rated=cid in rated,
            due_in=days_until_due(card_type, queue, card_due, today, cutoff),
            stability=_stability(col, cid, card_type, queue),
            ord=ord_,
        )
        for cid, nid, card_type, ivl, queue, card_due, ord_ in rows
    ]
    return build_entries(notes, cards)


def read_grammar_cards(col: Collection, language: Code) -> dict[str, GrammarCardStage]:
    """Each of the language's grammar points with a card in the collection, by how far its card
    has come: settled once the card's FSRS memory holds (a stability of SETTLED_DAYS or more and a
    retrievability now of KNOWN_RETRIEVABILITY or more), learning once one has been answered (or
    has slipped under that), new before that (released or still suspended). A card FSRS never
    scored settles by its interval instead. A card the learner stopped never comes up again, so
    it says nothing and its point is theirs to set, as one with no card is. Reads only."""
    prefix = f"{GRAMMAR_CARD_TAG}{language}."
    points: dict[int, str] = {}
    for nid in col.find_notes(f'"tag:{prefix}*"'):
        tags = [t.lower() for t in col.get_note(nid).tags]
        tag = next((t for t in tags if t.startswith(prefix)), None)
        if tag is not None and STOPPED_TAG not in tags:
            points[nid] = tag[len(GRAMMAR_CARD_TAG) :]
    if not points:
        return {}
    assert col.db is not None  # open: find_notes just used it
    rows = col.db.all(f"select id, nid, type, queue, ivl from cards where nid in {ids2str(points)}")
    forgotten = _forgotten(col, [cid for cid, *_ in rows])
    rank: dict[GrammarCardStage, int] = {"new": 0, "learning": 1, "settled": 2}
    out: dict[str, GrammarCardStage] = {}
    for cid, nid, card_type, queue, ivl in rows:
        stability = _stability(col, cid, card_type, queue)
        held = (
            stability >= SETTLED_DAYS and cid not in forgotten
            if stability is not None
            else ivl >= SETTLED_DAYS
        )
        stage: GrammarCardStage = (
            "settled" if card_type == 2 and held else "learning" if card_type != 0 else "new"
        )
        pid = points[nid]
        if rank[stage] > rank[out.get(pid, "new")] or pid not in out:
            out[pid] = stage
    return out


def _forgotten(col: Collection, card_ids: list[int]) -> set[int]:
    """Which of the cards FSRS now gives a recall chance under KNOWN_RETRIEVABILITY (Anki's own
    `prop:r` search, so the number is the one Anki and the app work out). A card with no memory
    state never matches, so it settles by its interval."""
    if not card_ids:
        return set()
    return {int(c) for c in col.find_cards(f"prop:r<{KNOWN_RETRIEVABILITY}")} & set(card_ids)


def _stability(col: Collection, card_id: int, card_type: int, queue: int) -> float | None:
    """The card's FSRS stability in days, or None when it has none: new, suspended (it doesn't
    count toward its note anyway) or never scored by FSRS."""
    if card_type == 0 or queue == -1:
        return None
    state = col.get_card(card_id).memory_state  # type: ignore[arg-type]
    return float(state.stability) if state is not None else None


def read_reviews(col: Collection, language: Language) -> list[Review]:
    """Every answer to a card of the language's notes, oldest first per card: learning steps,
    reviews and relearning steps (a manual reschedule or a cram answer isn't an answer). Reads only."""
    note_ids = list(col.find_notes(language.notes_query))
    if not note_ids:
        return []
    assert col.db is not None  # open: find_notes just used it
    rows = col.db.all(
        "select r.cid, c.nid, r.id, r.ease, r.type, r.lastIvl from revlog r"
        " join cards c on c.id = r.cid"
        f" where c.nid in {ids2str(note_ids)} and r.ease > 0 and r.type in (0, 1, 2)"
        " order by r.cid, r.id"
    )
    return [
        Review(cid, nid, at, ease > 1, last_ivl, kind == 1)
        for cid, nid, at, ease, kind, last_ivl in rows
    ]
