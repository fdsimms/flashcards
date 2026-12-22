"""Ids that are never given out twice, for the tables whose rows can be deleted.

SQLite gives a plain `INTEGER PRIMARY KEY` the highest id there plus one, so deleting the newest row
frees its id for the next. Work still running for the deleted row (Claude filling in a queued word,
a lesson being made) would then write its result onto the new one, and the phone would take the new
one for the row it had already dealt with. `next_id` counts on from the highest id ever given.

A table with rows that can be deleted takes its ids from here: `tests/test_ids.py` fails on one that
doesn't."""

import sqlite3
from typing import Literal

Table = Literal["note_queue", "lessons", "books", "journal_entries", "grammar_topics"]
TABLES: tuple[Table, ...] = ("note_queue", "lessons", "books", "journal_entries", "grammar_topics")

# How far past the ids still there a database from before 22 December 2026 starts counting: what was
# deleted from it isn't known, so its ids can't be either.
_SKIPPED = 1000


def start_counting(conn: sqlite3.Connection, existed: set[str]) -> None:
    """Makes each table's count, once, when the database is opened. `existed` is the tables that were
    there before the schema ran: those may have given out ids since deleted."""
    with conn:
        for table in TABLES:
            if conn.execute("SELECT 1 FROM last_ids WHERE name = ?", (table,)).fetchone():
                continue
            skipped = _SKIPPED if table in existed else 0
            conn.execute(
                f"INSERT INTO last_ids (name, last) SELECT ?, COALESCE(MAX(id), 0) + ? FROM {table}",
                (table, skipped),
            )


def next_id(conn: sqlite3.Connection, table: Table) -> int:
    """The id for a new row of `table`. Call it inside the transaction that inserts the row, so an
    insert that fails gives its id back."""
    (last,) = conn.execute(
        "UPDATE last_ids SET last = last + 1 WHERE name = ? RETURNING last", (table,)
    ).fetchone()
    return int(last)
