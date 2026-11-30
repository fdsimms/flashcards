"""
duolingo_words: the words the user has learned in their current Duolingo course, sorted into the ones
worth a note, the uncommon ones left out, and the ones the collection already has.

Duolingo has no public API. This calls the private one its own website uses for Practice hub, Words
(`learned-lexemes`), the call every working unofficial client moved to when `vocabulary/overview`
went in March 2024. It's signed in with the `jwt_token` cookie from a logged-in browser
(DUOLINGO_JWT in server/.env), whose `sub` is the user's id. The request and answer shapes come from
those clients (udondan/duolingo, jlopez/owlcatraz, 6a67/duolingo-vocab-cfworker), not from a live
call made while writing this, so a refusal says plainly that the shape may have changed.

Only the course that's active on the account is read: reading another means switching the account's
course, and this never writes to Duolingo. It writes nothing to the collection either: Claude shows
the user the list and adds the notes they agree to with add_notes, under the house style.

What's common is Read & Listen's ranking (`/api/ranks`, its 10,000 most common words a language,
the same one order_new_by_frequency and the tiers use), so this and the rest of the app agree.
What's already known is check_words' matching (`known_words.language_index`).
"""

from __future__ import annotations

import base64
import binascii
import json
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

import httpx
from anki.collection import Collection  # first: the anki package's modules import each other
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations

from . import omnilanguage
from .collection import CollectionManager
from .frequency import entry_ranks
from .known_words import language_index
from .pronunciation import LANGUAGE_CODES
from .reader import ReaderClient

# Reads the user's Duolingo account (outside this server), writes nothing anywhere.
READ = ToolAnnotations(readOnlyHint=True, openWorldHint=True)

BASE = "https://www.duolingo.com/2017-06-30"
PAGE = 500
MAX_PAGES = 40  # 20,000 words: more than any course teaches, so a pagination loop can't run forever
DEFAULT_TOP = 5000
LIST_SIZE = 10000  # Read & Listen's lists hold each language's 10,000 most common words
# The unofficial clients all send a browser's User-Agent; one without it hasn't been confirmed to work.
USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15"
SOURCE_TAG = omnilanguage.source_tag("Duolingo")

# Omnilanguage's language by Read & Listen's code (pronunciation.py's map, turned around).
LANGUAGE_BY_CODE = {code: name for name, code in LANGUAGE_CODES.items() if name in omnilanguage.LANGUAGES}
# Duolingo's course codes that differ from Read & Listen's.
DUOLINGO_CODES = {"no": "nb"}

NO_TOKEN = (
    "Duolingo isn't connected to the MCP. Sign in at duolingo.com in a browser, copy the jwt_token "
    "cookie (the browser's developer tools, Application or Storage, Cookies), put it in server/.env as "
    "DUOLINGO_JWT, then restart the MCP (docker compose up -d mcp)."
)
SHAPE_CHANGED = (
    "Duolingo's answer wasn't in the shape this tool reads ({what}). Its private API may have changed; "
    "server/mcp/franki_mcp/duolingo.py needs updating."
)


def user_id(token: str) -> int:
    """The Duolingo user id a jwt_token is for: its payload's `sub`."""
    parts = token.split(".")
    if len(parts) != 3:
        raise ToolError("DUOLINGO_JWT isn't a jwt_token (three parts separated by dots). Copy the cookie's value again.")
    try:
        payload = json.loads(base64.urlsafe_b64decode(parts[1] + "=" * (-len(parts[1]) % 4)))
        return int(payload["sub"])
    except (binascii.Error, ValueError, KeyError, TypeError) as e:
        raise ToolError("DUOLINGO_JWT has no Duolingo user id in it. Copy the jwt_token cookie's value again.") from e


def clean_token(raw: str) -> str:
    """The token as pasted, without a `jwt_token=` in front, quotes or spaces."""
    token = raw.strip().strip('"').strip("'")
    return token.removeprefix("jwt_token=")


def progressed_skills(course: Mapping[str, Any]) -> list[dict[str, Any]]:
    """The body's `progressedSkills`: every skill of the course with a level or lesson finished.
    `skills` is a list of rows of skills; Duolingo calls finished lessons `finishedSessions` here."""
    out = []
    for row in course.get("skills") or []:
        for skill in row if isinstance(row, list) else [row]:
            levels, lessons = skill.get("finishedLevels") or 0, skill.get("finishedLessons") or 0
            if skill.get("id") and (levels > 0 or lessons > 0):
                out.append({"finishedLevels": levels, "finishedSessions": lessons, "skillId": {"id": skill["id"]}})
    return out


