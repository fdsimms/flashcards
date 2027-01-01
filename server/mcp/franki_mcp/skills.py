"""
Franki's skill cards (src/tools/skills.ts): drills for time, numbers, dates and money, a card each for
Thai's consonants and vowels, classifiers and cases, a listening card per sound to tell apart, and a Listening and a Replying card per course unit. Franki adds them to a language deck's `::Skills`
subdeck when the learner taps Add now, together with the words the drills are said in that the deck
lacks (the months and weekdays for dates; src/tools/skillWords.ts). This module adds the same cards and
words by itself for a deck whose automatic switch is on, and lets Claude read and change a deck's settings.

The cards come from `skill_catalog.json`, which the app writes out of its own skill definitions
(src/tools/skillCatalog.ts, `npm run catalog:skills`; a test fails when the file is stale), so there is
no second copy of their text here. Sentence frames' cards are built here instead, because the learner writes frames of
their own (frames.py reads them from the collection, as the app does): from the frames in use, the app's and the
learner's, with the catalog's `frameCards`, the card's sides as the app's own functions write them (`frame_groups`).
tests/fixtures/skill-frame-vectors.json, which the app's suite writes and both suites run, holds them to the app's
`skillDrafts`, so Add now and the hourly job write the same card for every frame.

A deck's settings are one collection config value, the way the progress gates are kept: a JSON object
from the deck's id to `{"on", "auto", "off"}` (src/anki/skillSettings.ts says what each means). Franki
reads and writes the same key.
"""

from __future__ import annotations

import json
import logging
import re
import unicodedata
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import anyio

from anki.collection import Collection  # first: the anki package's modules import each other
from anki.consts import CARD_TYPE_NEW, QUEUE_TYPE_SUSPENDED
from anki.notes import NoteFieldsCheckResult
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations

from .collection import CollectionManager
from .frames import CATALOG as FRAMES_CATALOG
from .frames import GAP, POINTS, SLOT_MARK, saved_frames
from .omnilanguage import loose_spelling
from .tools import READ, WRITE, _deck_id, maintained_languages, search_text

SKILL_CARDS_KEY = "frankiSkillCards"  # SKILL_CARDS_KEY in src/anki/skillSettings.ts
FIRST_RUN_DELAY = 5 * 60
EVERY = 60 * 60

log = logging.getLogger(__name__)
CATALOG: dict[str, Any] = json.loads((Path(__file__).parent / "skill_catalog.json").read_text(encoding="utf-8"))
NOTE_TYPE = CATALOG["noteType"]
WORD_NOTE_TYPE = CATALOG["wordNoteType"]
TAG = CATALOG["tag"]
# Anki's `tag:skill` also matches its children, so the words (tagged skill::words) are left out of every search for the skill cards.
NOT_WORDS = f"-tag:{TAG}::words"
SUBDECK = CATALOG["subdeck"]
DRILL_TAG = f"{TAG}::drill::"
# A Sentence frames theme's group (`frames-go`) is in every language that offers frames, even one the app has no frames of its
# own in: the learner's own frames can put any theme there (`frameGroups` in src/tools/skillCatalog.ts). Its cards are built
# from the frames in use (`frame_groups`), the learner's included, so the hourly job adds them as Add now does.
FRAME_GROUPS: dict[str, str] = {g["id"]: g["title"] for g in CATALOG["frameGroups"]}
FRAME_GROUP_OF_THEME: dict[str, str] = {g["theme"]: g["id"] for g in CATALOG["frameGroups"]}
FRAME_LANGUAGES = frozenset(CATALOG["frameLanguages"])
# A grammar point's cards are built from the frames in use too (`grammar_groups`), since a frame the learner adds can name a point.
GRAMMAR_CARDS: dict[str, Any] = CATALOG["grammarCards"]
GRAMMAR_GROUP: dict[str, str] = GRAMMAR_CARDS["group"]
GROUP_IDS = {g["id"] for lang in CATALOG["languages"].values() for g in lang["groups"]} | set(FRAME_GROUPS) | {GRAMMAR_GROUP["id"]}
FRAME_CARDS: dict[str, Any] = CATALOG["frameCards"]
_ENGLISH_SLOT = re.compile(FRAME_CARDS["englishSlot"])
_FIELD = re.compile(r"\{(language|title|category|pattern|roman|step|lang|rules)\}")


