"""Books (book_store.py): an EPUB's chapters, read on the phone and kept here, each made into texts
only when it's opened, after its price (docs/read-and-listen/architecture.md, "Books")."""

import asyncio
from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field

from franki_reader import book_store, own_text, store
from franki_reader.engine import NotAvailable
from franki_reader.languages import Code
from franki_reader.routes.context import AppContext
from franki_reader.study_day import study_day_start

MAX_CHAPTERS = 500
# A chapter longer than this is split on the phone (src/reader/epub.ts), and a book longer than
# MAX_BOOK_CHARS refused: a long novel is about a million characters.
MAX_CHAPTER_CHARS = 150_000
MAX_BOOK_CHARS = 4_000_000


class ChapterIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    text: str = Field(min_length=1, max_length=MAX_CHAPTER_CHARS)


class BookIn(BaseModel):
    language: Code
    title: str = Field(min_length=1, max_length=200)
    author: str = Field(default="", max_length=200)
    chapters: list[ChapterIn] = Field(min_length=1, max_length=MAX_CHAPTERS)


class BookAddedOut(BaseModel):
    id: int


class ChapterOpenIn(BaseModel):
    # Recorded too ("Read and listen"), or translated and glossed only ("Read only").
    listen: bool


class ChapterPreviewOut(BaseModel):
    characters: int
    coverage: float
    new_count: int
    new_words: list[str]
    parts: int
    minutes: int
    read_usd: float
    listen_usd: float


ChapterState = Literal["new", "making", "ready", "read"]


