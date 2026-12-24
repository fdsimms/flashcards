"""Checks who is asking before a request's body is read.

FastAPI reads a whole body into memory, and parses it, before it runs a route's `dependencies`, so a
route's own passphrase check comes too late to keep a body from piling up. `CheckBeforeBody` runs the
check the first time anything asks for the body. By then the route has been matched, so the check is
the one that route names (create_app's `check_route`), and a refusal is the route's own: the same
status and words, counted once by the wrong-passphrase limit. A request whose body nobody reads (a
GET, a path that isn't a route) isn't touched, and the route's `dependencies` still run after it.
"""

from collections.abc import Awaitable, Callable

from fastapi import Request
from starlette.types import ASGIApp, Message, Receive, Scope, Send


class CheckBeforeBody:
    """ASGI middleware. `check` raises an HTTPException to refuse the request."""

    def __init__(self, app: ASGIApp, check: Callable[[Request], Awaitable[None]]) -> None:
        self.app = app
        self.check = check

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        checked = False

        async def receive_once_checked() -> Message:
            nonlocal checked
            if not checked:
                await self.check(Request(scope))
                checked = True
            return await receive()

        await self.app(scope, receive_once_checked, send)
