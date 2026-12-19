"""Automatic preparing (auto_prepare.py): which followed shows, channels and playlists prepare their
new episodes and videos, the month's limit and what's spent of it, and the phone's side of a video's
(the server can't reach YouTube, so the phone finds new videos and sends their subtitles)."""

from datetime import datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, StringConstraints

from franki_reader import auto_store, podcast, podcast_store, video, video_store
from franki_reader.auto_store import SourceKind
from franki_reader.engine import NotAvailable
from franki_reader.languages import HIDDEN_LANGUAGES, LANGUAGES, Code
from franki_reader.routes.context import AppContext
from franki_reader.routes.videos import CaptionsIn, VideoId

Source = Annotated[str, StringConstraints(min_length=1, max_length=2000)]


class AutoSourceOut(BaseModel):
    kind: SourceKind
    source: str  # a show's feed, or a channel's or a playlist's id
    language: Code


class AutoOut(BaseModel):
    """The month's limit, what's been spent of it, and which are set to prepare new ones."""

    limit_usd: float
    spent_usd: float
    sources: list[AutoSourceOut]


class AutoPreparedOut(BaseModel):
    """A text automatic preparing made, finished and ready to read or listen to."""

    id: int
    title: str
    source: str  # the show's or the channel's name
    kind: Literal["episode", "video"]
    at: datetime  # when it was prepared


class AutoRecentOut(BaseModel):
    texts: list[AutoPreparedOut]


class AutoSourceIn(BaseModel):
    kind: SourceKind
    source: Source
    language: Code
    on: bool
    # A channel's or a playlist's videos listed now, which are there before and aren't prepared. A
    # show's episodes are read from its feed here.
    there: list[VideoId] = Field(default_factory=list, max_length=500)


class NewVideosIn(BaseModel):
    kind: SourceKind
    source: Source
    ids: list[VideoId] = Field(max_length=500)


class NewVideosOut(BaseModel):
    ids: list[str]  # those not decided on yet, in the order asked
    room: bool  # whether the month's limit has anything left


class AutoVideoIn(BaseModel):
    kind: SourceKind
    source: Source
    link: str = Field(min_length=1, max_length=500)
    # The subtitles the phone read, or why it couldn't (no subtitles in the language).
    captions: CaptionsIn | None = None
    refused: str | None = Field(None, max_length=500)


class AutoVideoOut(BaseModel):
    # 'prepared', 'limit', or why it was left.
    outcome: str
    id: int | None  # the text, when prepared


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine
    auto = ctx.auto

    def language_of(code: Code) -> Code:
        if code not in LANGUAGES or code in HIDDEN_LANGUAGES:
            raise HTTPException(422, "Read & Listen has no texts in that language.")
        return code

    def followed(kind: SourceKind, source: str) -> bool:
        if kind == "podcast":
            return any(f.feed == source for f in podcast_store.follows(engine.conn))
        return any(f.kind == kind and f.source == source for f in video_store.follows(engine.conn))

    def video_source(kind: SourceKind, source: str) -> auto_store.Source:
        found = auto_store.source(engine.conn, kind, source) if kind != "podcast" else None
        if found is None:
            raise HTTPException(422, "This isn't set to prepare new videos any more.")
        return found

    @routes.get("/api/auto-prepare", dependencies=authed, response_model=AutoOut)
    async def state() -> AutoOut:
        budget = auto.budget()
        return AutoOut(
            limit_usd=budget.limit_usd,
            spent_usd=round(budget.spent_usd, 4),
            sources=[
                AutoSourceOut(kind=s.kind, source=s.source, language=s.language)
                for s in auto_store.sources(engine.conn)
            ],
        )

    @routes.get("/api/auto-prepare/recent", dependencies=authed, response_model=AutoRecentOut)
    async def recent() -> AutoRecentOut:
        """The episodes and videos prepared automatically in the last two weeks that are finished,
        for the phone's inbox to say which are new since it last looked."""
        found = auto_store.recent_prepared(engine.conn, engine.clock() - timedelta(days=14))
        return AutoRecentOut(texts=[AutoPreparedOut(**vars(t)) for t in found])

    @routes.post("/api/auto-prepare/source", dependencies=authed, status_code=204)
    async def set_source(body: AutoSourceIn) -> None:
        """Turns preparing new ones on or off for a followed show, channel or playlist. Only what
        comes out after it's turned on is prepared."""
        if not body.on:
            auto_store.turn_off(engine.conn, body.kind, body.source)
            return
        language = language_of(body.language)
        if not followed(body.kind, body.source):
            raise HTTPException(422, "Follow it first, then its new ones can be prepared.")
        there: list[str] = list(body.there)
        if body.kind == "podcast":
            if ctx.podcasts is None:
                raise HTTPException(503, "Podcasts aren't set up on this server.")
            try:
                feed = await ctx.podcasts.feed(podcast.public_url(body.source))
            except podcast.PodcastRefused as e:
                raise HTTPException(422, str(e)) from e
            there = [e.guid for e in feed.episodes]
        auto_store.turn_on(engine.conn, body.kind, body.source, language, there, engine.clock())

    @routes.post("/api/auto-prepare/new-videos", dependencies=authed, response_model=NewVideosOut)
    async def new_videos(body: NewVideosIn) -> NewVideosOut:
        """Which of the videos a followed channel or playlist lists now are new, for the phone to
        read the subtitles of; none when it isn't set to prepare them."""
        found = auto_store.source(engine.conn, body.kind, body.source)
        if found is None or body.kind == "podcast":
            return NewVideosOut(ids=[], room=False)
        decided = auto_store.considered(engine.conn, body.kind, body.source)
        fresh = [i for i in dict.fromkeys(body.ids) if i not in decided]
        return NewVideosOut(ids=fresh, room=auto.budget().fits(0.0001))

    @routes.post("/api/auto-prepare/video", dependencies=authed, response_model=AutoVideoOut)
    async def add_video(body: AutoVideoIn) -> AutoVideoOut:
        """Prepares one of a channel's or a playlist's new videos from the subtitles the phone read,
        within the month's limit; or keeps why the phone couldn't read them, so it isn't asked again."""
        source = video_source(body.kind, body.source)
        found = video.video_id(body.link)
        if found is None:
            raise HTTPException(422, "That isn't a link to a YouTube video.")
        decided = auto_store.considered(engine.conn, source.kind, source.source).get(found)
        if decided is not None:
            return AutoVideoOut(outcome=decided, id=None)
        if body.captions is None:
            why = body.refused or "Its subtitles couldn't be read."
            auto_store.consider(engine.conn, source.kind, source.source, found, why, engine.clock())
            return AutoVideoOut(outcome=why, id=None)
        sent = body.captions
        captions = video.from_phone(
            found,
            sent.title,
            sent.channel,
            sent.generated,
            ((c.start, c.duration, c.text) for c in sent.cues),
            sent.description,
            sent.published,
        )
        try:
            outcome, text_id = auto.add_video(source, captions)
        except NotAvailable as e:
            raise HTTPException(503, str(e)) from e
        return AutoVideoOut(outcome=outcome, id=text_id)

    return routes
