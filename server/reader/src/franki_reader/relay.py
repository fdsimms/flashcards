"""Hands ffmpeg a file on the web without letting ffmpeg near the web. ffmpeg follows redirects
itself, to wherever they lead, so it is given an address on this machine that only `fetch` answers:
each range ffmpeg asks for is fetched by the caller, which checks where it goes (podcast.py), and
passed on as it comes, so ffmpeg can still seek and no more is fetched than it reads."""

import asyncio
import logging
from collections.abc import AsyncIterator, Callable
from contextlib import AbstractAsyncContextManager, asynccontextmanager

import httpx

log = logging.getLogger(__name__)

# The file from a range on ("bytes=1000-"), or from its start.
Fetch = Callable[[str | None], AbstractAsyncContextManager[httpx.Response]]

_PASSED_ON = ("content-type", "content-length", "content-range", "accept-ranges")
_HEAD_SECONDS = 10


async def _answer(reader: asyncio.StreamReader, writer: asyncio.StreamWriter, fetch: Fetch) -> None:
    head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), _HEAD_SECONDS)
    asked = None
    for line in head.decode("latin-1").split("\r\n")[1:]:
        name, _, value = line.partition(":")
        if name.strip().lower() == "range":
            asked = value.strip()
    started = False
    try:
        async with fetch(asked) as r:
            lines = [f"HTTP/1.1 {r.status_code} {r.reason_phrase or 'OK'}"]
            lines += [f"{name}: {r.headers[name]}" for name in _PASSED_ON if name in r.headers]
            started = True
            writer.write(
                ("\r\n".join([*lines, "Connection: close"]) + "\r\n\r\n").encode("latin-1")
            )
            async for chunk in r.aiter_raw():
                writer.write(chunk)
                await writer.drain()
    except ConnectionError:
        return  # ffmpeg has what it wanted, or is asking for another part
    except Exception as e:  # noqa: BLE001 (whatever it was, ffmpeg has to be answered)
        log.warning("Couldn't pass a file on to ffmpeg: %s", e)
        if not started:
            writer.write(
                b"HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
            )


@asynccontextmanager
async def relay(fetch: Fetch) -> AsyncIterator[str]:
    """The address on this machine that answers with what `fetch` gives, while the block runs."""
    answering: set[asyncio.Task[None]] = set()

    async def serve(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        try:
            await _answer(reader, writer, fetch)
        except (ConnectionError, TimeoutError, asyncio.IncompleteReadError, ValueError):
            pass
        finally:
            writer.close()

    def connected(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        task = asyncio.create_task(serve(reader, writer))
        answering.add(task)
        task.add_done_callback(answering.discard)

    server = await asyncio.start_server(connected, "127.0.0.1", 0)
    try:
        yield f"http://127.0.0.1:{server.sockets[0].getsockname()[1]}/episode"
    finally:
        server.close()
        for task in answering:
            task.cancel()
        await asyncio.gather(*answering, return_exceptions=True)