@dataclass(frozen=True)
class Settings:
    """A deck's settings. `on` is the master switch, `auto` lets the daily job add cards, `off` lists the skills switched off."""

    on: bool = True
    auto: bool = False
    off: tuple[str, ...] = ()


def _settings_of(v: Any) -> Settings:
    o = v if isinstance(v, dict) else {}
    off = o.get("off")
    return Settings(
        on=o["on"] if isinstance(o.get("on"), bool) else True,
        auto=o["auto"] if isinstance(o.get("auto"), bool) else False,
        off=tuple(sorted({g for g in off if g in GROUP_IDS})) if isinstance(off, list) else (),
    )


def read_settings(col: Collection, deck_id: int) -> Settings:
    raw = col.get_config(SKILL_CARDS_KEY, {}) or {}
    return _settings_of(raw.get(str(deck_id))) if isinstance(raw, dict) else Settings()


def save_settings(col: Collection, deck_id: int, s: Settings) -> None:
    """Saves them, the defaults removing the deck's entry, as the app does."""
    raw = col.get_config(SKILL_CARDS_KEY, {}) or {}
    all_ = dict(raw) if isinstance(raw, dict) else {}
    if s == Settings():
        all_.pop(str(deck_id), None)
    else:
        all_[str(deck_id)] = {"on": s.on, "auto": s.auto, "off": list(s.off)}
    col.set_config(SKILL_CARDS_KEY, all_)


def _wordy(ch: str) -> bool:
    """A letter, mark or digit, as the app's `WORDY` (\\p{L}\\p{M}\\p{N}) tests."""
    return unicodedata.category(ch)[0] in "LMN"


# Scripts written without spaces between words, where a name is found inside a longer run (`UNSPACED`).
_UNSPACED = re.compile("[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]")


def language_of_deck(name: str) -> str | None:
    """The language a deck's name means, as the app reads it (`deckNameLanguage` in src/core/cards.ts):
    a language's name as a word of its own, one level at a time from the top, the first name in the
    first level that has one. `test_skills.py` checks it against the catalog's `deckExamples`."""
    for level in unicodedata.normalize("NFC", name).lower().split("::"):
        best: tuple[int, int, str | None] | None = None
        for raw_key, language in CATALOG["deckKeys"]:
            key = unicodedata.normalize("NFC", raw_key)
            spaced = not _UNSPACED.search(key)
            at = level.find(key)
            while at >= 0:
                end = at + len(key)
                if spaced and ((at > 0 and _wordy(level[at - 1])) or (end < len(level) and _wordy(level[end]))):
                    at = level.find(key, at + 1)
                    continue
                if best is None or at < best[0] or (at == best[0] and len(key) > best[1]):
                    best = (at, len(key), language)
                break
        if best is not None:
            return best[2]
    return None


_TTS_DIV = re.compile(r"<div>\[anki:tts[^\]]*\].*?\[/anki:tts\]</div>", re.DOTALL)
_LEAD_DIV = re.compile(r"^\s*<div[^>]*>(.*?)</div>", re.DOTALL)


def front_key(front: str) -> str:
    """How a card that is no drill's counts as already added (a drill's: `drill_key`): the text of the Front's first block (the letter, the noun, the step's title), without its
    [anki:tts] tags, so audio put on a card later, or a card restyled since, never makes the deck's existing cards look missing.
    The app's `skillFrontKey`."""
    front = _TTS_DIV.sub("", front)
    lead = _LEAD_DIV.match(front)
    return re.sub(r"<[^>]+>", "", lead[1] if lead else front).strip()


def drill_key(tags: Iterable[str]) -> str | None:
    """Which drill step's card in which language a note's tags make it ("skill::drill::grammar-el.tha skill::lang::el"), or None for
    a card that is no drill's (a letter, a counted noun). The app's `drillKey`."""
    lower = [t.lower() for t in tags]
    step = next((t for t in lower if t.startswith(DRILL_TAG)), None)
    language = next((t for t in lower if t.startswith(f"{TAG}::lang::")), None)
    return f"{step} {language}" if step and language else None


# The groups whose cards have been restyled since they were first written: existing ones take the current text (the app's `UPGRADED_GROUPS`).
UPGRADED_GROUPS = ("consonants", "vowels", "classifiers", "cases")


