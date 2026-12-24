"""Who is asking is checked before a request's body is read (before_body.py)."""

import asyncio
import json
import random
import re
from datetime import datetime
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.routing import APIRoute, iter_route_contexts
from scripted import ENTRIES, IN_RANGE, ScriptedModel

from franki_reader import store
from franki_reader.app import MAX_WRONG, create_app
from franki_reader.engine import Engine

NOW = datetime(2026, 10, 19, 9, 0)
RIGHT, STATUS = "Bearer open sesame", "Bearer just the status"


def an_app(passphrase: str | None = "open sesame") -> FastAPI:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, ENTRIES, NOW)
    engine = Engine(conn, ScriptedModel(IN_RANGE).ask_for, None, lambda: NOW, random.Random(1))
    return create_app(engine, passphrase, status_token="just the status")


async def _send(
    app: FastAPI, method: str, path: str, authorization: str | None, body: bytes, source: str
) -> tuple[int, Any, int]:
    reads = 0
    sent: list[dict[str, Any]] = []

    async def receive() -> dict[str, Any]:
        nonlocal reads
        reads += 1
        return {"type": "http.request", "body": body, "more_body": False}

    async def send(message: Any) -> None:
        sent.append(message)

    headers = [(b"content-type", b"application/json"), (b"content-length", b"%d" % len(body))]
    if authorization is not None:
        headers.append((b"authorization", authorization.encode()))
    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.3"},
        "http_version": "1.1",
        "method": method,
        "scheme": "http",
        "path": path,
        "raw_path": path.encode(),
        "root_path": "",
        "query_string": b"",
        "headers": headers,
        "client": (source, 1),
        "server": ("test", 80),
    }
    await app(scope, receive, send)
    answer = b"".join(m.get("body", b"") for m in sent if m["type"] == "http.response.body")
    try:
        said = json.loads(answer)
    except ValueError:
        said = answer
    return sent[0]["status"], said, reads


def ask(
    app: FastAPI,
    method: str,
    path: str,
    authorization: str | None,
    body: bytes = b"{}",
    source: str = "203.0.113.9",
) -> tuple[int, Any, int]:
    """A request sent to the app directly: its status, its answer, and how often its body was asked for."""
    return asyncio.run(_send(app, method, path, authorization, body, source))


def routes_taking_a_body(app: FastAPI) -> list[tuple[str, str]]:
    return [
        (method.upper(), re.sub(r"\{[^}]*\}", "1", path))
        for path, methods in app.openapi()["paths"].items()
        for method, operation in methods.items()
        if "requestBody" in operation
    ]


@pytest.mark.parametrize("authorization", [None, "Bearer nope", STATUS])
def test_no_route_reads_a_body_before_checking_who_sent_it(authorization: str | None) -> None:
    app = an_app()
    taking = routes_taking_a_body(app)
    assert len(taking) > 50
    for n, (method, path) in enumerate(taking):
        # An address each, so none is refused for the wrong passphrases before it.
        answer = ask(app, method, path, authorization, source=f"10.0.{n >> 8}.{n & 255}")
        assert answer == (401, {"detail": "Wrong passphrase."}, 0), (method, path)


def test_with_no_passphrase_set_no_body_is_read() -> None:
    status, said, reads = ask(an_app(None), "POST", "/api/topics", "Bearer ")
    assert (status, reads) == (503, 0)
    assert said == {"detail": "The server has no passphrase set."}


def test_the_right_passphrase_gets_its_body_read() -> None:
    status, said, reads = ask(an_app(), "POST", "/api/topics", RIGHT, b'{"name": "Food stall"}')
    assert (status, reads) == (200, 1)
    assert said["name"] == "Food stall"


def test_a_wrong_passphrase_sent_with_a_body_counts_once() -> None:
    app = an_app()
    for _ in range(MAX_WRONG):
        assert ask(app, "POST", "/api/topics", "Bearer nope")[0] == 401
    status, said, reads = ask(app, "POST", "/api/topics", RIGHT)
    assert (status, reads) == (429, 0)
    assert "Too many wrong passphrases from your network" in said["detail"]
    # Only that network's.
    assert ask(app, "GET", "/api/check", RIGHT, source="198.51.100.4")[0] == 204


def test_a_path_that_isnt_a_route_is_not_found_and_counts_nothing() -> None:
    app = an_app()
    for _ in range(MAX_WRONG + 1):
        assert ask(app, "POST", "/api/nothing-here", "Bearer nope")[::2] == (404, 0)
    assert ask(app, "GET", "/health", None)[:2] == (200, {"status": "ok"})
    assert ask(app, "GET", "/api/check", RIGHT)[0] == 204


def test_a_route_the_status_key_opens_is_checked_the_same_way() -> None:
    app = an_app()
    status = next(
        c.original_route
        for c in iter_route_contexts(app.routes)
        if isinstance(c.original_route, APIRoute) and c.original_route.path == "/api/status"
    )

    # No route that takes a body opens with the status key today; one that did would name the same check.
    @app.post("/api/status-with-a-body", dependencies=status.dependencies)
    async def with_a_body(body: dict[str, int]) -> dict[str, int]:
        return body

    path = "/api/status-with-a-body"
    refused = ask(app, "POST", path, "Bearer nope", b'{"n": 1}')
    assert refused == (401, {"detail": "Wrong passphrase or status key."}, 0)
    assert ask(app, "POST", path, STATUS, b'{"n": 1}') == (200, {"n": 1}, 1)
    assert ask(app, "POST", path, RIGHT, b'{"n": 1}') == (200, {"n": 1}, 1)