@dataclass(frozen=True)
class Course:
    learning: str  # Duolingo's code for the language learned
    base: str  # the language it's taught from, which the translations are in
    title: str
    words: list[dict[str, Any]]  # {"text", "translations"}, as learned, each text once


class DuolingoClient:
    """Duolingo's private API, signed in as the user, saying plainly the errors a caller can fix."""

    def __init__(self, token: str | None, http: httpx.AsyncClient | None = None):
        self.token = clean_token(token) if token else None
        self.http = http or httpx.AsyncClient(timeout=30)

    async def send(self, method: str, url: str, **kwargs: Any) -> Any:
        if not self.token:
            raise ToolError(NO_TOKEN)
        headers = {"Authorization": f"Bearer {self.token}", "Accept": "application/json", "User-Agent": USER_AGENT}
        try:
            r = await self.http.request(method, url, headers=headers, **kwargs)
        except httpx.HTTPError as e:
            raise ToolError(f"Couldn't reach Duolingo ({e.__class__.__name__}). Try again in a few minutes.") from e
        if r.status_code == 401:
            raise ToolError(
                "Duolingo refused the token in DUOLINGO_JWT. It stops working when the Duolingo password changes. "
                "Copy the jwt_token cookie again, put it in server/.env, and restart the MCP."
            )
        if r.status_code in (403, 429):
            raise ToolError(
                f"Duolingo refused the request ({r.status_code}). It does this when it takes the requests for a "
                "script, or when there were too many. Try again later."
            )
        if r.status_code != 200:
            raise ToolError(f"Duolingo answered {r.status_code}. " + SHAPE_CHANGED.format(what=f"HTTP {r.status_code}"))
        try:
            return r.json()
        except ValueError as e:
            raise ToolError(SHAPE_CHANGED.format(what="not JSON")) from e

    async def current_course(self) -> Course:
        if not self.token:
            raise ToolError(NO_TOKEN)
        uid = user_id(self.token)
        user = await self.send("GET", f"{BASE}/users/{uid}", params={"fields": "currentCourse"})
        course = user.get("currentCourse") if isinstance(user, dict) else None
        if not isinstance(course, dict) or not course.get("learningLanguage") or not course.get("fromLanguage"):
            raise ToolError(SHAPE_CHANGED.format(what="no currentCourse with learningLanguage and fromLanguage"))
        learning, base = course["learningLanguage"], course["fromLanguage"]
        body = {"lastTotalLexemeCount": 0, "progressedSkills": progressed_skills(course)}
        url = f"{BASE}/users/{uid}/courses/{learning}/{base}/learned-lexemes"
        words: dict[str, dict[str, Any]] = {}
        start: int | None = 0
        for _ in range(MAX_PAGES):
            if start is None:
                break
            page = await self.send("POST", url, params={"limit": PAGE, "sortBy": "LEARNED_DATE", "startIndex": start}, json=body)
            if not isinstance(page, dict) or not isinstance(page.get("learnedLexemes"), list):
                raise ToolError(SHAPE_CHANGED.format(what="no learnedLexemes list"))
            for lexeme in page["learnedLexemes"]:
                text = str(lexeme.get("text") or "").strip()
                if text and text not in words:
                    words[text] = {"text": text, "translations": [str(t) for t in lexeme.get("translations") or []]}
            start = (page.get("pagination") or {}).get("nextStartIndex")
        return Course(learning, base, str(course.get("title") or learning), list(words.values()))