def stale_notes(col: Collection, deck_name: str, language: str) -> list[tuple[Any, dict[str, Any]]]:
    """The deck's skill notes of an upgraded group whose text is out of date, each with the catalog's card for it: the app's
    `skillUpgrades`. A note with a recording in it, or one whose first block was changed by hand, is left alone."""
    wanted = {
        front_key(n["front"]): (g["id"], n)
        for g in CATALOG["languages"][language]["groups"] if g["id"] in UPGRADED_GROUPS for n in g["notes"]
    }
    out = []
    for nid in col.find_notes(f'"deck:{search_text(deck_name)}" "note:{search_text(NOTE_TYPE)}" tag:{TAG} tag:{TAG}::lang::{language} {NOT_WORDS}'):
        note = col.get_note(nid)
        front, back = note["Front"], note["Back"]
        found = wanted.get(front_key(front))
        if not found or "[sound:" in front + back or any(t.lower().startswith(DRILL_TAG) for t in note.tags):
            continue
        group, card = found
        # A counter card's front is silent on purpose, so audio an older version put there makes it stale.
        audible = group == "classifiers" and _TTS_DIV.search(front) is not None
        if not audible and _TTS_DIV.sub("", front) == _TTS_DIV.sub("", card["front"]) and back == card["back"]:
            continue
        out.append((note, card))
    return out


def upgrade_stale(col: Collection, deck_name: str, language: str) -> int:
    """Rewrites each of `stale_notes` to the catalog's text, keeping an [anki:tts] tag the old front had and the new one doesn't."""
    done = 0
    for note, card in stale_notes(col, deck_name, language):
        kept = "" if "[anki:tts" in card["front"] or f"{TAG}::classifiers".lower() in [t.lower() for t in note.tags] else "".join(m.group(0) for m in _TTS_DIV.finditer(note["Front"]))
        note["Front"], note["Back"] = card["front"] + kept, card["back"]
        col.update_note(note)
        done += 1
    return done


def _esc(s: str) -> str:
    """HTML's special characters escaped, as the app's skill cards escape them (`esc` in src/tools/skills.ts)."""
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _frames_in(language: str, learner: dict[str, Any]) -> list[tuple[dict[str, Any], dict[str, Any]]]:
    """The frames `language` says, each with its pattern there: the app's in their order, then the learner's, a pattern the learner
    gave one of the app's frames taking the place of its own (the app's `mergeUserFrames` and `framesIn`)."""
    patterns = dict(FRAMES_CATALOG["patterns"].get(language, {}))
    for f in learner["frames"]:
        if language in f["patterns"]:
            patterns[f["id"]] = f["patterns"][language]
    for fid, by_language in learner["patterns"].items():
        if language in by_language:
            patterns[fid] = by_language[language]
    return [(f, patterns[f["id"]]) for f in [*FRAMES_CATALOG["frames"], *learner["frames"]] if f["id"] in patterns]


def _points_in(language: str, learner: dict[str, Any]) -> list[tuple[str, list[dict[str, Any]]]]:
    """The grammar points with a card in `language` (the app's `pointFrames`): each point of the language that a pattern names and
    that has a pattern not marked `later`, in the order they are learned (the course's, then the level's), with those plain patterns
    in the frames' order."""
    plain: dict[str, list[dict[str, Any]]] = {}
    for _frame, p in _frames_in(language, learner):
        point = p.get("point")
        if point and POINTS.get(point, {}).get("language") == language and not p.get("later"):
            plain.setdefault(point, []).append(p)
    # The course's order first, then the level, as the app's do; a stable sort, so points with neither keep the order they were met in.
    def order(kv: tuple[str, list[dict[str, Any]]]) -> tuple[float, float]:
        point = POINTS[kv[0]]
        course, level = point.get("course"), point["level"]
        return (course if course is not None else float("inf"), level if level is not None else float("inf"))

    return sorted(plain.items(), key=order)


