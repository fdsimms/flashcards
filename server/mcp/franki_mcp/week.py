"""
The weekly review for Claude (the app's src/core/week.ts; docs/read-and-listen/architecture.md,
"Weekly review"): a study week in each language, Monday's study day to the next, and the focus for
the week that Today's plan in the app offers first.

The cards' side is counted here from the collection's review log, which has every device's answers,
as the app counts it (`card_week` mirrors `cardWeek`; both are held to tests/fixtures/week-vectors.json
by this package's test_week.py and the app's weekVectors.test.ts). Read & Listen's side (time read,
heard and spoken; the reasons given on Again and Forms practice misses the phone sends; grammar drill
misses, and what the journal, Situations, Sentences, One-minute talk and Replying cards corrected) comes from its server's `GET /api/week`. What each miss is
counted under and which can be a focus come from `week_catalog.json`, which the app writes out of week.ts (`npm run
catalog:week`), so there's no second copy of those rules here.

The focus is one collection config value, as the progress gates are: a JSON object from a language
code to `{"key", "label", "week"}`, the week being its Monday's date (src/anki/weekFocus.ts). Franki
reads and writes the same key.
"""

from __future__ import annotations

import json
from collections import defaultdict
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from anki.collection import Collection
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations

from franki_mcp.collection import CollectionManager, study_day_start
from franki_mcp.pronunciation import NOTE_TYPE, code_of
from franki_mcp.reader import ReaderClient

READ = ToolAnnotations(readOnlyHint=True, openWorldHint=False)
WRITE = ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False)

WEEK_FOCUS_KEY = "frankiWeekFocus"
CATALOG: dict[str, Any] = json.loads((Path(__file__).parent / "week_catalog.json").read_text(encoding="utf-8"))
WEEK_DAYS = 7
# A card's interval reaching this many days is a word learned: the line a progress gate draws (GURU_INTERVAL_DAYS).
LEARNED_DAYS = 7
# The review log is read this far back before the week, so a card that reached a week earlier isn't counted again.
LOOKBACK_DAYS = 365
SKILL_TAG = "skill"


def week_start(today_start: datetime, weeks_back: int) -> datetime:
    """The start of the study week `weeks_back` before the one `today_start` (a study day's start, local) is in."""
    monday = today_start - timedelta(days=today_start.weekday())
    return monday - timedelta(days=WEEK_DAYS * weeks_back)


def _choices(kept: dict[str, Any] | None) -> list[dict[str, Any]]:
    """What's kept for a language: the focus itself, and one chosen for a later week (`next`)."""
    if not isinstance(kept, dict):
        return []
    both = [{k: v for k, v in kept.items() if k != "next"}, kept.get("next")]
    return [f for f in both if isinstance(f, dict) and isinstance(f.get("week"), str)]


def active_focus(kept: dict[str, Any] | None, week: str) -> dict[str, Any] | None:
    """A language's focus for the week starting `week`, if one was chosen for it."""
    return next((f for f in _choices(kept) if f["week"] == week), None)


def with_focus(kept: dict[str, Any] | None, chosen: dict[str, Any] | None, this_week: str) -> dict[str, Any] | None:
    """What's kept after this week's focus is set, or cleared with None: one the weekly test chose for a later
    week stays waiting, as the app keeps it (`withFocus` in src/core/week.ts)."""
    ahead = next((f for f in _choices(kept) if f["week"] > this_week), None)
    return {**chosen, "next": ahead} if chosen and ahead else chosen or ahead


def week_range(start: datetime) -> str:
    """ "November 23 to 29", or "November 30 to December 6" across a month, as the app says it (weekRange)."""
    last = start + timedelta(days=WEEK_DAYS - 1)
    if start.month == last.month:
        return f"{start:%B} {start.day} to {last.day}"
    return f"{start:%B} {start.day} to {last:%B} {last.day}"


def card_week(rows: list[dict[str, Any]], card_ids: set[int], start: datetime, rollover: int) -> dict[str, Any]:
    """A week's cards from review log rows (each with cid, id in ms, ease, type, ivl, lastIvl, time), as the
    app's `cardWeek` counts them: learned (first reached a week), started (new), reviews and passed (review
    answers, Hard or better), every answer, each study day's, and the time. A preview (type 3) and a
    manual reschedule (ease 0, or type 4 and up) aren't answers."""
    end = start + timedelta(days=WEEK_DAYS)
    start_ms, end_ms = start.timestamp() * 1000, end.timestamp() * 1000
    out: dict[str, Any] = {"learned": 0, "started": 0, "reviews": 0, "passed": 0, "answers": 0, "days": [0] * WEEK_DAYS, "takenMs": 0}
    by_card: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for r in rows:
        if r["cid"] in card_ids and 1 <= r["ease"] <= 4 and r["type"] <= 2 and r["id"] < end_ms:
            by_card[r["cid"]].append(r)
    for answers in by_card.values():
        reached = False
        for r in sorted(answers, key=lambda a: a["id"]):
            before = r["lastIvl"] >= LEARNED_DAYS
            after = r["ivl"] >= LEARNED_DAYS
            if r["id"] >= start_ms:
                if not reached and not before and after:
                    out["learned"] += 1
                out["answers"] += 1
                out["takenMs"] += r["time"]
                if r["type"] == 0 and r["lastIvl"] == 0:
                    out["started"] += 1
                if r["type"] == 1:
                    out["reviews"] += 1
                    if r["ease"] > 1:
                        out["passed"] += 1
                day = (datetime.fromtimestamp(r["id"] / 1000) - timedelta(hours=rollover)).date()
                index = (day - (start - timedelta(hours=rollover)).date()).days
                if 0 <= index < WEEK_DAYS:
                    out["days"][index] += 1
            if before or after:
                reached = True
    return out


