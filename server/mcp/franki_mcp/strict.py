"""Refusing an argument a tool doesn't take, by name, before the tool runs.

The SDK and pydantic drop one they don't know and say nothing, so a call with `limt` or an option's old
name ran as if it hadn't been passed: `normalize_audio` given `dry_run` once rewrote the audio it was
asked only to look at. `refuse_unknown_arguments` checks a call's own arguments, an object inside one is
a `StrictModel`, and a tool that takes plain dictionaries checks them with `stray`."""

from __future__ import annotations

from collections.abc import Collection, Mapping
from typing import Any

from mcp.server.context import CallNext, HandlerResult, ServerMiddleware, ServerRequestContext
from mcp.server.mcpserver import MCPServer
from mcp.types import CallToolResult, TextContent
from pydantic import BaseModel, ConfigDict


class StrictModel(BaseModel):
    """What an object inside a tool's argument is made from: a key it doesn't have is refused."""

    model_config = ConfigDict(extra="forbid")


def stray(given: Any, takes: Collection[str], what: str) -> str | None:
    """What to say about the keys of `given` that `what` doesn't take, or None when it takes them all."""
    unknown = [k for k in given if k not in takes] if isinstance(given, Mapping) else []
    if not unknown:
        return None
    return f"{what} doesn't take {', '.join(map(str, unknown))}. It takes: {', '.join(takes) or 'nothing'}."


def refuse_unknown_arguments(server: MCPServer) -> ServerMiddleware[Any]:
    """The check for every tool on `server`, whenever it was added."""

    async def check(ctx: ServerRequestContext[Any, Any], call_next: CallNext) -> HandlerResult:
        params = ctx.params or {}
        if ctx.method != "tools/call" or not params.get("arguments"):
            return await call_next(ctx)
        tool = next((t for t in await server.list_tools() if t.name == params.get("name")), None)
        problem = tool and stray(params["arguments"], list(tool.input_schema.get("properties", {})), tool.name)
        if not problem:
            return await call_next(ctx)
        text = f"{problem} Nothing was done: check the spelling, or read the tool again if it has changed since you did."
        return CallToolResult(content=[TextContent(type="text", text=text)], is_error=True)

    return check