def grammar_groups(language: str, learner: dict[str, Any]) -> list[dict[str, Any]]:
    """A language's Grammar group with the cards the app's `skillDrafts` writes for it: one per point (`_points_in`), titled with the
    point's name, its plain patterns on the back, and suspended, since a point waits for its turn and its words (Franki's Review
    releases it). None where no pattern names a point."""
    name = CATALOG["languages"][language]["name"]
    notes = []
    for point, patterns in _points_in(language, learner):
        rules = "".join(
            _FIELD.sub(lambda m, p=p: _esc((p["roman"] if m[1] == "roman" else p["text"]).replace(GAP, SLOT_MARK, 1)), GRAMMAR_CARDS["lineRoman" if p.get("roman") else "line"])
            for p in patterns
        )
        values = {"language": _esc(name), "title": _esc(POINTS[point]["name"]), "step": f"{GRAMMAR_CARDS['stepPrefix']}{point}", "lang": language, "rules": rules}

        def fill(template: str, values: dict[str, str] = values) -> str:
            return _FIELD.sub(lambda m: values[m[1]], template)

        notes.append({"front": fill(GRAMMAR_CARDS["front"]), "back": fill(GRAMMAR_CARDS["back"]), "tags": [fill(t) for t in GRAMMAR_CARDS["tags"]], "suspended": GRAMMAR_CARDS["suspended"]})
    return [{**GRAMMAR_GROUP, "notes": notes, "words": []}] if notes else []


def frame_groups(language: str, learner: dict[str, Any]) -> list[dict[str, Any]]:
    """A language's Sentence frames groups, a theme each, with the cards the app's `skillDrafts` writes for them: one per frame the
    language says, titled as `framesSteps` titles it (the slot and its article as ___, or only the slot where an earlier frame has
    that title), and suspended, since a frame's card waits for five words of its kind (Franki's Review releases it). The learner's
    frames are `learner` (frames.saved_frames). A frame whose point has a card (`grammar_groups`) gets none here."""
    name = CATALOG["languages"][language]["name"]
    taken: set[str] = set()
    notes: dict[str, list[dict[str, Any]]] = {}
    carded = {point for point, _ in _points_in(language, learner)}
    for frame, p in _frames_in(language, learner):
        english, slot = p.get("english", frame["english"]), p.get("slot", frame["slot"])
        bare = _ENGLISH_SLOT.sub(lambda _: SLOT_MARK, english, count=1)
        title = english.replace("{}", SLOT_MARK, 1) if bare in taken else bare
        taken.add(title)
        # A frame a grammar point's card asks (the app's `frameStepPoint`) gets no card of its own. Its title still counts as
        # taken, as it does in the app, so the frames after it are titled the same in both.
        if p.get("point") in carded:
            continue
        roman = p.get("roman")
        values = {
            "language": _esc(name),
            "title": _esc(title),
            "category": _esc(FRAME_CARDS["categoryLabels"][slot[0]]),
            "pattern": _esc(p["text"].replace(GAP, SLOT_MARK, 1)),
            "roman": _esc(roman.replace(GAP, SLOT_MARK, 1)) if roman else "",
            "step": f"{FRAME_CARDS['stepPrefix']}{language}-{frame['id']}",
            "lang": language,
        }

        def fill(template: str, values: dict[str, str] = values) -> str:
            return _FIELD.sub(lambda m: values[m[1]], template)

        notes.setdefault(FRAME_GROUP_OF_THEME[frame["theme"]], []).append({
            "front": fill(FRAME_CARDS["frontNames" if p.get("names") else "front"]),
            "back": fill(FRAME_CARDS["backRoman" if roman else "back"]),
            "tags": [fill(t) for t in FRAME_CARDS["tags"]],
            "suspended": FRAME_CARDS["suspended"],
        })
    return [{"id": gid, "title": FRAME_GROUPS[gid], "notes": notes[gid], "words": []} for gid in FRAME_GROUPS if gid in notes]


def _groups(language: str, learner: dict[str, Any]) -> list[dict[str, Any]]:
    """A language's skill groups in the app's order (`skillGroups`): the catalog's, then Grammar where a pattern names a point, then a Sentence frames theme for each with frames."""
    return [*CATALOG["languages"][language]["groups"], *grammar_groups(language, learner), *frame_groups(language, learner)]


def skill_ids(language: str, learner: dict[str, Any]) -> set[str]:
    """The skills a deck in `language` can switch on and off: its groups, and every frames theme where it offers frames."""
    return {g["id"] for g in _groups(language, learner)} | (set(FRAME_GROUPS) if language in FRAME_LANGUAGES else set())


def _frame_steps(learner: dict[str, Any]) -> set[str]:
    """The drill tags of every frames card and grammar point's card in use, in any language: each waits for its words, as `stepWaits` says in the app."""
    return {t for lang in CATALOG["languages"] for g in [*grammar_groups(lang, learner), *frame_groups(lang, learner)] for n in g["notes"] for t in n["tags"] if t.startswith(DRILL_TAG)}


