"""What a podcast's feed can make the server read: nothing on its own network, however a name or a
redirect leads there, by any of the three ways it's read (plainly, as a browser, and by ffmpeg)."""

import asyncio
import shutil
import subprocess
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
import pytest
from franki_speech import public_web
from test_podcast import FEED, FEED_BODY

from franki_reader import podcast
from franki_reader.podcast import (
    PodcastRefused,
    Podcasts,
    episode_clipper,
    episode_measurer,
)

needs_ffmpeg = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="needs ffmpeg")


async def lead_inside(host: str, port: int) -> list[str]:
    """Names as a feed's owner could set them up: one leads to this server's own network."""
    return ["127.0.0.1"] if host.startswith("inside") else ["93.184.216.34"]


def client(web: httpx.MockTransport) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=public_web.PublicTransport(web, lead_inside))


def test_a_name_that_leads_to_the_servers_own_network_isnt_read() -> None:
    asked: list[str] = []

    def web(request: httpx.Request) -> httpx.Response:
        host = request.headers["host"]
        asked.append(host)
        if host == "moved.example.com":
            return httpx.Response(302, headers={"location": "http://inside.example.com/feed"})
        return httpx.Response(200, content=FEED_BODY)

    shows = Podcasts(client(httpx.MockTransport(web)), "test")
    clip = episode_clipper(client(httpx.MockTransport(web)), "test")
    measure = episode_measurer(client(httpx.MockTransport(web)), "test")

    async def cut(url: str) -> bytes:
        return await clip(url, 0, 1000)

    async def measured(url: str) -> float:
        return await measure(url)

    for url in ("http://inside.example.com/feed", "https://moved.example.com/feed"):
        with pytest.raises(PodcastRefused, match="public internet"):
            asyncio.run(shows.feed(url))
        with pytest.raises(PodcastRefused, match="public internet"):
            asyncio.run(cut(url))
        with pytest.raises(PodcastRefused, match="public internet"):
            asyncio.run(measured(url))
    assert "inside.example.com" not in asked
    assert asyncio.run(shows.feed(FEED)).title == "Polski z Anią"


def test_the_apps_own_client_looks_names_up_itself() -> None:
    shows = Podcasts(podcast.public_client(), "test", podcast.browser_get)
    with pytest.raises(PodcastRefused, match="public internet"):
        asyncio.run(shows.feed("http://0x7f.1:27701/feed"))
    # As a browser, which a site's 403 asks for.
    with pytest.raises(public_web.NotPublic):
        asyncio.run(podcast.browser_get("http://0x7f.1:27701/feed", 1000))


