"""Videos (video.py): a YouTube video's subtitles, previewed and then added as a text to read along."""

import re
from typing import Annotated

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, StringConstraints, model_validator

from franki_reader import auto_store, media_store, video, video_store
from franki_reader.engine import NotAvailable
from franki_reader.languages import HIDDEN_LANGUAGES, LANGUAGES, Code
from franki_reader.routes.context import AppContext

# More cues than an hour of subtitles can have (video.MAX_SECONDS), so a longer one is refused by
# the request's shape and a video past the hour by `video.checked`, which says why.
MAX_CUES = 20_000


class CueIn(BaseModel):
    start: float = Field(ge=0)  # seconds
    duration: float = Field(ge=0)
    text: str = Field(max_length=2000)  # as YouTube wrote it, entities included


class CaptionsIn(BaseModel):
    """The subtitles the phone read from YouTube (src/reader/youtubeCaptions.ts). YouTube refuses a
    server's address, so the phone asks and the server only reads what it's given."""

    title: str = Field(max_length=500)
    channel: str = Field(max_length=500)
    generated: bool  # YouTube's automatic subtitles, not the channel's own
    cues: list[CueIn] = Field(max_length=MAX_CUES)
    # The start of the video's description, which the translation is told about it. An app from before
    # this sent none, and the video is then translated from its title and channel alone.
    description: str = Field("", max_length=10_000)
    # The day it was published ("2026-03-14", from YouTube's own details); an app from before this sent none.
    published: str = Field("", max_length=40)


class VideoIn(BaseModel):
    language: Code
    # A link someone shared or pasted (video.video_id reads the id out of it).
    link: str = Field(min_length=1, max_length=500)
    captions: CaptionsIn


class VideoPreviewOut(BaseModel):
    """What adding a video would give, before it's added."""

    video_id: str
    title: str
    channel: str
    generated: bool  # YouTube's automatic subtitles, not the channel's own
    seconds: int  # the video's length, as far as its subtitles go
    coverage: float  # the share of its words the deck knows
    words: int
    new_words: list[str]
    new_count: int
    lines: int
    cost_usd: float  # translating it, as an estimate


class ShelfIn(BaseModel):
    language: Code
    # Ids as video.video_id reads them: the 11 characters of a YouTube video's id.
    ids: list[str] = Field(max_length=500)


class ShelfVideoOut(BaseModel):
    video_id: str
    text_id: int
    preparing: bool  # still being translated and glossed
    watched: bool  # watched to the end (Watch's Finished)


class ShelfOut(BaseModel):
    """Which of the videos asked about are on the shelf already."""

    videos: list[ShelfVideoOut]
    # Which of the ids asked about are marked watched from outside the app (media_store.py), whether
    # or not they're on the shelf. Not a reading: `watched` above is only a finished one.
    marked: list[str] = []


class VideoAddedOut(BaseModel):
    id: int  # pending until translated and glossed


VideoId = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{11}$")]
Source = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{13,64}$")]
FollowKind = video_store.FollowKind


class FollowRef(BaseModel):
    kind: FollowKind
    # A channel's id (UC and 22 more) or a playlist's (an automatic mix, RD..., can't be listed).
    source: Source

    @model_validator(mode="after")
    def _source_fits_kind(self) -> "FollowRef":
        if self.kind == "channel" and not re.fullmatch(r"UC[A-Za-z0-9_-]{22}", self.source):
            raise ValueError("That isn't a YouTube channel's id.")
        if self.kind == "playlist" and self.source.startswith("RD"):
            raise ValueError("YouTube's automatic mixes can't be followed.")
        return self


class VideoFollowIn(FollowRef):
    """A channel or a playlist to follow, as the phone listed it: the server can't reach YouTube, so
    what it's called comes from the phone."""

    language: Code
    title: str = Field(min_length=1, max_length=500)
    author: str = Field("", max_length=500)
    thumbnail: str = Field("", max_length=2000, pattern=r"^(https://.*)?$")
    seen: list[VideoId] = Field(max_length=500)


class VideoFollowOut(BaseModel):
    kind: FollowKind
    source: str
    language: Code
    title: str
    author: str
    thumbnail: str
    seen: list[str]  # the video ids listed when it was last opened


class VideoFollowsOut(BaseModel):
    follows: list[VideoFollowOut]


class VideoSeenIn(FollowRef):
    seen: list[VideoId] = Field(max_length=500)