def _have(col: Collection) -> Callable[[dict[str, Any]], bool]:
    """Whether the collection has a catalog card already: a drill's by its step (`drill_key`), so renaming a step never writes its card
    a second time, any other by its first field (`front_key`). A drill card with its tag gone still counts by its first field."""
    fronts: set[str] = set()
    drills: set[str] = set()
    for nid in col.find_notes(f'"note:{search_text(NOTE_TYPE)}" tag:{TAG} {NOT_WORDS}'):
        note = col.get_note(nid)
        if key := drill_key(note.tags):
            drills.add(key)
        if "Front" in note:
            fronts.add(front_key(note["Front"]))
    return lambda n: drill_key(n["tags"]) in drills or front_key(n["front"]) in fronts


def _missing(col: Collection, language: str, off: tuple[str, ...], learner: dict[str, Any]) -> list[dict[str, Any]]:
    have = _have(col)
    return [n for g in _groups(language, learner) if g["id"] not in off for n in g["notes"] if not have(n)]


def _norm_word(w: str) -> str:
    """A word as the app's `norm` compares it (src/tools/skillWords.ts): lowercase, then
    `omnilanguage.loose_spelling`."""
    return loose_spelling(unicodedata.normalize("NFC", w).lower()).strip()


def _headwords(col: Collection, deck_name: str) -> set[str]:
    """What the deck's own notes have as words (the skill words included, so one added already isn't added again),
    as `missingWordDrafts` and `knownAmong` read them in the app (src/anki/skillCards.ts, src/tools/skillWords.ts):
    every note but the skill cards themselves, by its headword (an Omnilanguage note's Entry, any other's first
    field, `headword` in src/core/forms.ts), and each word in it."""
    have: set[str] = set()
    for nid in col.find_notes(f'"deck:{search_text(deck_name)}"'):
        note = col.get_note(nid)
        if TAG in note.tags:
            continue
        if note.note_type()["name"] == WORD_NOTE_TYPE:
            if "Entry" not in note:
                continue
            entry = note["Entry"]
        else:
            entry = note.fields[0] if note.fields else ""
        text = _norm_word(re.sub(r"<[^>]*>", " ", entry))
        have.add(text)
        have.update(w for w in re.split(r"[\W_]+", text) if w)
    return have


def _can_write_words(col: Collection) -> bool:
    """Whether the collection has the note type the words are written in, with the fields they use."""
    wnt = col.models.by_name(WORD_NOTE_TYPE)
    return bool(wnt) and {"Entry", "Meaning"} <= {f["name"] for f in wnt["flds"]}


def _missing_words(col: Collection, deck_name: str, language: str, off: tuple[str, ...]) -> list[dict[str, Any]]:
    """The words the skills that are on need that the deck lacks, in any of its subdecks, studied or not."""
    # A word two skills need (a hundred: numbers and money) is one note.
    # Only the catalog's groups need words: a frame needs words of a kind, not named ones.
    wanted = {_norm_word(w["fields"]["Entry"]): w for g in CATALOG["languages"][language]["groups"] if g["id"] not in off for w in g["words"]}
    if not wanted:
        return []
    have = _headwords(col, deck_name)
    return [w for key, w in wanted.items() if key not in have]


