"""Books (book_store.py, routes/books.py): an EPUB's chapters kept on the server, each made into
texts only when opened, read only (never recorded) or recorded too."""

import asyncio
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient
from franki_speech import WordMark
from test_own_text import AUTH, THAI, Translator, engine, settle

from franki_reader.app import create_app
from franki_reader.engine import Engine
from franki_reader.routes.books import chapter_state
from franki_reader.tts import AudioCache, Spoken


async def voice(text: str, name: str, language: str, rate: float = 1.0) -> Spoken:
    return Spoken(b"ID3" + text.encode(), [WordMark(text, 0, 1000)])


def speaking(tmp_path: Path) -> Engine:
    return engine(Translator(), synthesize=voice, audio=AudioCache(tmp_path))


BOOK = {
    "language": "th",
    "title": "  ข้าวเหนียว   ",
    "author": "Somchai",
    "chapters": [{"title": "หนึ่ง", "text": THAI}, {"title": "สอง", "text": THAI + "\n\n" + THAI}],
}


def test_a_chapter_is_new_being_made_ready_or_read() -> None:
    assert chapter_state([]) == "new"
    assert chapter_state([(1, "ready"), (2, "pending")]) == "making"
    assert chapter_state([(1, "read"), (2, "ready")]) == "ready"
    assert chapter_state([(1, "read"), (2, "read")]) == "read"


def test_a_book_is_kept_and_its_chapters_counted_against_the_deck(tmp_path: Path) -> None:
    e = speaking(tmp_path)
    with TestClient(create_app(e, "open sesame", None)) as c:
        assert c.post("/api/books", json=BOOK).status_code == 401
        added = c.post("/api/books", json=BOOK, headers=AUTH)
        assert added.status_code == 201
        book_id = added.json()["id"]
        listed = c.get("/api/books?language=th", headers=AUTH).json()["books"]
        assert listed == [
            {
                "id": book_id,
                "title": "ข้าวเหนียว",
                "author": "Somchai",
                "chapters": 2,
                "read": 0,
                "next": 0,
            }
        ]
        book = c.get(f"/api/books/{book_id}", headers=AUTH).json()
        assert [ch["state"] for ch in book["chapters"]] == ["new", "new"]
        assert (
            0 < book["chapters"][0]["coverage"] <= 1
            and book["chapters"][1]["characters"] > book["chapters"][0]["characters"]
        )
        assert book["chapters"][0]["text_id"] is None
        assert c.get("/api/books/999", headers=AUTH).status_code == 404


def add_book(e: Engine) -> int:
    with TestClient(create_app(e, "open sesame", None)) as c:
        return int(c.post("/api/books", json=BOOK, headers=AUTH).json()["id"])


def open_chapter(e: Engine, book_id: int, chapter: int, listen: bool) -> list[int]:
    """Opens a chapter as the route does, and waits for its texts to be made."""

    async def scenario() -> list[int]:
        ids = e.add_book_chapter(book_id, chapter, listen)
        await settle(e)
        return ids

    return asyncio.run(scenario())


def test_a_chapter_opened_to_read_only_is_never_recorded(tmp_path: Path) -> None:
    e = speaking(tmp_path)
    book_id = add_book(e)
    with TestClient(create_app(e, "open sesame", None)) as c:
        preview: dict[str, Any] = c.post(
            f"/api/books/{book_id}/chapters/0/preview", headers=AUTH
        ).json()
        assert 0 <= preview["read_usd"] < preview["listen_usd"] and preview["parts"] == 1
    [text_id] = open_chapter(e, book_id, 0, listen=False)
    assert e.silent(text_id) and not e.has_audio(text_id, 0)
    with TestClient(create_app(e, "open sesame", None)) as c:
        again = c.post(f"/api/books/{book_id}/chapters/0", json={"listen": False}, headers=AUTH)
        assert again.status_code == 409
        text = c.get(f"/api/texts/{text_id}", headers=AUTH).json()
        assert text["lines"][0]["english"] and not any(line["audio"] for line in text["lines"])
        # Asking for a line's recording doesn't make one.
        assert c.get(f"/api/texts/{text_id}/lines/0/audio", headers=AUTH).status_code == 404
        book = c.get(f"/api/books/{book_id}", headers=AUTH).json()
        assert book["chapters"][0]["state"] == "ready" and book["chapters"][0]["text_id"] == text_id
        assert book["chapters"][0]["unread"] == [text_id]


def test_a_chapter_opened_to_listen_is_recorded_and_read_to_the_end(tmp_path: Path) -> None:
    e = speaking(tmp_path)
    book_id = add_book(e)
    [text_id] = open_chapter(e, book_id, 1, listen=True)
    assert not e.silent(text_id) and e.has_audio(text_id, 0)
    with TestClient(create_app(e, "open sesame", None)) as c:
        log = {
            "finished": True,
            "words_glossed": [],
            "words_flagged": [],
            "audio_speed": 1,
            "listen_only": False,
        }
        assert c.post(f"/api/texts/{text_id}/reading", json=log, headers=AUTH).status_code == 204
        listed = c.get("/api/books?language=th", headers=AUTH).json()["books"][0]
        assert listed["read"] == 1 and listed["next"] == 0
        assert c.delete(f"/api/books/{book_id}", headers=AUTH).status_code == 204
        assert c.get("/api/books?language=th", headers=AUTH).json()["books"] == []
        # The chapter's text stays in Your texts.
        assert c.get(f"/api/texts/{text_id}", headers=AUTH).status_code == 200


def test_the_open_route_makes_the_chapters_texts(tmp_path: Path) -> None:
    e = speaking(tmp_path)
    book_id = add_book(e)
    with TestClient(create_app(e, "open sesame", None)) as c:
        opened = c.post(f"/api/books/{book_id}/chapters/0", json={"listen": False}, headers=AUTH)
        assert opened.status_code == 202 and len(opened.json()["ids"]) == 1
        book = c.get(f"/api/books/{book_id}", headers=AUTH).json()
        assert book["chapters"][0]["state"] in ("making", "ready")


def test_a_book_too_long_or_a_chapter_missing_is_refused(tmp_path: Path) -> None:
    e = speaking(tmp_path)
    with TestClient(create_app(e, "open sesame", None)) as c:
        many = {**BOOK, "chapters": [{"title": "x", "text": "ก" * 140_000}] * 30}
        refused = c.post("/api/books", json=many, headers=AUTH)
        assert refused.status_code == 422 and "can be added" in refused.json()["detail"]
        book_id = c.post("/api/books", json=BOOK, headers=AUTH).json()["id"]
        assert c.post(f"/api/books/{book_id}/chapters/7/preview", headers=AUTH).status_code == 404
        assert (
            c.post(
                f"/api/books/{book_id}/chapters/7", json={"listen": True}, headers=AUTH
            ).status_code
            == 404
        )


def test_changing_voices_doesnt_record_a_text_that_is_never_recorded(tmp_path: Path) -> None:
    e = speaking(tmp_path)
    book_id = add_book(e)
    [silent] = open_chapter(e, book_id, 0, listen=False)
    [heard] = open_chapter(e, book_id, 1, listen=True)
    asyncio.run(e.rerecord("th"))
    assert not e.has_audio(silent, 0) and e.has_audio(heard, 0)