def follow_out(f: video_store.Followed) -> VideoFollowOut:
    return VideoFollowOut(
        kind=f.kind,
        source=f.source,
        language=f.language,
        title=f.title,
        author=f.author,
        thumbnail=f.thumbnail,
        seen=list(f.seen),
    )


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine

    def language_of(code: Code) -> Code:
        if code not in LANGUAGES or code in HIDDEN_LANGUAGES:
            raise HTTPException(422, "Read & Listen has no texts in that language.")
        return code

    def captions_for(body: VideoIn) -> video.Captions:
        language_of(body.language)
        found = video.video_id(body.link)
        if found is None:
            raise HTTPException(
                422, "That isn't a link to a YouTube video. Share or paste the video's link."
            )
        sent = body.captions
        return video.from_phone(
            found,
            sent.title,
            sent.channel,
            sent.generated,
            ((c.start, c.duration, c.text) for c in sent.cues),
            sent.description,
            sent.published,
        )

    @routes.post("/api/videos/shelf", dependencies=authed, response_model=ShelfOut)
    async def shelf(body: ShelfIn) -> ShelfOut:
        """Which of a playlist's videos are on the shelf already, so the list can say so."""
        language_of(body.language)
        have = video_store.added(engine.conn, body.ids, body.language)
        done = video_store.watched(engine.conn, [t for t, _ in have.values()])
        marked = media_store.marked(engine.conn, "video", "", body.ids)
        return ShelfOut(
            videos=[
                ShelfVideoOut(video_id=i, text_id=t, preparing=p, watched=t in done)
                for i, (t, p) in have.items()
            ],
            marked=[i for i in dict.fromkeys(body.ids) if i in marked],
        )

    @routes.get("/api/videos/follows", dependencies=authed, response_model=VideoFollowsOut)
    async def followed() -> VideoFollowsOut:
        """The channels and playlists being followed, with the videos each listed when last opened."""
        return VideoFollowsOut(follows=[follow_out(f) for f in video_store.follows(engine.conn)])

    @routes.post("/api/videos/follow", dependencies=authed, response_model=VideoFollowOut)
    async def follow(body: VideoFollowIn) -> VideoFollowOut:
        """Follows a channel or a playlist; one already followed is only brought up to date."""
        language_of(body.language)
        followed = video_store.Followed(
            body.kind,
            body.source,
            body.language,
            body.title.strip(),
            body.author.strip(),
            body.thumbnail,
            tuple(body.seen),
        )
        try:
            video_store.follow(engine.conn, followed, engine.clock())
        except video_store.TooManyFollowed as e:
            raise HTTPException(
                422,
                f"You can follow up to {video_store.MAX_FOLLOWS} channels and playlists."
                " Unfollow one to follow this one.",
            ) from e
        return follow_out(followed)

    @routes.post("/api/videos/unfollow", dependencies=authed, status_code=204)
    async def unfollow(body: FollowRef) -> None:
        video_store.unfollow(engine.conn, body.kind, body.source)
        # Only a followed channel or playlist prepares its new videos.
        auto_store.turn_off(engine.conn, body.kind, body.source)

    @routes.post("/api/videos/seen", dependencies=authed, status_code=204)
    async def seen(body: VideoSeenIn) -> None:
        """A followed channel or playlist was opened: its new videos are counted from `seen` on."""
        video_store.mark_seen(engine.conn, body.kind, body.source, list(body.seen))

    @routes.post("/api/videos/preview", dependencies=authed, response_model=VideoPreviewOut)
    async def preview(body: VideoIn) -> VideoPreviewOut:
        captions = captions_for(body)
        try:
            found = engine.video_preview(body.language, captions)
        except video.VideoRefused as e:
            raise HTTPException(422, str(e)) from e
        except NotAvailable as e:
            raise HTTPException(503, str(e)) from e
        return VideoPreviewOut(
            video_id=captions.video_id,
            title=found.title,
            channel=captions.channel,
            generated=captions.generated,
            seconds=found.seconds,
            coverage=found.coverage,
            words=found.words,
            new_words=list(found.new_words),
            new_count=found.new_count,
            lines=found.lines,
            cost_usd=found.cost_usd,
        )

    @routes.post("/api/videos", status_code=202, dependencies=authed, response_model=VideoAddedOut)
    async def add(body: VideoIn) -> VideoAddedOut:
        captions = captions_for(body)
        # A video already on the shelf is not made twice (see the podcast route's add).
        have = video_store.added(engine.conn, [captions.video_id], body.language).get(
            captions.video_id
        )
        if have is not None:
            return VideoAddedOut(id=have[0])
        try:
            text_id = engine.add_video(body.language, captions)
        except video.VideoRefused as e:
            raise HTTPException(422, str(e)) from e
        except NotAvailable as e:
            raise HTTPException(503, str(e)) from e
        return VideoAddedOut(id=text_id)

    return routes