# What the server counts by the journal's kinds of mistake: the journal, and what Situations, Sentences, One-minute talk and Replying cards
# corrected.
CORRECTED = ("journal", "situations", "sentences", "talk", "replies")


def miss_themes(
    cards: dict[str, int], forms: dict[str, int], grammar: list[dict[str, Any]], corrected: dict[str, list[dict[str, Any]]]
) -> list[dict[str, Any]]:
    """Every miss of the week under one name each, most first, as the app's `missThemes` names them.
    `corrected` holds each of `CORRECTED`'s list."""
    card_themes: dict[str, dict[str, str]] = CATALOG["cardThemes"]
    labels = {t["key"]: t["label"] for t in card_themes.values()}
    themes: dict[str, dict[str, Any]] = {}

    def add(key: str, label: str, count: int, source: str) -> None:
        if count <= 0:
            return
        t = themes.setdefault(key, {"key": key, "label": label, "count": 0, "sources": []})
        t["count"] += count
        if source not in t["sources"]:
            t["sources"].append(source)

    for reason, count in cards.items():
        theme = card_themes.get(reason, {"key": reason, "label": reason})
        add(theme["key"], theme["label"], count, "cards")
    for reason, key in CATALOG["formsThemes"].items():
        add(key, labels[key], forms.get(reason, 0), "forms")
    for g in grammar:
        add(f"grammar:{g['point']}", g["name"], g["misses"], "grammar")
    for source in CORRECTED:
        for j in corrected.get(source, []):
            general = CATALOG["journalThemes"].get("case" if j["kind"].startswith("case:") else j["kind"])
            if j["point"]:
                add(f"grammar:{j['point']}", j["name"], j["count"], source)
            elif general:
                add(general, labels[general], j["count"], source)
            else:
                add(f"journal:{j['kind']}", j["name"], j["count"], source)
    return sorted(themes.values(), key=lambda t: (-t["count"], t["label"].lower()))


def phone_misses(misses: list[dict[str, Any]]) -> tuple[dict[str, int], dict[str, int]]:
    """The phone's misses as the server counts them: the reasons given on Again (a missed sense as a
    meaning) and Forms practice's, as the app's `serverMisses` splits them."""
    cards: dict[str, int] = defaultdict(int)
    forms = {"endings": 0, "gender": 0}
    for m in misses:
        if m["source"] == "forms":
            forms["gender" if m["reason"] == "gender" else "endings"] += m["count"]
        elif m["source"] == "card":
            cards["meaning" if m["reason"].startswith("sense:") else m["reason"]] += m["count"]
    return dict(cards), forms


def _language_cards(col: Collection) -> dict[int, str]:
    """Each Omnilanguage card's language code (its Language field, else its deck's name), skill cards left out."""
    nt = col.models.by_name(NOTE_TYPE)
    if nt is None:
        return {}
    names = col.models.field_names(nt)
    at = names.index("Language") if "Language" in names else None
    decks: dict[int, str] = {}
    out: dict[int, str] = {}
    for cid, did, odid, flds, tags in col.db.all(
        "SELECT c.id, c.did, c.odid, n.flds, n.tags FROM cards c JOIN notes n ON n.id = c.nid WHERE n.mid = ?", nt["id"]
    ):
        if SKILL_TAG in tags.split():
            continue
        home = odid or did
        if home not in decks:
            decks[home] = col.decks.name(home)
        fields = flds.split("\x1f")
        code = code_of(fields[at] if at is not None and at < len(fields) else "", decks[home])
        if code:
            out[cid] = code
    return out


