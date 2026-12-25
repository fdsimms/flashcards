"""
Franki's crams (src/core/cram.ts): the plan for a day the learner will speak the language, a lesson or a trip say. A cram's
words are the notes tagged `cram::` then its id; the rest of it (its day, talking points, questions to ask, phrases, practice) is one
collection config value (`frankiCrams`, src/anki/crams.ts), a JSON object from a cram's id to the cram, which the app
writes and a sync carries. These tools read the crams and add to one what Claude can help plan: a talking point, questions
to ask and phrases. They follow the app's rules (`withThemes`, `withQuestion`, `addPhrases`), so what they save is
what the app would.

A sync sends the whole config of whichever side changed last, so an addition here can be overwritten when the phone has
changes of its own it hasn't synced: the tools say to open Franki and let it sync, which sends the phone's first.
During the lesson, take_lesson_notes keeps what the learner says from a laptop on the call: words jotted down, lines said and
questions asked (the same check marks lesson mode makes) and notes in their own words. Practice and finishing stay the app's (a
cram left unfinished finishes by itself three study days after its day, with what was checked off). Nothing here writes a card
or grades one.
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
from .speaker import speaker_note, stored_speaker
from .strict import stray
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
MAX_NOTES = 4000  # the most a cram's lesson notes hold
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


def cram_lines(cram: dict[str, Any]) -> list[dict[str, Any]]:
    """Every line of a cram as Franki practices and checks them off (`cramLines` in src/core/cram.ts): each talking point's lines
    to say, answers and questions to ask, then the phrases, each with its round id; a line with no text or English is left out, and
    the same text twice is one line."""
    out: list[dict[str, Any]] = []
    seen: set[str] = set()

    def add(kind: str, line: Any, talk: str | None, rid: str | None = None) -> None:
        if not isinstance(line, dict):
            return
        text, english = str(line.get("text") or ""), str(line.get("english") or "")
        lid = rid or f"line:{text_key(text)}"
        if not text.strip() or not english.strip() or lid in seen:
            return
        seen.add(lid)
        out.append({"id": lid, "kind": kind, "text": text, "english": english, "talk": talk})

    for t in cram.get("themes") or []:
        if not isinstance(t, dict):
            continue
        title = t.get("title")
        says = t.get("says") or ([t["story"]] if t.get("story") else [])
        for line in says:
            add("say", line, title)
        for e in t.get("expects") or []:
            if isinstance(e, dict):
                add("answer", e.get("answer"), title)
        for q in t.get("questions") or []:
            add("ask", q, title)
    for p in cram.get("phrases") or []:
        if isinstance(p, dict):
            add("phrase", p, None, f"phrase:{text_key(str(p.get('text') or ''))}")
    return out


def line_said(cram: dict[str, Any], line: dict[str, Any]) -> bool:
    """Whether a line was checked off as said (`lineSaid`): a question in its talk's `asked`, a phrase in `usedPhrases`, the rest in `saidLines`."""
    if line["kind"] == "ask":
        talk = next((t for t in cram.get("themes") or [] if isinstance(t, dict) and t.get("title") == line["talk"]), None)
        return any(text_key(str(a)) == text_key(line["text"]) for a in (talk or {}).get("asked") or [])
    if line["kind"] == "phrase":
        return text_key(line["text"]) in (cram.get("usedPhrases") or [])
    return line["id"] in (cram.get("saidLines") or [])


def with_line_said(cram: dict[str, Any], line: dict[str, Any]) -> dict[str, Any]:
    """The cram with a line checked off as said where Franki reads it (`withLineSaid`); one already checked off is left as it is."""
    if line_said(cram, line):
        return cram
    if line["kind"] == "ask":
        themes = [{**t, "asked": [*(t.get("asked") or []), line["text"]]} if isinstance(t, dict) and t.get("title") == line["talk"] else t
                  for t in cram.get("themes") or []]
        return {**cram, "themes": themes}
    if line["kind"] == "phrase":
        return {**cram, "usedPhrases": [*(cram.get("usedPhrases") or []), text_key(line["text"])]}
    return {**cram, "saidLines": [*(cram.get("saidLines") or []), line["id"]]}


def find_line(lines: list[dict[str, Any]], ref: str) -> dict[str, Any] | None:
    """The line a reference names: its text in the language or its English, ignoring case and spacing."""
    key = text_key(ref)
    return next((l for l in lines if text_key(l["text"]) == key), None) or next((l for l in lines if text_key(l["english"]) == key), None)


