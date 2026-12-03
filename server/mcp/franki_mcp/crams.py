"""
Franki's crams (src/core/cram.ts): the plan for a day the learner will speak the language, a lesson or a trip say. A cram's
words are the notes tagged `cram::` then its id; the rest of it (its day, talking points, questions to ask, phrases, practice) is one
collection config value (`frankiCrams`, src/anki/crams.ts), a JSON object from a cram's id to the cram, which the app
writes and a sync carries. These tools read the crams and add to one what Claude can help plan: a talking point, questions
to ask and phrases. They follow the app's rules (`withThemes`, `withQuestion`, `addPhrases`), so what they save is
what the app would.

A sync sends the whole config of whichever side changed last, so an addition here can be overwritten when the phone has
changes of its own it hasn't synced: the tools say to open Franki and let it sync, which sends the phone's first.
Practice, the lesson's check marks and finishing stay the app's (a cram left unfinished finishes by itself three study days
after its day). Nothing here writes a card or grades one.
"""

from __future__ import annotations

import random
import string
import time
import unicodedata
from datetime import date, datetime, timedelta
from typing import Any

from anki.collection import Collection  # first: the anki package's modules import each other
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

from .collection import CollectionManager
from .tools import READ, WRITE, _text

CRAMS_KEY = "frankiCrams"  # CRAMS_KEY in src/anki/crams.ts
TAG_PREFIX = "cram::"  # CRAM_TAG_PREFIX in src/core/cram.ts
MAX_CHARS = 200  # LESSON_MAX_CHARS in src/core/cram.ts: the longest line an audio lesson takes
MAX_TITLE = 60  # cram_themes.MAX_TITLE on Read & Listen's server
MAX_SAYS = 6  # cram_themes.MAX_SAYS
MAX_EXPECTS = 4  # cram_themes.MAX_EXPECTS
MAX_ASKS = 4  # cram_themes.MAX_ASKS
MAX_PHRASES = 60  # MAX_PHRASES in src/core/cramPhrases.ts
MAX_QUESTION = 300
SYNC_NOTE = ("Franki reads this at its next sync. If the phone has changes it hasn't synced, open Franki first and let it sync, "
             "or its sync can replace this.")


def text_key(text: str) -> str:
    """A line as compared: one form of Unicode, spaces collapsed, ignoring case (`textKey` in src/core/cram.ts)."""
    return unicodedata.normalize("NFC", " ".join(text.split())).lower()


def _plain(text: Any) -> str:
    return " ".join(str(text or "").split())


def _stored(col: Collection) -> dict[str, Any]:
    raw = col.get_config(CRAMS_KEY, None)
    return raw if isinstance(raw, dict) else {}


def _is_cram(key: str, value: Any) -> bool:
    """An entry the app reads as a cram (`cramFromValue`): an object under its own id, with a name, a day and when it was made."""
    return isinstance(value, dict) and value.get("id") == key and all(isinstance(value.get(k), str) for k in ("name", "date", "createdAt"))


def crams_of(stored: dict[str, Any]) -> list[dict[str, Any]]:
    """The crams in the config value, oldest first."""
    return sorted((v for k, v in stored.items() if _is_cram(k, v)), key=lambda c: c["createdAt"])


def study_day(now: datetime, rollover: int) -> date:
    """The study day `now` is in: before the collection's "next day starts at" hour it is still the day before."""
    return (now - timedelta(hours=rollover)).date()


def status_of(cram: dict[str, Any], today: date) -> str:
    """finished, over (its day has passed and the lesson isn't checked off), today, or upcoming."""
    if cram.get("finishedAt"):
        return "finished"
    if cram["date"] < today.isoformat():
        return "over"
    return "today" if cram["date"] == today.isoformat() else "upcoming"


def find_cram(crams: list[dict[str, Any]], ref: str) -> dict[str, Any]:
    """A cram by its id, else by its name (ignoring case) among those not finished; says which to choose when it can't tell."""
    ref = _plain(ref)
    by_id = [c for c in crams if c["id"] == ref]
    if by_id:
        return by_id[0]
    named = [c for c in crams if not c.get("finishedAt") and c["name"].casefold() == ref.casefold()]
    if len(named) == 1:
        return named[0]
    if named:
        raise ToolError(f'More than one cram is called "{ref}": use its id ({", ".join(c["id"] for c in named)}).')
    open_ = [f'{c["name"]} ({c["id"]})' for c in crams if not c.get("finishedAt")]
    raise ToolError(f'No cram "{ref}". ' + (f"The open ones: {', '.join(open_)}." if open_ else "There are no open crams; the learner starts one in Franki."))


