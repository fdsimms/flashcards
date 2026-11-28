"""Read a photo with Claude (photo_text.py), for a language the phone can't read itself."""

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from franki_reader import photo_text, store, topic_image
from franki_reader.languages import LANGUAGES, Code
from franki_reader.routes.context import NO_CLAUDE, AppContext
from franki_reader.study_day import study_day_start


class PhotoTextIn(BaseModel):
    language: Code
    image: str = Field(min_length=1, max_length=topic_image.MAX_IMAGE_CHARS)  # base64
    media_type: Literal["image/jpeg", "image/png", "image/webp", "image/gif"]


class PhotoTextOut(BaseModel):
    lines: list[str]
    cost_usd: float


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    engine = ctx.engine
    read_photo = ctx.read_photo
    # Photos read in each study day; a restart resets it, which is the worst case of a few extra reads.
    reads: dict[datetime, int] = {}

    @routes.post("/api/photos/read", dependencies=ctx.authed, response_model=PhotoTextOut)
    async def read_photo_text(body: PhotoTextIn) -> PhotoTextOut:
        """The text in a photo in the language, read by Claude, one entry per line. Nothing is
        stored but the call's cost."""
        if read_photo is None:
            raise HTTPException(503, NO_CLAUDE.replace("check your writing", "read a photo"))
        since = study_day_start(engine.clock(), engine.rollover(), engine.zone)
        if reads.get(since, 0) >= photo_text.MAX_READS_PER_DAY:
            raise HTTPException(
                429,
                f"You've had Claude read {photo_text.MAX_READS_PER_DAY} photos today. "
                "Try again after your study day starts.",
            )
        if since not in reads:
            reads.clear()
        reads[since] = reads.get(since, 0) + 1
        try:
            lines, used = await read_photo(body.language, body.image, body.media_type)
        except photo_text.ReadFailed as e:
            ctx.keep_failed_cost("photo", body.language, e.usage)
            raise HTTPException(503, str(e)) from e
        cost = used.cost_usd()
        store.save_call_cost(engine.conn, "photo", body.language, engine.clock(), cost)
        if not lines:
            name = LANGUAGES[body.language].name
            raise HTTPException(422, photo_text.NO_TEXT.format(language=name))
        return PhotoTextOut(lines=lines, cost_usd=round(cost, 4))

    return routes