def chapter_state(texts: list[tuple[int, str]]) -> ChapterState:
    """A chapter not opened yet, being made, ready to read, or read to the end (every text read)."""
    if not texts:
        return "new"
    if any(status == "pending" for _, status in texts):
        return "making"
    return "read" if all(status == "read" for _, status in texts) else "ready"


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    engine = ctx.engine
    authed = ctx.authed
    # Each book's chapters counted against the deck, kept for the study day: the deck changes slowly,
    # and counting a long book's every word on each visit would be wasted.
    counted: dict[int, tuple[datetime, list[own_text.Preview]]] = {}

    def lines_of(book: book_store.Book) -> list[tuple[str, list[own_text.OwnLine]]]:
        language: Any = book.language
        return [
            (c.title, own_text.split_lines(c.text, language))
            for c in book_store.chapters(engine.conn, book.id)
        ]

    async def previews(book: book_store.Book) -> list[own_text.Preview] | None:
        language: Any = book.language
        if not store.load_snapshot(engine.conn, language)[0]:
            return None
        day = study_day_start(engine.clock(), engine.rollover(), engine.zone)
        kept = counted.get(book.id)
        if kept and kept[0] == day:
            return kept[1]
        lexicon = engine.snapshot(language)[1]
        chapters = lines_of(book)
        found = await asyncio.to_thread(
            lambda: [
                own_text.preview_lines(lines, title, language, lexicon) for title, lines in chapters
            ]
        )
        counted[book.id] = (day, found)
        return found

    @routes.post("/api/books", status_code=201, dependencies=authed, response_model=BookAddedOut)
    async def add_book(body: BookIn) -> BookAddedOut:
        total = sum(len(c.text) for c in body.chapters)
        if total > MAX_BOOK_CHARS:
            raise HTTPException(
                422,
                f"This book is {total:,} characters, and books up to {MAX_BOOK_CHARS:,} can be added.",
            )
        chapters = [book_store.Chapter(" ".join(c.title.split()), c.text) for c in body.chapters]
        book_id = book_store.add(
            engine.conn,
            body.language,
            " ".join(body.title.split()),
            " ".join(body.author.split()),
            chapters,
            engine.clock(),
        )
        return BookAddedOut(id=book_id)

    @routes.get("/api/books", dependencies=authed)
    async def list_books(language: Code) -> dict[str, Any]:
        """The language's books, each with how many chapters are read and the next one to read."""
        out = []
        for book in book_store.books(engine.conn, language):
            opened = book_store.chapter_texts(engine.conn, book.id)
            states = [chapter_state(opened.get(i, [])) for i in range(book.chapters)]
            following = next((i for i, s in enumerate(states) if s != "read"), None)
            out.append(
                {
                    "id": book.id,
                    "title": book.title,
                    "author": book.author,
                    "chapters": book.chapters,
                    "read": sum(1 for s in states if s == "read"),
                    "next": following,
                }
            )
        return {"books": out}

    @routes.get("/api/books/{book_id}", dependencies=authed)
    async def get_book(book_id: int) -> dict[str, Any]:
        """A book's chapters, each with how much of it the deck knows now (null while there's no
        word list), its reading time, and whether it's opened, being made, ready or read; `text_id`
        is the text to open it on (its first not read), and `unread` its texts still to read."""
        book = book_store.book(engine.conn, book_id)
        if book is None:
            raise HTTPException(404, "This book is gone.")
        found = await previews(book)
        opened = book_store.chapter_texts(engine.conn, book.id)
        titles = [c.title for c in book_store.chapters(engine.conn, book.id)]
        chapters = []
        for i, title in enumerate(titles):
            texts = opened.get(i, [])
            p = found[i] if found else None
            chapters.append(
                {
                    "index": i,
                    "title": title,
                    "characters": p.characters if p else None,
                    "coverage": p.coverage if p else None,
                    "minutes": max(1, round(p.seconds / 60)) if p else None,
                    "state": chapter_state(texts),
                    "text_id": next(
                        (t for t, s in texts if s != "read"), texts[0][0] if texts else None
                    ),
                    # The chapter's texts still to read, in order, for the reader's Next.
                    "unread": [t for t, s in texts if s != "read"],
                }
            )
        return {
            "id": book.id,
            "title": book.title,
            "author": book.author,
            "language": book.language,
            "chapters": chapters,
        }

    @routes.post(
        "/api/books/{book_id}/chapters/{chapter}/preview",
        dependencies=authed,
        response_model=ChapterPreviewOut,
    )
    async def preview_chapter(book_id: int, chapter: int) -> ChapterPreviewOut:
        """What opening a chapter gives and costs: read only (translated and glossed), or read and
        listen (recorded too)."""
        try:
            book, title, lines = engine.book_chapter_lines(book_id, chapter)
        except KeyError as e:
            raise HTTPException(404, "This chapter is gone.") from e
        except NotAvailable as e:
            raise HTTPException(503, str(e)) from e
        language: Any = book.language
        p = own_text.preview_lines(lines, title, language, engine.snapshot(language)[1])
        return ChapterPreviewOut(
            characters=p.characters,
            coverage=p.coverage,
            new_count=p.new_count,
            new_words=list(p.new_words),
            parts=p.parts,
            minutes=max(1, round(p.seconds / 60)),
            read_usd=own_text.estimate_cost(lines, language, recorded=False),
            listen_usd=p.cost_usd,
        )

    @routes.post("/api/books/{book_id}/chapters/{chapter}", status_code=202, dependencies=authed)
    async def open_chapter(book_id: int, chapter: int, body: ChapterOpenIn) -> dict[str, list[int]]:
        """Makes the chapter into texts (one per part), translated and glossed, and recorded when
        `listen`; returns their ids, each pending until it's made."""
        if book_store.chapter_texts(engine.conn, book_id).get(chapter):
            raise HTTPException(409, "This chapter is already opened.")
        try:
            ids = engine.add_book_chapter(book_id, chapter, body.listen)
        except KeyError as e:
            raise HTTPException(404, "This chapter is gone.") from e
        except NotAvailable as e:
            raise HTTPException(503, str(e)) from e
        return {"ids": ids}

    @routes.delete("/api/books/{book_id}", status_code=204, dependencies=authed)
    async def remove_book(book_id: int) -> Response:
        """Forgets a book; the chapters already opened stay in Your texts."""
        if not book_store.remove(engine.conn, book_id):
            raise HTTPException(404, "This book is gone.")
        counted.pop(book_id, None)
        return Response(status_code=204)

    return routes