def free_title(title: str, taken: list[str]) -> str:
    """`title`, or with a number after it when the cram already has a talking point by that name (`freeTitle` in src/core/cramSay.ts)."""
    used = {t.lower() for t in taken}
    if title.lower() not in used:
        return title
    n = 2
    while f"{title} {n}".lower() in used:
        n += 1
    return f"{title} {n}"


def line_problem(raw: Any, what: str) -> tuple[dict[str, str] | None, str | None]:
    """A line as a cram keeps it ({text, english}), or what's wrong with it."""
    if not isinstance(raw, dict):
        return None, f"{what} is not an object with text and english."
    text, english = _plain(raw.get("text")), _plain(raw.get("english"))
    if not text or not english:
        return None, f"{what} needs both text (in the language) and english."
    if len(text) > MAX_CHARS or len(english) > MAX_CHARS:
        return None, f"{what} is longer than {MAX_CHARS} characters."
    return {"text": text, "english": english}, None


def talking_point(title: str, say: list[Any], they_may_ask: list[Any], you_ask: list[Any]) -> tuple[dict[str, Any] | None, list[str]]:
    """A talking point as the app keeps one (`talkOf`), or every problem with it."""
    problems: list[str] = []
    clean_title = _plain(title).strip("\"'").rstrip(".")
    if not clean_title or len(clean_title) > MAX_TITLE:
        problems.append(f"The title needs 1 to {MAX_TITLE} characters.")
    if len(say) > MAX_SAYS or len(they_may_ask) > MAX_EXPECTS or len(you_ask) > MAX_ASKS:
        problems.append(f"At most {MAX_SAYS} lines to say, {MAX_EXPECTS} questions they may ask and {MAX_ASKS} to ask.")
    says: list[dict[str, str]] = []
    for i, raw in enumerate(say):
        line, problem = line_problem(raw, f"say {i + 1}")
        if problem:
            problems.append(problem)
        elif line:
            says.append(line)
    expects: list[dict[str, Any]] = []
    for i, raw in enumerate(they_may_ask):
        pair = raw if isinstance(raw, dict) else {}
        q, qp = line_problem(pair.get("question"), f"they_may_ask {i + 1}'s question")
        a, ap = line_problem(pair.get("answer"), f"they_may_ask {i + 1}'s answer")
        problems.extend(p for p in (qp, ap) if p)
        if q and a:
            expects.append({"question": q, "answer": a})
    asks: list[dict[str, str]] = []
    for i, raw in enumerate(you_ask):
        line, problem = line_problem(raw, f"you_ask {i + 1}")
        if problem:
            problems.append(problem)
        elif line:
            asks.append(line)
    if not says and not expects and not asks:
        problems.append("Give at least one line: something to say, a question they may ask with an answer, or a question to ask.")
    if problems:
        return None, problems
    talk: dict[str, Any] = {"title": clean_title, "questions": asks}
    if expects:
        talk["expects"] = expects
    if says:
        talk["says"] = says
    return talk, []


def question_id() -> str:
    """A question's id as the app makes one: the time and a few random letters, in base 36 (`questionId` in CramQuestions.tsx)."""
    digits = string.digits + string.ascii_lowercase
    n, out = int(time.time() * 1000), ""
    while n:
        n, r = divmod(n, 36)
        out = digits[r] + out
    return out + "".join(random.choice(digits) for _ in range(4))


def _note_line(col: Collection, note: Any) -> dict[str, str]:
    keys = note.keys()
    entry = note["Entry"] if "Entry" in keys else note.fields[0]
    # An Omnilanguage note's Meaning; any other note's second field, as a two-sided card reads (Basic's Back).
    meaning = note["Meaning"] if "Meaning" in keys else note.fields[1] if len(note.fields) > 1 else ""
    return {"id": str(note.id), "entry": _text(col, entry), "meaning": _text(col, meaning)}


def pending_requests(cram: dict[str, Any], entries: list[str]) -> list[Any]:
    """The cards asked of Claude for the cram that aren't in it yet: one whose word a note of the cram now has is written
    (`pendingRequests` in src/core/cram.ts)."""
    have = {text_key(e) for e in entries}
    return [r for r in cram.get("requested") or [] if not (isinstance(r, dict) and text_key(str(r.get("text") or "")) in have)]


