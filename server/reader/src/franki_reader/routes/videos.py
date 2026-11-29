"""Videos (video.py): a YouTube video's subtitles, previewed and then added as a text to read along."""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from franki_reader import video, video_store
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


class ShelfOut(BaseModel):
    """Which of the videos asked about are on the shelf already."""

    videos: list[ShelfVideoOut]


class VideoAddedOut(BaseModel):
    id: int  # pending until translated and glossed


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
        )

    @routes.post("/api/videos/shelf", dependencies=authed, response_model=ShelfOut)
    async def shelf(body: ShelfIn) -> ShelfOut:
        """Which of a playlist's videos are on the shelf already, so the list can say so."""
        language_of(body.language)
        have = video_store.added(engine.conn, body.ids, body.language)
        return ShelfOut(
            videos=[ShelfVideoOut(video_id=i, text_id=t, preparing=p) for i, (t, p) in have.items()]
        )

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
