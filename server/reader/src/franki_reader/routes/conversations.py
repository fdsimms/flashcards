"""The app's copies of its Situations conversations (conversation_copies.py), kept and deleted. They're
read back only by the MCP, through audit.py's routes."""

import json
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Path, Response
from pydantic import AwareDatetime, BaseModel, Field

from franki_reader import conversation_copies
from franki_reader.languages import Code
from franki_reader.routes.context import AppContext

# The phone's own: when its feedback came, in milliseconds.
CopyId = Annotated[str, Path(pattern=r"^\d{1,20}$")]


class ConversationIn(BaseModel):
    """What the app says of a conversation. Only what it's listed by is checked: the rest is read by
    Claude as it came, so a newer app can say more without this changing."""

    language: Code
    # When its feedback came.
    at: AwareDatetime
    title: str = Field(min_length=1, max_length=200)
    hands_free: bool = False
    # What Claude was told of it with every turn: who was there, the picture, the register.
    told: dict[str, Any] = Field(default_factory=dict)
    lines: list[dict[str, Any]] = Field(min_length=1, max_length=1000)
    feedback: dict[str, Any]


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine

    @routes.put("/api/conversations/{copy_id}", status_code=204, dependencies=authed)
    async def conversation_keep(copy_id: CopyId, body: ConversationIn) -> Response:
        """Keeps a copy of a conversation, in place of the one already there. Never grades a card."""
        copy = body.model_dump(include={"hands_free", "told", "lines", "feedback"})
        if len(json.dumps(copy, ensure_ascii=False)) > conversation_copies.MAX_COPY:
            raise HTTPException(413, "That conversation is too long to keep a copy of.")
        conversation_copies.keep(
            engine.conn, copy_id, body.language, body.at, body.title, copy, engine.clock()
        )
        return Response(status_code=204)

    @routes.delete("/api/conversations/{copy_id}", status_code=204, dependencies=authed)
    async def conversation_remove(copy_id: CopyId) -> Response:
        """Deletes one. One that isn't there is as good as deleted."""
        conversation_copies.remove(engine.conn, copy_id)
        return Response(status_code=204)

    @routes.delete("/api/conversations", status_code=204, dependencies=authed)
    async def conversations_remove() -> Response:
        conversation_copies.remove_all(engine.conn)
        return Response(status_code=204)

    return routes