def add_missing(col: Collection, deck_name: str, language: str, off: tuple[str, ...]) -> dict[str, Any]:
    """Adds the cards of the skills that are on and the deck lacks, as the app's Add now does: Basic notes in `<deck>::Skills`, later drill
    steps and every frame's card suspended. The frames are the app's and the learner's (`frame_groups`)."""
    nt = col.models.by_name(NOTE_TYPE)
    if not nt or not {"Front", "Back"} <= {f["name"] for f in nt["flds"]}:
        raise ToolError(
            f"Skill cards need a {NOTE_TYPE} note type with Front and Back fields, and the collection doesn't have one. "
            "In Anki on the computer, add one (Tools, Manage Note Types, Add, then Add: Basic), sync, and try again."
        )
    subdeck = f"{deck_name}::{SUBDECK}"
    todo = _missing(col, language, off, saved_frames(col))
    words = _missing_words(col, deck_name, language, off)
    upgraded = upgrade_stale(col, deck_name, language)
    if not todo and not words:
        return {"deck": subdeck, "added": 0, "words": 0, "words_skipped": 0, "skipped": 0, "upgraded": upgraded}
    # Without the note type the words are written in, the cards are added and the words reported as not added: the steps that wait for them come in once the learner knows them.
    wnt = col.models.by_name(WORD_NOTE_TYPE) if words else None
    words_skipped = 0
    if words and not _can_write_words(col):
        words_skipped, words = len(words), []
    did = col.decks.id_for_name(subdeck) or col.decks.id(subdeck)
    added = skipped = 0
    suspend: list[int] = []
    for n in todo:
        note = col.new_note(nt)
        note["Front"], note["Back"] = n["front"], n["back"]
        note.tags = list(n["tags"])
        # Another note of the type with the same first field is there already, in all but its tags.
        if note.fields_check() != NoteFieldsCheckResult.NORMAL:
            skipped += 1
            continue
        col.add_note(note, did)
        added += 1
        if n["suspended"]:
            suspend += [c.id for c in note.cards()]
    if suspend:
        col.sched.suspend_cards(suspend)
    # The words the drills are said in, tagged so Franki's Review brings some up each day (SKILL_WORDS_TAG).
    added_words = 0
    for w in words:
        note = col.new_note(wnt)
        for name, value in w["fields"].items():
            if name in note:
                note[name] = value
        note.tags = list(w["tags"])
        # The same Entry in another language's note ("mars" in French and Norwegian) is no reason to leave the word out: Anki
        # allows it and only warns. One in this deck is already counted as the word being there (`_headwords`).
        col.add_note(note, did)
        added_words += 1
    return {"deck": subdeck, "added": added, "words": added_words, "words_skipped": words_skipped, "skipped": skipped, "upgraded": upgraded}


def set_paused(col: Collection, deck_name: str, paused: bool) -> int:
    """Suspends every skill card in the deck, or resumes them: all but a later drill step, which waits for Franki's Review to release it once the step before has settled, and a step set aside (stopped by the learner, or covered by a later step: `setAsideTags`). Returns how many cards changed."""
    later = {f"{DRILL_TAG}{s}" for s in CATALOG["laterSteps"]} | _frame_steps(saved_frames(col))
    aside = {t.lower() for t in CATALOG["setAsideTags"]}
    ids: list[int] = []
    for nid in col.find_notes(f'"deck:{search_text(deck_name)}" tag:{TAG} {NOT_WORDS}'):
        note = col.get_note(nid)
        waits = any(t.lower() in later or t.lower() in aside for t in note.tags)
        # A takes card not started yet waits for Franki's Review, which releases a couple a day.
        takes = any(t.lower().startswith(f"{TAG}::takes::") for t in note.tags)
        for card in note.cards():
            if paused and card.queue != QUEUE_TYPE_SUSPENDED:
                ids.append(card.id)
            elif not paused and card.queue == QUEUE_TYPE_SUSPENDED and not waits and not (takes and card.type == CARD_TYPE_NEW):
                ids.append(card.id)
    if ids:
        (col.sched.suspend_cards if paused else col.sched.unsuspend_cards)(ids)
    return len(ids)


def _state(col: Collection, deck_id: int, name: str, language: str) -> dict[str, Any]:
    s = read_settings(col, deck_id)
    have = _have(col)
    groups = _groups(language, saved_frames(col))
    headwords = _headwords(col, name) if any(g["words"] for g in groups) else set()
    skills = [
        {
            "id": g["id"], "title": g["title"], "on": g["id"] not in s.off,
            "cards": len(g["notes"]), "missing": sum(1 for n in g["notes"] if not have(n)),
            "words_missing": sum(1 for w in g["words"] if _norm_word(w["fields"]["Entry"]) not in headwords),
        }
        for g in groups
    ]
    return {
        "deck": name, "language": CATALOG["languages"][language]["name"], "on": s.on, "auto": s.auto,
        "maintaining": language in maintained_languages(col), "skills": skills,
        "missing": sum(k["missing"] for k in skills if k["on"]),
        "words_missing": len(_missing_words(col, name, language, s.off)),
    }


