"""The easy text to listen to that Today's plan can bring (by_ear.py; docs/read-and-listen/architecture.md,
"Today's plan")."""

from fastapi import APIRouter
from pydantic import BaseModel

from franki_reader.languages import Code
from franki_reader.routes.context import AppContext


class EarTextIn(BaseModel):
    language: Code


class EarTextOut(BaseModel):
    id: int
    # In English where the text has it: read before the text is heard, so it can't be a word to work out.
    title: str
    lines: int


class EarOut(BaseModel):
    # None while there is none waiting; one is then being written, where one can be.
    text: EarTextOut | None


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()

    @routes.post("/api/ear-text", dependencies=ctx.authed)
    async def ear_text(body: EarTextIn) -> EarOut:
        """The easy text waiting to be heard in a language, whichever language the reader is on. With
        none waiting, asking starts one being written, for the next time."""
        text = ctx.engine.ear_text(body.language)
        if text is None:
            return EarOut(text=None)
        return EarOut(
            text=EarTextOut(
                id=text.id, title=text.title_english or text.title, lines=len(text.lines)
            )
        )

    return routes
