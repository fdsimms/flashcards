"""Copies of the conversations in Situations, for Claude to check (docs/read-and-listen/architecture.md,
Situations, "Copies on the server").

A conversation lives on the phone, and a turn leaves nothing here but what it corrected. So how Claude
did (a wrong correction, a mistake it missed, everyone at the bar starting the same way) could only be
seen in a screenshot. The app sends each one it keeps in Past conversations, once it has its feedback,
unless that's turned off in its settings: the owner's choice, 2 January 2027, over a button that shares
one as a file. They're read by the MCP's audit of them and by nothing else here: nothing a learner said
in one reaches a prompt, a count or a card from this table.

A copy is the app's own account of the conversation (src/reader/conversationCopies.ts), kept as it
came: what Claude was told of who was there (`told`), each line with its English, and the feedback."""

import asyncio
import json
import sqlite3
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any

from franki_reader.languages import Code

# How long one stays: the owner's choice, 2 January 2027, as only the most recent ones are worth checking
# ("the conversations don't need to be saved forever"), over the year it was first written with. The app
# says it, and sends none older (`COPY_DAYS`, conversationCopies.ts), so change both.
KEPT = timedelta(days=30)
# The longest a copy can be, as JSON: several times what the longest evening at the bar comes to.
MAX_COPY = 1_000_000


def _utc(at: datetime) -> datetime:
    """Naive UTC, as every stored time is."""
    return at.astimezone(UTC).replace(tzinfo=None) if at.tzinfo else at


def keep(
    conn: sqlite3.Connection,
    copy_id: str,
    language: Code,
    at: datetime,
    title: str,
    copy: dict[str, Any],
    now: datetime,
) -> None:
    """Keeps a conversation under the phone's own id for it, in place of what was there: one sent
    twice is one, and a line said to be no mistake since sends it again."""
    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO conversations (id, language, at, title, copy) VALUES (?, ?, ?, ?, ?)",
            (copy_id, language, _utc(at).isoformat(), title, json.dumps(copy, ensure_ascii=False)),
        )
    sweep(conn, now)


def sweep(conn: sqlite3.Connection, now: datetime) -> None:
    """Deletes the ones past `KEPT`."""
    with conn:
        conn.execute("DELETE FROM conversations WHERE at < ?", ((now - KEPT).isoformat(),))


async def sweep_every(
    conn: sqlite3.Connection, clock: Callable[[], datetime], seconds: float
) -> None:
    """A sweep now and then every `seconds`, until cancelled (the server stopping), so the last ones go
    on time when nothing new comes."""
    while True:
        sweep(conn, clock())
        await asyncio.sleep(seconds)


def remove(conn: sqlite3.Connection, copy_id: str) -> None:
    with conn:
        conn.execute("DELETE FROM conversations WHERE id = ?", (copy_id,))


def remove_all(conn: sqlite3.Connection) -> None:
    with conn:
        conn.execute("DELETE FROM conversations")


def _first(copy: dict[str, Any]) -> dict[str, Any]:
    """Their first line, to see at a glance whether everyone starts the same way."""
    lines = copy.get("lines")
    for line in lines if isinstance(lines, list) else []:
        if isinstance(line, dict) and line.get("speaker") != "you":
            return {"first_line": line.get("text", ""), "first_english": line.get("english", "")}
    return {"first_line": "", "first_english": ""}


def listed(
    conn: sqlite3.Connection,
    now: datetime,
    *,
    language: str | None = None,
    days: int | None = None,
    limit: int = 50,
) -> list[dict[str, Any]]:
    """The conversations, newest first, each with how it began."""
    rows = conn.execute(
        """SELECT id, language, at, title, copy FROM conversations
           WHERE (? IS NULL OR language = ?) AND (? IS NULL OR at >= ?) ORDER BY at DESC LIMIT ?""",
        (
            language,
            language,
            days,
            (now - timedelta(days=days)).isoformat() if days is not None else None,
            limit,
        ),
    )
    out = []
    for copy_id, lang, at, title, raw in rows:
        copy = json.loads(raw)
        out.append(
            {
                "id": copy_id,
                "language": lang,
                "at": at + "+00:00",
                "title": title,
                "lines": len(copy.get("lines") or ()),
                **_first(copy),
            }
        )
    return out


def one(conn: sqlite3.Connection, copy_id: str) -> dict[str, Any] | None:
    """A conversation in full, as the app sent it."""
    row = conn.execute(
        "SELECT language, at, title, copy FROM conversations WHERE id = ?", (copy_id,)
    ).fetchone()
    if row is None:
        return None
    return {
        "id": copy_id,
        "language": row[0],
        "at": row[1] + "+00:00",
        "title": row[2],
        **json.loads(row[3]),
    }