def summary(cram: dict[str, Any], today: date, words: int, being_written: int) -> dict[str, Any]:
    """What list_crams says of a cram."""
    return {
        "id": cram["id"], "name": cram["name"], "date": cram["date"], "status": status_of(cram, today),
        "language": cram.get("language"), "tag": f"{TAG_PREFIX}{cram['id']}", "words": words,
        "talking_points": [t.get("title") for t in cram.get("themes") or [] if isinstance(t, dict)],
        "questions": len(cram.get("questions") or []), "phrases": len(cram.get("phrases") or []),
        "being_written": being_written,
        "practiced_at": max((r.get("finishedAt", "") for r in cram.get("rounds") or [] if isinstance(r, dict)), default=None) or None,
    }


def register(server: MCPServer, cm: CollectionManager) -> None:
    """The cram tools: list_crams, get_cram, add_talking_point, add_cram_questions and add_cram_phrases."""

    def today(col: Collection) -> date:
        return study_day(datetime.now(), int(col.get_config("rollover", 4) or 4))

    def word_lines(col: Collection, cram: dict[str, Any]) -> list[dict[str, str]]:
        return [_note_line(col, col.get_note(nid)) for nid in col.find_notes(f'"tag:{TAG_PREFIX}{cram["id"]}"')]

    def listed(col: Collection, cram: dict[str, Any]) -> dict[str, Any]:
        words = word_lines(col, cram)
        return summary(cram, today(col), len(words), len(pending_requests(cram, [w["entry"] for w in words])))

    @server.tool(annotations=READ)
    async def list_crams(include_finished: bool = False) -> dict[str, Any]:
        """The learner's crams in Franki (a cram is the plan for a day the learner will speak the language, a lesson or a trip say), soonest first: each one's id,
        name, day, status (upcoming, today, over: its day passed and the lesson isn't checked off, finished), language, the tag its words
        carry, how many words, its talking points' titles, how many questions to ask and phrases, how many cards are being written
        for it and when it was last practiced. Finished ones only with include_finished (the newest ten; older ones are on the phone alone).
        get_cram has one in full."""
        def run(col: Collection) -> dict[str, Any]:
            day = today(col)
            crams = [c for c in crams_of(_stored(col)) if include_finished or not c.get("finishedAt")]
            crams.sort(key=lambda c: (bool(c.get("finishedAt")), c["date"]))
            return {"today": day.isoformat(), "crams": [listed(col, c) for c in crams]}
        return await cm.read(run)

    @server.tool(annotations=READ)
    async def get_cram(cram: str) -> dict[str, Any]:
        """One cram in full, by its id or name: its words (the notes with its tag, entry and meaning), its talking points (each with what the
        learner will `say`, the questions the other person may ask with an answer ready, and the questions to ask them, those asked in the lesson
        marked), its questions to ask about the language, its phrases (a sentence frame's marked with the frame), cards being written for it, words
        jotted down in the lesson, what the learner said they want to talk about (`said`) and practice so far."""
        def run(col: Collection) -> dict[str, Any]:
            c = find_cram(crams_of(_stored(col)), cram)
            words = word_lines(col, c)
            talks = [t for t in c.get("themes") or [] if isinstance(t, dict)]
            return {
                **listed(col, c),
                "words": words,
                "talking_points": [{
                    "title": t.get("title"), "say": t.get("says") or ([t["story"]] if t.get("story") else []),
                    "they_may_ask": t.get("expects") or [], "you_ask": t.get("questions") or [], "asked": t.get("asked") or [],
                } for t in talks],
                "questions_to_ask": [{"text": q.get("text"), "asked": bool(q.get("asked"))} for q in c.get("questions") or [] if isinstance(q, dict)],
                "phrases": c.get("phrases") or [], "being_written": pending_requests(c, [w["entry"] for w in words]),
                "jotted_in_lesson": c.get("captured") or [], "said": c.get("facts") or "",
                "practice_rounds": len(c.get("rounds") or []), "register": c.get("register"),
            }
        return await cm.read(run)

    def add(cram: str, change: Any) -> Any:
        """Runs `change(cram)` on the named cram and saves it; refuses a finished cram."""
        def save(col: Collection) -> dict[str, Any]:
            stored = _stored(col)
            c = find_cram(crams_of(stored), cram)
            if c.get("finishedAt"):
                raise ToolError(f'{c["name"]} is finished: start a new cram in Franki to plan the next lesson.')
            updated, out = change(dict(c))
            col.set_config(CRAMS_KEY, {**stored, c["id"]: updated})
            return {"cram": c["id"], **out, "next": SYNC_NOTE}
        return save

    @server.tool(annotations=WRITE)
    async def add_talking_point(cram: str, title: str, say: list[dict[str, Any]] | None = None, they_may_ask: list[dict[str, Any]] | None = None,
                                you_ask: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        """Adds a talking point to a cram (by its id or name), the way Franki's planning writes one: a short English title (2 to 6 words),
        `say`: what the learner will say, one line each in the first person ({text in the language, english}, at most 6), `they_may_ask`: the
        other person's likely questions each with an answer ready ({question: {text, english}, answer: {text, english}}, at most 4), and `you_ask`:
        questions the learner asks the other person about their own life or views ({text, english}, at most 4). Write the lines in the
        language's own script, the way a person talks, from words the learner knows (get_cram lists the cram's; check_words checks others),
        each answer must answer its question ("how was it?" gets how it was, not a restatement like "I just met them"), and never invent facts about their life: ask them first. A title the cram already has gets a number. Its words aren't tagged here:
        add the cram's tag to the notes it uses with manage_tags. Nothing is saved if a line is wrong; the error says what to fix."""
        talk, problems = talking_point(title, say or [], they_may_ask or [], you_ask or [])
        if problems or not talk:
            raise ToolError("Nothing was saved. " + " ".join(problems))

        def change(c: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
            themes = [t for t in c.get("themes") or [] if isinstance(t, dict)]
            kept = {**talk, "title": free_title(talk["title"], [str(t.get("title", "")) for t in themes])}
            return {**c, "themes": [*themes, kept]}, {"talking_point": kept}

        return await cm.write(add(cram, change))

    @server.tool(annotations=WRITE)
    async def add_cram_questions(cram: str, questions: list[str]) -> dict[str, Any]:
        """Adds questions to ask to a cram (by its id or name): things to ask about the language itself, like how to say something
        or a grammar point, in English or the language. (A talking point's questions to ask are conversation; add those with
        add_talking_point.) One the cram already has, ignoring case and spacing, is left out and said so. Lesson mode checks them off."""
        texts = [_plain(q) for q in questions if _plain(q)]
        if not texts:
            raise ToolError("Give at least one question.")
        if any(len(t) > MAX_QUESTION for t in texts):
            raise ToolError(f"Nothing was saved. Keep each question under {MAX_QUESTION} characters.")

        def change(c: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
            have = [q for q in c.get("questions") or [] if isinstance(q, dict)]
            keys = {text_key(str(q.get("text", ""))) for q in have}
            added, already = [], []
            for t in texts:
                if text_key(t) in keys:
                    already.append(t)
                    continue
                keys.add(text_key(t))
                added.append({"id": question_id(), "text": t})
            return {**c, "questions": [*have, *added]}, {"added": [q["text"] for q in added], "already_there": already}

        return await cm.write(add(cram, change))

    @server.tool(annotations=WRITE)
    async def add_cram_phrases(cram: str, phrases: list[dict[str, Any]]) -> dict[str, Any]:
        """Adds phrases to a cram (by its id or name): lines to practice for the day that stay on the cram and are never cards
        ({text in the language's script, english, reading: its romanization where the language has one}). Franki practices them in
        rounds, puts them in Listen's audio lesson and Rehearse, and checks them off in the lesson. One already there (by its text) is
        left out, and a cram holds at most 60; the result says what became of each."""
        clean: list[dict[str, str]] = []
        problems: list[str] = []
        for i, raw in enumerate(phrases):
            line, problem = line_problem(raw, f"Phrase {i + 1}")
            if problem:
                problems.append(problem)
            elif line:
                reading = _plain(raw.get("reading")) if isinstance(raw, dict) else ""
                clean.append({**line, **({"reading": reading} if reading else {})})
        if problems or not clean:
            raise ToolError("Nothing was saved. " + (" ".join(problems) or "Give at least one phrase."))

        def change(c: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
            have = [p for p in c.get("phrases") or [] if isinstance(p, dict)]
            keys = {text_key(str(p.get("text", ""))) for p in have}
            nxt = list(have)
            added, already, full = [], [], []
            for p in clean:
                if text_key(p["text"]) in keys:
                    already.append(p["text"])
                elif len(nxt) >= MAX_PHRASES:
                    full.append(p["text"])
                else:
                    keys.add(text_key(p["text"]))
                    nxt.append(p)
                    added.append(p["text"])
            return {**c, "phrases": nxt}, {"added": added, "already_there": already, "did_not_fit": full}

        return await cm.write(add(cram, change))