def sort_words(
    words: list[dict[str, Any]], ranks: Mapping[str, int | None], phrases: set[str], known: Mapping[str, list[dict[str, Any]]],
    near: Mapping[str, list[str]], top: int,
) -> dict[str, list[dict[str, Any]]]:
    """Each learned word in one of three lists: `to_add` (common enough, or a phrase, which the
    lists don't rank, and not in the collection), `left_out` (past `top`, or not on the list at
    all), and `already_have` (a note's Entry or one of its listed forms). Common words come first,
    most common first, then phrases."""
    to_add, left_out, have = [], [], []
    for w in words:
        text = w["text"]
        rank = ranks.get(text)
        if known.get(text):
            have.append({"word": text, "notes": known[text]})
            continue
        row = {"word": text, "translations": w["translations"], "rank": rank}
        if near.get(text):
            row["see"] = near[text]
        if rank is not None and rank <= top:
            to_add.append(row)
        elif rank is None and text in phrases:
            to_add.append({**row, "phrase": True})
        else:
            left_out.append(row)
    to_add.sort(key=lambda r: (r["rank"] is None, r["rank"] or 0))
    left_out.sort(key=lambda r: (r["rank"] is None, r["rank"] or 0))
    return {"to_add": to_add, "left_out": left_out, "already_have": have}


def register(server: MCPServer, cm: CollectionManager, client: ReaderClient, duolingo: DuolingoClient) -> None:
    @server.tool(annotations=READ)
    async def duolingo_words(top: int = DEFAULT_TOP, deck: str | None = None) -> dict[str, Any]:
        """The words the user has learned in their current Duolingo course, sorted for adding as notes:
        - `to_add`: words among the language's `top` most common (default 5,000, of Read & Listen's
          10,000-word list), most common first, then phrases (the list doesn't rank phrases, so a
          phrase Duolingo taught comes in), none of them in the collection yet.
        - `left_out`: the uncommon ones, past `top` or not on the list at all (the course's "the bear
          drinks beer" words). Show these too: the user may want some back.
        - `already_have`: words a note's Entry or listed forms already match (check_words' matching),
          with the note. `see` on a word to add names a note that's close (an aspect partner, a
          spelling without ё or tone marks, a phrase with it): check it before adding a duplicate.
        Each word has Duolingo's `translations` (into the course's base language, `course.from`) and
        its `rank` (1 is the most common). `deck` limits the already-have check to one deck.
        Only the course that's active on the account can be read: to import another, the user
        switches to it in Duolingo first. This changes nothing, on Duolingo or in the collection.
        Then: show the user the counts, the words to add and the ones left out, and agree on the list
        and the deck. Write the notes with add_notes, after reading note_guide for the language,
        tagged `source::duolingo`. Duolingo's translations are a starting point for Meaning, not the
        Meaning itself: it follows note_guide. They come in as new cards: Duolingo's progress is
        never a rating. Needs DUOLINGO_JWT in server/.env and Read & Listen running (it holds the
        word lists)."""
        if not 1 <= top <= LIST_SIZE:
            raise ToolError(f"`top` is a place in the {LIST_SIZE:,}-word list: from 1 to {LIST_SIZE}.")
        course = await duolingo.current_course()
        code = DUOLINGO_CODES.get(course.learning, course.learning)
        language = LANGUAGE_BY_CODE.get(code)
        if not language:
            raise ToolError(
                f'The current Duolingo course is {course.title} ("{course.learning}"), which the Omnilanguage '
                f"notes don't cover. One of: {', '.join(sorted(LANGUAGE_BY_CODE.values()))}."
            )
        if not course.words:
            raise ToolError(
                f"Duolingo lists no learned words for {course.title}. If the course has words learned, its "
                "private API may have changed; server/mcp/franki_mcp/duolingo.py needs updating."
            )
        texts = [w["text"] for w in course.words]
        ranks, phrases = await entry_ranks(client, code, texts)

        def look_up(col: Collection) -> tuple[dict[str, list[dict[str, Any]]], dict[str, list[str]]]:
            index, _ = language_index(col, language, deck, tool="duolingo_words")
            known: dict[str, list[dict[str, Any]]] = {}
            near: dict[str, list[str]] = {}
            for text in texts:
                for nid, kind in index.look_up(text, language):
                    entry = omnilanguage.plain(col.get_note(nid)["Entry"])
                    if kind in ("entry", "form"):
                        known.setdefault(text, []).append({"note_id": nid, "entry": entry, "matched": kind})
                    else:
                        near.setdefault(text, []).append(f"{entry} ({kind})")
            return known, near

        known, near = await cm.read(look_up)
        lists = sort_words(course.words, ranks, phrases, known, near, top)
        return {
            "course": {"title": course.title, "language": language, "code": code, "from": course.base},
            "learned": len(course.words),
            "counts": {k: len(v) for k, v in lists.items()},
            "top": top,
            "tag": SOURCE_TAG,
            **lists,
        }