def _work(col: Collection) -> list[tuple[str, str, tuple[str, ...]]]:
    """The decks whose automatic switch is on, with cards to add: (name, language, skills off). A language being
    maintained gets no new skill cards, so its decks are left out until it is being learned again."""
    out = []
    maintaining = maintained_languages(col)
    raw = col.get_config(SKILL_CARDS_KEY, {}) or {}
    learner = saved_frames(col)
    for key in raw if isinstance(raw, dict) else []:
        s = _settings_of(raw[key])
        if not (s.on and s.auto) or not key.isdigit() or not (deck := col.decks.get(int(key), default=False)):
            continue
        name = deck["name"]
        language = language_of_deck(name)
        if language in maintaining:
            continue
        # Words that can't be written (no note type for them) are no work: the pass would change nothing, every hour.
        if language and (_missing(col, language, s.off, learner) or stale_notes(col, name, language) or (_can_write_words(col) and _missing_words(col, name, language, s.off))):
            out.append((name, language, s.off))
    return out


async def auto_add(cm: CollectionManager) -> int:
    """One pass of the daily job: the cards, and the words they need, every deck with automatic adding on lacks. Returns how many notes were added."""
    if not await cm.read(_work):
        return 0  # nothing to write, so no change to send

    def run(col: Collection) -> int:
        return sum(r["added"] + r["words"] + r["upgraded"] for r in (add_missing(col, name, language, off) for name, language, off in _work(col)))

    return await cm.write(run)


async def auto_add_loop(cm: CollectionManager, first_delay: float = FIRST_RUN_DELAY, every: float = EVERY) -> None:
    """Every hour, adds the skill cards decks with automatic adding on lack, the learner's own frames' included (the app's Skill cards
    screen turns it on; `set_skill_cards` does too)."""
    await anyio.sleep(first_delay)
    while True:
        try:
            if added := await auto_add(cm):
                log.info("skill cards added: %d", added)
        except Exception:  # noqa: BLE001 - a failed run waits for the next one
            log.exception("skill cards auto-add failed")
        await anyio.sleep(every)


def _skill_deck(col: Collection, name: str) -> tuple[int, str, str]:
    did = _deck_id(col, name)
    real = col.decks.name(did)
    language = language_of_deck(real)
    if not language:
        raise ToolError(
            f'"{real}" has no language in its name, so there are no skill cards to offer. Skill cards come for a deck named after '
            "its language, such as Thai or Polski."
        )
    if not _offers_skills(language, saved_frames(col)):
        raise ToolError(
            f'"{real}" has no skill cards to offer yet. In {CATALOG["languages"][language]["name"]}, the only skill cards are '
            "Sentence frames the learner writes, and there are none (add_frames saves one)."
        )
    return did, real, language


def _offers_skills(language: str, learner: dict[str, Any]) -> bool:
    """Whether a deck in `language` has skill cards to offer: English has none until the learner writes a frame for it."""
    return bool(skill_ids(language, learner))


