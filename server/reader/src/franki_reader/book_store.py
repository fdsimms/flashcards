"""Books (docs/read-and-listen/architecture.md, "Books"): an EPUB's chapters, kept beside the texts
made from them. The tables are in store.py's schema (`books`, `book_chapters`, `book_texts`)."""

import sqlite3
from dataclasses import dataclass
from datetime import datetime

from franki_reader.ids import next_id


@dataclass(frozen=True)
class Book:
    id: int
    language: str
    title: str
    author: str
    chapters: int


@dataclass(frozen=True)
class Chapter:
    title: str
    text: str


def add(
    conn: sqlite3.Connection,
    language: str,
    title: str,
    author: str,
    chapters: list[Chapter],
    now: datetime,
) -> int:
    with conn:
        cursor = conn.execute(
            "INSERT INTO books (id, language, title, author, created_at) VALUES (?, ?, ?, ?, ?)",
            (next_id(conn, "books"), language, title, author, now.isoformat()),
        )
        book_id = cursor.lastrowid
        assert book_id is not None
        conn.executemany(
            "INSERT INTO book_chapters (book_id, chapter, title, text) VALUES (?, ?, ?, ?)",
            [(book_id, i, c.title, c.text) for i, c in enumerate(chapters)],
        )
    return book_id


_BOOK = (
    "SELECT b.id, b.language, b.title, b.author,"
    " (SELECT COUNT(*) FROM book_chapters c WHERE c.book_id = b.id) FROM books b"
)


def books(conn: sqlite3.Connection, language: str) -> list[Book]:
    """The language's books, the latest added first."""
    rows = conn.execute(f"{_BOOK} WHERE b.language = ? ORDER BY b.id DESC", (language,))
    return [Book(*r) for r in rows]


def book(conn: sqlite3.Connection, book_id: int) -> Book | None:
    row = conn.execute(f"{_BOOK} WHERE b.id = ?", (book_id,)).fetchone()
    return Book(*row) if row else None


def chapters(conn: sqlite3.Connection, book_id: int) -> list[Chapter]:
    rows = conn.execute(
        "SELECT title, text FROM book_chapters WHERE book_id = ? ORDER BY chapter", (book_id,)
    )
    return [Chapter(*r) for r in rows]


def keep_texts(
    conn: sqlite3.Connection, book_id: int, chapter: int, text_ids: list[int], listen: bool
) -> None:
    with conn:
        conn.executemany(
            "INSERT OR REPLACE INTO book_texts (text_id, book_id, chapter, listen) VALUES (?, ?, ?, ?)",
            [(t, book_id, chapter, int(listen)) for t in text_ids],
        )


def chapter_texts(conn: sqlite3.Connection, book_id: int) -> dict[int, list[tuple[int, str]]]:
    """Each opened chapter's texts, in order, with each one's status (pending, ready, read)."""
    out: dict[int, list[tuple[int, str]]] = {}
    rows = conn.execute(
        "SELECT bt.chapter, bt.text_id, t.status FROM book_texts bt JOIN texts t ON t.id = bt.text_id"
        " WHERE bt.book_id = ? ORDER BY bt.chapter, bt.text_id",
        (book_id,),
    )
    for chapter, text_id, status in rows:
        out.setdefault(chapter, []).append((text_id, status))
    return out


def unrecorded(conn: sqlite3.Connection, text_id: int) -> bool:
    """Whether a text is a book's chapter opened to read only, so it's never recorded."""
    row = conn.execute("SELECT listen FROM book_texts WHERE text_id = ?", (text_id,)).fetchone()
    return row is not None and not row[0]


def remove(conn: sqlite3.Connection, book_id: int) -> bool:
    """Forgets a book. The texts already made from it stay in Your texts."""
    with conn:
        gone = conn.execute("DELETE FROM books WHERE id = ?", (book_id,)).rowcount
        conn.execute("DELETE FROM book_chapters WHERE book_id = ?", (book_id,))
        conn.execute("DELETE FROM book_texts WHERE book_id = ?", (book_id,))
    return gone > 0
