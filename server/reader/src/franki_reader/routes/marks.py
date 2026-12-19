"""Marks (media_store.py): videos marked watched and episodes marked played from outside the app,
and the videos and episodes on the shelf, for the MCP (server/mcp media.py). A mark is never a
reading, so it changes nothing about the reading log."""

import re
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, model_validator

from franki_reader import media_store
from franki_reader.languages import Code
from franki_reader.media_store import MarkKind
from franki_reader.routes.context import AppContext
from franki_reader.routes.views import instant

MAX_ITEMS = 500
# A video's id as YouTube writes it (the 11 characters video.video_id reads).
VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")
MAX_GUID = 1000


class MediaMarkIn(BaseModel):
    kind: MarkKind
    # A show's feed address as `/api/podcasts/episodes` gives it (`show.feed`) for an episode; '' for a video.
    source: str = Field("", max_length=1000)
    # Video ids, or episode guids.
    items: list[str] = Field(min_length=1, max_length=MAX_ITEMS)
    on: bool

    @model_validator(mode="after")
    def _items_fit_kind(self) -> "MediaMarkIn":
        if self.kind == "video":
            if self.source:
                raise ValueError("A video is marked by its id alone, with no source.")
            for item in self.items:
                if not VIDEO_ID.fullmatch(item):
                    raise ValueError(f"{item!r} isn't a YouTube video's id (11 characters).")
        else:
            if not self.source:
                raise ValueError("An episode is marked with its show's feed address as `source`.")
            if any(not 1 <= len(item) <= MAX_GUID for item in self.items):
                raise ValueError(f"An episode's guid is 1 to {MAX_GUID} characters.")
        return self


class MarkChangedOut(BaseModel):
    changed: int  # how many were not marked already (on), or had a mark (off)


class MarkOut(BaseModel):
    source: str
    item: str
    marked_at: str


class MarksOut(BaseModel):
    marks: list[MarkOut]


class ShelfMediaOut(BaseModel):
    kind: MarkKind
    text_id: int
    language: Code
    title: str
    from_name: str  # the channel of a video, the show of an episode
    video_id: str | None
    feed: str | None
    guid: str | None
    status: Literal["pending", "ready", "read"]
    added_at: str
    finished_at: str | None  # last watched or played to its end
    readings: int
    published: (
        str | None
    )  # a video's day (YYYY-MM-DD) when it was sent; an episode's is in its feed
    marked: bool  # marked watched or played from outside the app


class ShelfMediaListOut(BaseModel):
    items: list[ShelfMediaOut]


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine

    @routes.post("/api/marks", dependencies=authed, response_model=MarkChangedOut)
    async def set_marks(body: MediaMarkIn) -> MarkChangedOut:
        """Marks videos watched or episodes played, or takes the marks off."""
        if body.on:
            changed = media_store.mark(
                engine.conn, body.kind, body.source, body.items, engine.clock()
            )
        else:
            changed = media_store.unmark(engine.conn, body.kind, body.source, body.items)
        return MarkChangedOut(changed=changed)

    @routes.get("/api/marks", dependencies=authed, response_model=MarksOut)
    async def list_marks(kind: MarkKind, source: str | None = None) -> MarksOut:
        """Every mark of a kind (of one show's episodes, with `source`), the latest first."""
        return MarksOut(
            marks=[
                MarkOut(source=s, item=i, marked_at=instant(datetime.fromisoformat(m)))
                for s, i, m in media_store.marks(engine.conn, kind, source)
            ]
        )

    @routes.get("/api/media", dependencies=authed, response_model=ShelfMediaListOut)
    async def media(
        kind: MarkKind, language: Code | None = None, limit: int = 200
    ) -> ShelfMediaListOut:
        """The videos or episodes made into texts that are on the shelf, newest first."""
        if not 1 <= limit <= 1000:
            raise HTTPException(422, "limit must be between 1 and 1000.")
        found = media_store.on_shelf(engine.conn, kind, language, limit)
        marked_videos = media_store.marked(
            engine.conn, "video", "", [x.video_id for x in found if x.video_id]
        )
        marked_episodes = {(s, i) for s, i, _ in media_store.marks(engine.conn, "episode", None)}
        return ShelfMediaListOut(
            items=[
                ShelfMediaOut(
                    kind=x.kind,
                    text_id=x.text_id,
                    language=x.language,
                    title=x.title,
                    from_name=x.from_name,
                    video_id=x.video_id,
                    feed=x.feed,
                    guid=x.guid,
                    status=x.status,  # type: ignore[arg-type]
                    added_at=instant(datetime.fromisoformat(x.added_at)),
                    finished_at=instant(datetime.fromisoformat(x.finished_at))
                    if x.finished_at
                    else None,
                    readings=x.readings,
                    published=x.published,
                    marked=x.video_id in marked_videos
                    if x.video_id
                    else (x.feed or "", x.guid or "") in marked_episodes,
                )
                for x in found
            ]
        )

    return routes
