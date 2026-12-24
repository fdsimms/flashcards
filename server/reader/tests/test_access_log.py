"""uvicorn's access log, as the server sets it up (access_log.py): each request without its query."""

import asyncio
import logging
from collections.abc import Iterator

import httpx
import pytest
import uvicorn
from fastapi import FastAPI

from franki_reader import app as app_module
from franki_reader import config
from franki_reader.access_log import leave_out_queries

FEED = "https://feeds.example.com/show/subscriber-key-1"


@pytest.fixture
def lines() -> Iterator[list[str]]:
    """What the access log says, with the logger as it was put back afterwards."""
    log = logging.getLogger("uvicorn.access")
    before = (list(log.filters), list(log.handlers), log.level, log.propagate)
    said: list[str] = []

    class Kept(logging.Handler):
        def emit(self, record: logging.LogRecord) -> None:
            said.append(record.getMessage())

    kept = Kept()
    log.addHandler(kept)
    log.setLevel(logging.INFO)
    yield said
    log.filters[:], log.handlers[:], log.level, log.propagate = before


async def _ask(app: FastAPI, *asks: tuple[str, dict[str, str]]) -> None:
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=0, log_config=None))
    running = asyncio.create_task(server.serve())
    while not server.started:
        await asyncio.sleep(0.01)
    port = server.servers[0].sockets[0].getsockname()[1]
    async with httpx.AsyncClient(base_url=f"http://127.0.0.1:{port}", trust_env=False) as c:
        for path, params in asks:
            assert (await c.get(path, params=params)).status_code in (200, 404)
    server.should_exit = True
    await running


def test_the_access_log_says_which_route_was_asked_and_nothing_after_the_question_mark(
    lines: list[str],
) -> None:
    leave_out_queries()
    app = FastAPI()
    seen: list[str] = []

    @app.get("/api/podcasts/transcript")
    async def transcript(feed: str, guid: str) -> str:
        seen.append(feed)
        return guid

    asyncio.run(
        _ask(
            app,
            ("/api/podcasts/transcript", {"feed": FEED, "guid": "7"}),
            ("/health", {}),
            ("/api/podcasts/search", {"term": "my own words"}),
        )
    )
    # The route still gets it.
    assert seen == [FEED]
    assert [line.split(" - ", 1)[1] for line in lines] == [
        '"GET /api/podcasts/transcript HTTP/1.1" 200',
        '"GET /health HTTP/1.1" 404',
        '"GET /api/podcasts/search HTTP/1.1" 404',
    ]


def test_the_server_sets_its_access_log_up_before_anything_else(
    monkeypatch: pytest.MonkeyPatch, lines: list[str]
) -> None:
    class Stop(Exception):
        pass

    def load() -> None:
        raise Stop

    monkeypatch.setattr(config, "load", load)
    with pytest.raises(Stop):
        app_module.production_app()
    said = ("127.0.0.1:1", "GET", f"/api/marks?kind=episode&source={FEED}", "1.1", 200)
    logging.getLogger("uvicorn.access").info('%s - "%s %s HTTP/%s" %d', *said)
    assert lines == ['127.0.0.1:1 - "GET /api/marks HTTP/1.1" 200']
