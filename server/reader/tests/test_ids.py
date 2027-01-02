"""Ids are never given out twice (ids.py), so work still running for a deleted row can't write its
result onto a new one."""

import asyncio
import re
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any

from test_note_queue import COST, DECK, NOW, filled

from franki_reader import book_store, ids, journal_store, note_queue, store

SOURCE = Path(store.__file__).parent


def test_a_word_removed_while_claude_fills_it_in_doesnt_fill_in_the_next_one() -> None:
    conn = store.connect(":memory:")
    calls: list[list[str]] = []
    gate = asyncio.Event()

    async def write(
        language: Any,
        asked: list[tuple[str, str]],
        learner: Any,
        wanikani: frozenset[str] = frozenset(),
    ) -> tuple[list[Any], Any]:
        calls.append([entry for entry, _ in asked])
        if len(calls) == 1:
            await gate.wait()
        return [filled(entry, meaning=f"meaning of {entry}") for entry, _ in asked], COST

    async def scenario() -> None:
        [first] = store.add_queued(conn, "fr", DECK, [("ricane", "")], NOW)
        filling = asyncio.create_task(note_queue.fill_pending(conn, write, lambda: NOW))
        await asyncio.sleep(0)
        store.delete_queued(conn, first)
        [second] = store.add_queued(conn, "fr", DECK, [("chat", "")], NOW)
        assert second != first
        gate.set()
        await filling

    asyncio.run(scenario())
    assert calls == [["ricane"], ["chat"]]
    [word] = store.queued_notes(conn)
    assert (word.entry, word.fields["Meaning"]) == ("chat", "meaning of chat")


def test_no_table_gives_an_id_again_even_after_a_restart(tmp_path: Path) -> None:
    db = tmp_path / "reader.db"

    def add(conn: sqlite3.Connection) -> dict[str, int]:
        return {
            "note_queue": store.add_queued(conn, "fr", DECK, [("chat", "")], NOW)[0],
            "lessons": store.add_lesson(conn, "fr", "At a cafe", NOW),
            "books": book_store.add(conn, "fr", "A book", "Someone", [], NOW),
            "journal_entries": journal_store.add(conn, "fr", None, "", "Bonjour", {}, NOW).id,
            "grammar_topics": store.add_grammar_topic(conn, "fr", "Articles", NOW).id,
        }

    conn = store.connect(db)
    first = add(conn)
    assert set(first) == set(ids.TABLES)
    for table in ids.TABLES:
        conn.execute(f"DELETE FROM {table}")
    conn.commit()
    conn.close()
    second = add(store.connect(db))
    assert all(second[t] > first[t] for t in ids.TABLES)


def test_a_database_from_before_counts_past_the_ids_it_may_have_deleted(tmp_path: Path) -> None:
    db = tmp_path / "reader.db"
    conn = store.connect(db)
    store.add_queued(conn, "fr", DECK, [("chat", ""), ("chien", "")], NOW)
    # As it was before ids were counted: the third word added, and removed, left no trace.
    conn.execute("DROP TABLE last_ids")
    conn.commit()
    conn.close()
    conn = store.connect(db)
    assert [n.id for n in store.queued_notes(conn)] == [1, 2]
    [added] = store.add_queued(conn, "fr", DECK, [("oiseau", "")], NOW)
    assert added > 3


def test_every_table_with_rows_that_can_be_deleted_takes_its_ids_from_ids() -> None:
    conn = store.connect(":memory:")
    keyed = {
        name
        for (name,) in conn.execute(
            "SELECT name FROM sqlite_master WHERE type = 'table'"
        ).fetchall()
        # Only an INTEGER key is numbered by SQLite. A text one comes with the row: a conversation's
        # is the phone's.
        if any(
            c[1] == "id" and c[2] == "INTEGER" and c[5]
            for c in conn.execute(f"PRAGMA table_info({name})")
        )
    }
    source = "\n".join(p.read_text() for p in SOURCE.rglob("*.py"))
    deleted = set(re.findall(r"DELETE FROM (\w+)", source)) & keyed
    # Its rows are only ever found by their lesson and words, never by their own id.
    assert deleted - {"lesson_marks"} == set(ids.TABLES)
    for table in ids.TABLES:
        assert re.findall(rf"INSERT INTO {table} \((\w+)", source) == ["id"], table


def test_an_insert_that_fails_gives_its_id_back() -> None:
    conn = store.connect(":memory:")
    now = datetime(2026, 12, 22, 9)
    store.add_grammar_topic(conn, "fr", "Articles", now)
    try:
        store.add_grammar_topic(conn, "fr", "articles", now)
    except sqlite3.IntegrityError:
        pass
    assert store.add_grammar_topic(conn, "fr", "Verbs", now).id == 2