def register(server: MCPServer, cm: CollectionManager, client: ReaderClient) -> None:
    async def gather(language: str | None, weeks_back: int) -> dict[str, Any]:
        if not 1 <= weeks_back <= 52:
            raise ToolError("weeks_back must be between 1 (the week just finished) and 52.")

        def run(col: Collection) -> dict[str, Any]:
            rollover = int(col.get_config("rollover", 4))
            today = study_day_start(col)
            start = week_start(today, weeks_back)
            this_week = week_start(today, 0)
            languages = _language_cards(col)
            since = (start - timedelta(days=LOOKBACK_DAYS)).timestamp() * 1000
            rows = [
                {"id": i, "cid": c, "ease": e, "type": t, "ivl": v, "lastIvl": lv, "time": tm}
                for i, c, e, t, v, lv, tm in col.db.all("SELECT id, cid, ease, type, ivl, lastIvl, time FROM revlog WHERE id >= ?", since)
            ]
            weeks: dict[str, dict[str, Any]] = {}
            # The language asked for, even with nothing studied in it; else each one answered in.
            for code in [language] if language else sorted(set(languages.values())):
                cards = card_week(rows, {cid for cid, lang in languages.items() if lang == code}, start, rollover)
                if cards["answers"] or code == language:
                    weeks[code] = cards
            focus = col.get_config(WEEK_FOCUS_KEY, {}) or {}
            return {"start": start, "this_week": this_week, "weeks": weeks, "focus": focus}

        found = await cm.read(run)
        start: datetime = found["start"]
        this_week = found["this_week"].strftime("%Y-%m-%d")
        reader_note = None
        out = []
        for code, cards in sorted(found["weeks"].items(), key=lambda kv: -kv[1]["answers"]):
            summary = None
            if reader_note is None:
                try:
                    summary = await client.get("/api/week", {"language": code, "start": start.astimezone().isoformat()})
                except ToolError as e:
                    reader_note = str(e)
            again, forms = phone_misses(summary["misses"]) if summary else ({}, {"endings": 0, "gender": 0})
            themes = miss_themes(again, forms, summary["grammar"] if summary else [], {k: summary.get(k, []) for k in CORRECTED} if summary else {})
            focusable = set(CATALOG["focusable"].get(code, []))
            kept = found["focus"].get(code)
            entry: dict[str, Any] = {
                "language": code,
                "learned": cards["learned"],
                "kept_percent": round(100 * cards["passed"] / cards["reviews"]) if cards["reviews"] else None,
                "new": cards["started"],
                "reviews": cards["reviews"],
                "days_studied": sum(1 for n in cards["days"] if n),
                "card_minutes": round(cards["takenMs"] / 60000),
                "missed_most": themes[:8],
                "focus_options": [{"key": t["key"], "label": t["label"]} for t in themes if t["key"] in focusable][:5],
                "focus": active_focus(kept, this_week),
            }
            if summary:
                entry["reading_minutes"] = round(summary["reading_seconds"] / 60)
                entry["listening_minutes"] = round(summary["listening_seconds"] / 60)
                entry["speaking_minutes"] = round(summary["speaking_seconds"] / 60)
            out.append(entry)
        result: dict[str, Any] = {
            "week": {"start": start.strftime("%Y-%m-%d"), "range": week_range(start), "this_week": this_week},
            "languages": out,
        }
        if reader_note:
            result["read_and_listen"] = f"Time read, heard and spoken and the misses are missing: {reader_note}"
        return result

    @server.tool(annotations=READ)
    async def weekly_review(language: str | None = None, weeks_back: int = 1) -> dict[str, Any]:
        """A study week, as the app's weekly review shows it, in each language studied that week (most
        answers first) or just `language` (a code: pl, th, nb...). `weeks_back` 1 is the week just
        finished (Monday's study day to the next), 2 the one before, up to 52.

        Each language has: `learned` (cards whose interval first reached a week), `kept_percent` (review
        answers passed), `new` (new cards started), `reviews`, `days_studied`, `card_minutes` (every
        device's answers, from the review log); with Read & Listen, `reading_minutes`,
        `listening_minutes` and `speaking_minutes`; `missed_most` (the reasons given on Again, Forms
        practice, grammar drills, the journal and what Situations, Sentences, One-minute talk and Replying cards corrected, each under
        one name with its `sources`);
        `focus_options` (the missed themes with a drill, which set_week_focus takes); and `focus`, the
        focus chosen for this week (`week.this_week`), or null. Read-only."""
        return await gather(language, weeks_back)

    @server.tool(annotations=WRITE)
    async def set_week_focus(language: str, key: str | None) -> dict[str, Any]:
        """Sets a language's focus for this week, which Today's plan in the app offers the drill of first
        every day until the week ends, or with `key` null clears it. `key` is one of weekly_review's
        `focus_options` for the week just finished (a theme missed with a drill: Endings, a grammar
        point...). Ask the learner before choosing for them. It changes what's offered, never a
        card's schedule."""
        if key is not None:
            review = await gather(language, 1)
            options = next((lang["focus_options"] for lang in review["languages"] if lang["language"] == language), [])
            chosen = next((o for o in options if o["key"] == key), None)
            if chosen is None:
                names = ", ".join(f"{o['key']} ({o['label']})" for o in options) or "none: nothing missed last week has a drill"
                raise ToolError(f"{key} isn't one of this language's focus options. The options are {names}.")

        def save(col: Collection) -> dict[str, Any]:
            this_week = week_start(study_day_start(col), 0).strftime("%Y-%m-%d")
            focus = {"key": key, "label": chosen["label"], "week": this_week} if key is not None else None
            focuses = dict(col.get_config(WEEK_FOCUS_KEY, {}) or {})
            kept = with_focus(focuses.pop(language, None), focus, this_week)
            col.set_config(WEEK_FOCUS_KEY, {**focuses, language: kept} if kept else focuses)
            return {"focus": focus}

        return await cm.write(save)