def register(server: MCPServer, cm: CollectionManager) -> None:
    """The skill card tools: skill_cards, set_skill_cards and add_skill_cards."""

    @server.tool(annotations=READ)
    async def skill_cards(deck: str = "") -> dict[str, Any]:
        """Franki's skill cards for a language deck: drills for telling the time, numbers (the ladder includes a card that plays a number to type), dates and money
        (a ladder of steps, each a card that Franki's Review turns into a short drill), the months and the weekdays said in
        order (`order`, one card each), a card each for
        Thai's consonant classes, vowel length and letter sounds and names, classifiers or counters, which case follows a
        preposition, a card per sound to tell apart (`hearing`: eight words played, each picked from two or three near-identical ones; Quiet mode holds them), a picture made of the deck's own words with
        five questions about what is where in it (`picture`: Thai and Greek, one card), and a card per grammar point where the language has them (`grammar`: a lesson the first time, then four short
        sentences to say with the deck's own words, spaced by FSRS like a word, but at most a month apart where the point changes
        the word's form), and two cards per unit of the language's course
        (`listening`: a short conversation heard, then one question on it, held in Quiet mode; `replying`: someone says a line and the learner
        answers aloud or typed, corrected by the server; both start once the unit's words have been started). Says for each deck its three settings (`on`: the master switch, off means every skill
        card is suspended; `auto`: the server adds missing cards by itself every hour; each skill's `on`),
        whether its language is `maintaining` (set in Franki: the server adds none until it is being learned again),
        and how many cards each skill still `missing`, and how many `words_missing` (the words the drills
        are said in, such as months, weekdays and Norwegian's day ordinals: the server adds them to the deck too, tagged skill::words, and Franki
        brings some up each day; a drill starts once its words are known, each card's next review a week or more out). Sentence frames count
        the learner's own frames (list_frames) with the app's, a theme each: their cards are added here and by the hourly job as Franki's Add
        now adds them, suspended until the deck has five known words of the slot's kind. `spelling` (Thai: type a known word) lists no
        cards here: Franki's Review adds them a few a day while `auto` is on. With no deck, every language deck. To remove skill
        cards for good, find_notes "deck:<name> tag:skill -tag:skill::words" and delete_notes (the words stay: they are the deck's own); set auto to false first, or the
        server adds them again."""

        def run(col: Collection) -> dict[str, Any]:
            if deck:
                did, name, language = _skill_deck(col, deck)
                return {"decks": [_state(col, did, name, language)]}
            found = []
            learner = saved_frames(col)
            for d in sorted(col.decks.all_names_and_ids(), key=lambda d: d.name):
                # The top deck of a language: not the Skills subdeck or another subdeck under one that has it.
                language = language_of_deck(d.name)
                if language and _offers_skills(language, learner) and not any(language_of_deck(p) for p in _parents(d.name)):
                    found.append(_state(col, d.id, d.name, language))
            return {"decks": found}

        return await cm.read(run)

    @server.tool(annotations=WRITE)
    async def set_skill_cards(deck: str, on: bool | None = None, auto: bool | None = None, skills_off: list[str] | None = None) -> dict[str, Any]:
        """Changes a language deck's skill card settings, which Franki picks up at its next sync. Only what
        is given changes. `on` false pauses: every skill card in the deck is suspended and nothing is added;
        true resumes them (a later drill step, and the first dates step, stay suspended until Franki's Review releases them, once the
        step before has settled). `auto` true lets the server add the cards of the skills that are on by
        itself every hour, including cards from later app updates; turn it on only after the user has seen
        what add_skill_cards would add. `skills_off` replaces the list of skills switched off (ids from
        skill_cards, or any Sentence frames theme such as frames-go, which the learner's own frames can use in any
        language deck; [] switches all on); switching a skill off only stops adding its cards."""

        def run(col: Collection) -> dict[str, Any]:
            did, name, language = _skill_deck(col, deck)
            known = skill_ids(language, saved_frames(col))
            if skills_off is not None and (bad := [g for g in skills_off if g not in known]):
                raise ToolError(f"{name} has no skill {', '.join(repr(b) for b in bad)}. Its skills: {', '.join(sorted(known))}.")
            was = read_settings(col, did)
            now = Settings(
                on=was.on if on is None else on,
                auto=was.auto if auto is None else auto,
                off=was.off if skills_off is None else tuple(sorted(set(skills_off))),
            )
            save_settings(col, did, now)
            changed = set_paused(col, name, not on) if on is not None and on != was.on else 0
            return {**_state(col, did, name, language), "cards_changed": changed}

        return await cm.write(run)

    @server.tool(annotations=WRITE)
    async def add_skill_cards(deck: str, dry_run: bool = True) -> dict[str, Any]:
        """Adds the skill cards of the skills that are on in a language deck and it lacks, as Franki's Add now
        does: Basic notes in "<deck>::Skills", a later drill step suspended until the step before settles, a Sentence frame's card
        (the app's frames and the learner's own) suspended until the deck has five known words of its slot's kind, and the words those skills need (the months and weekdays for dates) that the deck lacks, as
        Omnilanguage notes in the same subdeck. Cards already there are skipped, and a letter, vowel or classifier card from before its restyle is rewritten to the current look (`upgraded`). With dry_run (the default) nothing is written: it says how many cards
        each skill would add. Refused while the deck's skill cards are paused (set_skill_cards on=true)."""

        def run(col: Collection) -> dict[str, Any]:
            did, name, language = _skill_deck(col, deck)
            s = read_settings(col, did)
            if not s.on:
                raise ToolError(f'Skill cards are paused for "{name}". Turn them back on with set_skill_cards (on true) first.')
            if dry_run:
                return {"would_add": _state(col, did, name, language)["skills"], "written": 0}
            return add_missing(col, name, language, s.off)

        return await (cm.read(run) if dry_run else cm.write(run))


def _parents(name: str) -> list[str]:
    parts = name.split("::")
    return ["::".join(parts[:i]) for i in range(1, len(parts))]