@asynccontextmanager
async def site_here(body: bytes, heads: list[str], sends: int | None = None) -> AsyncIterator[int]:
    """A site on this machine, which answers ranges, and keeps what it was asked. It hangs up after
    the file's first `sends` bytes."""

    async def serve(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        head = (await reader.readuntil(b"\r\n\r\n")).decode()
        heads.append(head)
        start = 0
        end = len(body) - 1
        for line in head.lower().split("\r\n"):
            if line.startswith("range: bytes="):
                first, _, last = line.removeprefix("range: bytes=").partition("-")
                start, end = int(first), min(int(last or end), end)
        writer.write(
            f"HTTP/1.1 206 Partial Content\r\nContent-Type: audio/mpeg\r\n"
            f"Content-Length: {end + 1 - start}\r\nAccept-Ranges: bytes\r\n"
            f"Content-Range: bytes {start}-{end}/{len(body)}\r\nConnection: close\r\n\r\n".encode()
        )
        try:
            stop = end + 1 if sends is None else min(end + 1, sends)
            for at in range(start, stop, 65536):
                writer.write(body[at : min(at + 65536, stop)])
                await writer.drain()
        except ConnectionError:
            pass
        writer.close()

    server = await asyncio.start_server(serve, "127.0.0.1", 0)
    try:
        yield server.sockets[0].getsockname()[1]
    finally:
        server.close()


# A name may end in a dot, which curl takes for a name of its own.
@pytest.mark.parametrize("name", ["show.example.com", "show.example.com."])
def test_a_request_as_a_browser_goes_to_the_address_that_was_checked(
    monkeypatch: pytest.MonkeyPatch, name: str
) -> None:
    async def here(host: str, port: int) -> list[str]:
        assert host == name
        return ["127.0.0.1"]

    monkeypatch.setattr(podcast, "public_addresses", here)
    heads: list[str] = []

    async def ask() -> tuple[int, str | None, bytes]:
        async with site_here(b"feed", heads) as port:
            return await podcast.browser_get(f"http://{name}:{port}/feed", 1000)

    # The name isn't one that exists: only the address given leads anywhere.
    assert asyncio.run(ask())[0] == 206
    assert f"Host: {name}:" in heads[0]


@needs_ffmpeg
def test_a_line_is_cut_out_of_a_long_episode_without_reading_it_all(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    episode = tmp_path / "ep.wav"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=300:duration=1800"]
        + ["-ar", "8000", str(episode)],
        check=True,
    )
    body = episode.read_bytes()
    heads: list[str] = []
    monkeypatch.setattr(podcast, "public_url", lambda url: url)

    async def cut() -> bytes:
        async with site_here(body, heads) as port:
            clip = episode_clipper(httpx.AsyncClient(), "test")
            return await clip(f"http://127.0.0.1:{port}/ep.wav", 1_500_000, 1_502_000)

    out = asyncio.run(cut())
    (tmp_path / "clip.mp3").write_bytes(out)
    length = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0"]
        + [str(tmp_path / "clip.mp3")],
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    assert 2.2 < float(length) < 2.5
    # It went straight to the line, over 20 MB in, rather than reading up to it.
    starts = [
        int(line.split("=")[1].split("-")[0])
        for head in heads
        for line in head.lower().split("\r\n")
        if line.startswith("range:")
    ]
    assert max(starts) > len(body) * 0.8


@needs_ffmpeg
def test_an_episodes_length_is_its_audios_whatever_its_header_says(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    episode = tmp_path / "ep.mp3"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=300:duration=600"]
        + ["-ar", "22050", "-b:a", "32k", str(episode)],
        check=True,
    )
    # The file's own header (Info, then flags, then how many frames there are) made to say a minute.
    body = bytearray(episode.read_bytes())
    frames = body.index(b"Info") + 8
    count = int.from_bytes(body[frames : frames + 4], "big")
    body[frames : frames + 4] = (count // 10).to_bytes(4, "big")
    monkeypatch.setattr(podcast, "public_url", lambda url: url)

    async def measured(sends: int | None = None) -> float:
        async with site_here(bytes(body), [], sends) as port:
            measure = episode_measurer(httpx.AsyncClient(), "test")
            return await measure(f"http://127.0.0.1:{port}/ep.mp3")

    assert asyncio.run(measured()) == pytest.approx(600, abs=1)
    # A site that hangs up partway hasn't said how long the episode is.
    with pytest.raises(PodcastRefused) as stopped:
        asyncio.run(measured(len(body) // 2))
    assert stopped.value.temporary
    # One past the longest there can be isn't read to its end.
    monkeypatch.setattr(podcast, "MAX_EPISODE_SECONDS", 120)
    assert asyncio.run(measured()) == pytest.approx(180, abs=1)


@needs_ffmpeg
def test_ffmpeg_cant_be_sent_anywhere_by_what_it_reads() -> None:
    reached: list[str] = []

    async def cut(playlist: str) -> None:
        async with site_here(b"secret", reached) as port:
            inside = f"http://127.0.0.1:{port}/secret"

            def web(request: httpx.Request) -> httpx.Response:
                return httpx.Response(200, text=playlist.format(inside=inside))

            url = "https://cdn.example.com/ep.mp3"
            with pytest.raises(PodcastRefused, match="Couldn't read how long"):
                await episode_measurer(client(httpx.MockTransport(web)), "test")(url)
            clip = episode_clipper(client(httpx.MockTransport(web)), "test")
            await clip(url, 0, 1000)

    for playlist in (
        "#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXTINF:5,\n{inside}\n#EXT-X-ENDLIST\n",
        "ffconcat version 1.0\nfile {inside}\n",
    ):
        with pytest.raises(PodcastRefused, match="Couldn't cut"):
            asyncio.run(cut(playlist))
    assert reached == []


@needs_ffmpeg
def test_a_part_that_redirects_inside_while_ffmpeg_reads_isnt_followed() -> None:
    asked: list[str] = []

    def web(request: httpx.Request) -> httpx.Response:
        asked.append(request.headers["host"])
        if request.headers.get("range") == "bytes=0-0" and len(asked) == 1:
            return httpx.Response(206, content=b"I")
        return httpx.Response(302, headers={"location": "http://inside.example.com/secret"})

    clip = episode_clipper(client(httpx.MockTransport(web)), "test")

    async def cut() -> bytes:
        return await clip("https://cdn.example.com/ep.mp3", 0, 1000)

    with pytest.raises(PodcastRefused, match="Couldn't cut"):
        asyncio.run(cut())
    assert set(asked) == {"cdn.example.com"} and len(asked) > 1


def test_an_episode_behind_several_counting_services_is_reached() -> None:
    def web(request: httpx.Request) -> httpx.Response:
        hop = int(request.url.path.strip("/"))
        if hop < 8:
            return httpx.Response(302, headers={"location": f"/{hop + 1}"})
        return httpx.Response(200, content=FEED_BODY)

    shows = Podcasts(client(httpx.MockTransport(web)), "test")
    assert asyncio.run(shows.feed("https://count.example.com/0")).title == "Polski z Anią"