def line_problem(raw: Any, what: str, takes: tuple[str, ...] = ("text", "english")) -> tuple[dict[str, str] | None, str | None]:
    """A line as a cram keeps it ({text, english}), or what's wrong with it. `takes` is every key it may have."""
    if not isinstance(raw, dict):
        return None, f"{what} is not an object with text and english."
    if unknown := stray(raw, takes, what):
        return None, unknown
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
        if unknown := stray(pair, ("question", "answer"), f"they_may_ask {i + 1}"):
            problems.append(unknown)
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


def question_id(taken: set[str]) -> str:
    """A question's id as the app makes one: the time and a few random letters, in base 36 (`questionId` in CramQuestions.tsx).
    Questions added together can share a time, so one in `taken` is drawn again."""
    digits = string.digits + string.ascii_lowercase
    n, out = int(time.time() * 1000), ""
    while n:
        n, r = divmod(n, 36)
        out = digits[r] + out
    while True:
        made = out + "".join(random.choice(digits) for _ in range(4))
        if made not in taken:
            return made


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
        return study_day(datetime.now(), int(col.get_config("rollover", 4)))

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
        get_cram has one in full.
        A cram's words are the notes with its tag: `cram::`, its name in lowercase words joined by hyphens, then its date
        (`cram::thai-lesson-2026-11-20`). To add words, add its tag to their notes (update_notes add_tags, or manage_tags), only for notes in the
        cram's language and never for skill cards (tag `skill`). find_notes "tag:cram::*" lists the words of every cram."""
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
        marked), its questions to ask about the language, its phrases (a sentence frame's marked with the frame; one with `youSaid` is a line the learner
        got wrong in Situations: `text` is it said right, `youSaid` what they said), cards being written for it, words
        jotted down in the lesson, the lines checked off as said there (`lines_said`) and its notes (`lesson_notes`), what the learner said they
        want to talk about (`said`), what was picked up at the lesson before and brought in when it was started (`from_last_lesson`:
        the words jotted there and its notes; build on it) and practice so far. Where the language's words change with who is speaking
        (Polish byłem or byłam, Thai ครับ or ค่ะ), `learner` says which forms the learner's own lines take: follow it in add_talking_point
        and add_cram_phrases."""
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
                "lines_said": [l["text"] for l in cram_lines(c) if line_said(c, l)], "lesson_notes": c.get("lessonNotes") or "",
                "from_last_lesson": c.get("lastLesson") if isinstance(c.get("lastLesson"), dict) else None,
                "practice_rounds": len(c.get("rounds") or []), "register": c.get("register"),
                **({"learner": note} if (note := speaker_note(str(c.get("language") or ""), stored_speaker(col))) else {}),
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
        `say`: what the learner will say, one line each in the first person ({text in the language, english}, at most 6; in the forms get_cram's
        `learner` names), `they_may_ask`: the
        other person's likely questions each with an answer ready ({question: {text, english}, answer: {text, english}}, at most 4), and `you_ask`:
        questions the learner asks the other person about their own life or views ({text, english}, at most 4). Write the lines in the
        language's own script, the way a person talks, from words the learner knows (get_cram lists the cram's; check_words checks others),
        each answer must answer its question ("how was it?" gets how it was, not a restatement like "I just met them"), and never invent facts about their life: ask them first. A title the cram already has gets a number. Franki practices a cram
        with talking points by its lines, and tags the words its lines use that aren't known yet only when the cram's page is next opened
        on the phone, so until then they get no review before the day: tell the learner to open it there. Nothing is saved if a line is wrong; the error says what to fix."""
        talk, problems = talking_point(title, say or [], they_may_ask or [], you_ask or [])
        if problems or not talk:
            raise ToolError("Nothing was saved. " + " ".join(problems))

        def change(c: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
            themes = [t for t in c.get("themes") or [] if isinstance(t, dict)]
            kept = {**talk, "title": free_title(talk["title"], [str(t.get("title", "")) for t in themes])}
            return {**c, "themes": [*themes, kept]}, {"talking_point": kept}

        return await cm.write(add(cram, change))

    @server.tool(annotations=WRITE)
    async def take_lesson_notes(cram: str, jotted: list[str] | None = None, lines_said: list[str] | None = None,
                                questions_asked: list[str] | None = None, notes: str | None = None) -> dict[str, Any]:
        """Keeps notes on a cram's lesson (by its id or name) while it happens or just after, for a learner taking notes on a laptop during
        the call; call it as often as they like, with whatever they mention. `jotted`: words or phrases that came up, as written (in the
        language, or English for one to look up), which Franki offers to make cards from. `lines_said`: lines of the cram they got to say,
        by their text or their English (get_cram lists them: say, they_may_ask's answers, you_ask, phrases); a question they asked from
        you_ask counts too. `questions_asked`: the cram's questions about the language (questions_to_ask) that got asked, by their text.
        `notes`: anything else in their words (a correction, what the tutor explained), added after the notes already there. These are the
        check marks Franki's lesson mode makes, and Finish there (or finishing by itself) reads them: lines not said go into the next cram.
        A line or question it can't find is listed, with nothing else left unsaved. While notes are taken here, don't check things off in
        Franki's lesson mode too: a sync keeps whichever side changed last. A finished cram is refused."""
        jots = [_plain(j) for j in jotted or [] if _plain(j)]
        refs = [_plain(r) for r in lines_said or [] if _plain(r)]
        asked = [_plain(q) for q in questions_asked or [] if _plain(q)]
        note = (notes or "").strip()
        if not jots and not refs and not asked and not note:
            raise ToolError("Give something to keep: jotted, lines_said, questions_asked or notes.")
        if any(len(j) > MAX_CHARS for j in jots):
            raise ToolError(f"Nothing was saved. Keep each jotted word or phrase under {MAX_CHARS} characters, and put longer notes in notes.")

        def change(c: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
            out: dict[str, Any] = {}
            have = [str(x) for x in c.get("captured") or []]
            keys = {text_key(x) for x in have}
            added = []
            for j in jots:
                if text_key(j) not in keys:
                    keys.add(text_key(j))
                    added.append(j)
            c = {**c, "captured": [*have, *added]} if added else c
            if jots:
                out["jotted"] = added
                out["already_jotted"] = [j for j in jots if j not in added]
            lines = cram_lines(c)
            marked, missing = [], []
            for ref in refs:
                line = find_line(lines, ref)
                if line:
                    c = with_line_said(c, line)
                    marked.append(line["text"])
                else:
                    missing.append(ref)
            if refs:
                out["lines_said"] = marked
                if missing:
                    out["lines_not_found"] = missing
                    out["the_cram_lines"] = [{"text": l["text"], "english": l["english"]} for l in lines]
            if asked:
                qs = [dict(q) for q in c.get("questions") or [] if isinstance(q, dict)]
                found, not_found = [], []
                for ref in asked:
                    q = next((q for q in qs if text_key(str(q.get("text", ""))) == text_key(ref)), None)
                    (found if q else not_found).append(ref)
                    if q:
                        q["asked"] = True
                c = {**c, "questions": qs} if found else c
                out["questions_asked"] = found
                if not_found:
                    out["questions_not_found"] = not_found
            if note:
                kept = "\n".join(x for x in (str(c.get("lessonNotes") or "").strip(), note) if x)
                if len(kept) > MAX_NOTES:
                    raise ToolError(f"Nothing was saved. A cram's lesson notes hold {MAX_NOTES} characters; these would be {len(kept)}.")
                c = {**c, "lessonNotes": kept}
                out["lesson_notes"] = kept
            return c, out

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
            ids = {str(q.get("id", "")) for q in have}
            added, already = [], []
            for t in texts:
                if text_key(t) in keys:
                    already.append(t)
                    continue
                keys.add(text_key(t))
                added.append({"id": question_id(ids), "text": t})
                ids.add(added[-1]["id"])
            return {**c, "questions": [*have, *added]}, {"added": [q["text"] for q in added], "already_there": already}

        return await cm.write(add(cram, change))

    @server.tool(annotations=WRITE)
    async def add_cram_phrases(cram: str, phrases: list[dict[str, Any]]) -> dict[str, Any]:
        """Adds phrases to a cram (by its id or name): lines to practice for the day that stay on the cram and are never cards
        ({text in the language's script, english, reading: its romanization where the language has one}; one the learner says about
        themselves in the forms get_cram's `learner` names). Franki practices them in
        rounds, puts them in Listen's audio lesson and Rehearse, and checks them off in the lesson. One already there (by its text) is
        left out, and a cram holds at most 60; the result says what became of each."""
        clean: list[dict[str, str]] = []
        problems: list[str] = []
        for i, raw in enumerate(phrases):
            line, problem = line_problem(raw, f"Phrase {i + 1}", ("text", "english", "reading"))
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
