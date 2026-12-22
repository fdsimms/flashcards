"""Recordings fetched from a link (add_audio_from_url), against a faked network: what's fetched,
what's refused and why, and that a recording reaches another device."""

from __future__ import annotations

import json
import shutil
import subprocess

import httpx
import pytest
from franki_speech.public_web import PublicTransport
from mcp import Client

from conftest import call, call_error
from franki_mcp.downloads import MAX_BYTES, AudioFetcher, DownloadError, linked_filename, published_credit
from franki_mcp.server import build_server
from franki_mcp.speech import TARGET_LUFS, measure_loudness

pytestmark = pytest.mark.anyio

WATER = 1794408858015  # Basic (and reversed card): Front "<b>น้ำ</b>"
BOOK = 1794408858013   # Front "หนังสือ"

needs_ffmpeg = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="needs ffmpeg")

ADDRESSES = {"words.example": ["93.184.216.34"], "raw.githubusercontent.com": ["185.199.108.133"], "mirror.example": ["2606:2800:220:1::1"],
             "inside.example": ["10.0.0.5"], "half.example": ["93.184.216.35", "127.0.0.1"]}


def tone(volume: float) -> bytes:
    return subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=300:duration=1.5", "-af", f"volume={volume}",
         "-ar", "44100", "-ac", "1", "-f", "mp3", "pipe:1"], check=True, capture_output=True).stdout


class FakeWeb:
    """The web as the tests need it: each link's answer, and every request made. A request arrives at
    the address that was checked, and says which host it's for."""

    def __init__(self):
        self.pages: dict[str, httpx.Response] = {}
        self.requests: list[str] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        host = request.extensions["sni_hostname"]
        assert request.url.host in ADDRESSES[host] and request.headers["host"] == host
        url = str(request.url.copy_with(host=host))
        self.requests.append(url)
        return self.pages.get(url, httpx.Response(404))

    def audio(self, url: str, data: bytes, kind: str = "audio/mpeg") -> None:
        self.pages[url] = httpx.Response(200, content=data, headers={"content-type": kind})


async def fake_resolve(host: str, port: int) -> list[str]:
    if host[0].isdigit() or ":" in host:  # an address written in the link resolves to itself
        return [host]
    if host not in ADDRESSES:
        raise OSError("not found")
    return ADDRESSES[host]


@pytest.fixture
def web():
    return FakeWeb()


@pytest.fixture
def fetcher(web):
    return AudioFetcher(http=httpx.AsyncClient(transport=PublicTransport(httpx.MockTransport(web), fake_resolve)))


@pytest.fixture
async def client(cm, fetcher):
    async with Client(build_server(cm, downloads=fetcher)) as c:
        yield c


# ---- the fetcher ----

async def test_fetches_audio_and_follows_a_redirect_to_a_public_host(web, fetcher):
    web.pages["https://words.example/jan.mp3"] = httpx.Response(302, headers={"location": "https://mirror.example/a/jan.mp3"})
    web.audio("https://mirror.example/a/jan.mp3", b"ID3 jan", "audio/mpeg; charset=binary")
    got = await fetcher.fetch("https://words.example/jan.mp3")
    assert (got.data, got.kind, got.url) == (b"ID3 jan", "audio/mpeg", "https://mirror.example/a/jan.mp3")


async def test_refuses_links_that_could_reach_the_servers_own_network(web, fetcher):
    async def refused(url: str) -> str:
        with pytest.raises(DownloadError) as e:
            await fetcher.fetch(url)
        return str(e.value)

    assert "Only https" in await refused("http://words.example/jan.mp3")
    assert "Only https" in await refused("file:///etc/passwd")
    assert "private network" in await refused("https://inside.example/jan.mp3")
    assert "private network" in await refused("https://half.example/jan.mp3")  # one private address is enough
    assert "private network" in await refused("https://127.0.0.1/jan.mp3")
    assert "private network" in await refused("https://[::1]/jan.mp3")
    assert "couldn't be found" in await refused("https://nowhere.example/jan.mp3")
    # A redirect is checked like the link itself, before it's followed.
    web.pages["https://words.example/sneaky.mp3"] = httpx.Response(301, headers={"location": "https://inside.example/x"})
    assert "private network" in await refused("https://words.example/sneaky.mp3")
    assert web.requests == ["https://words.example/sneaky.mp3"]
    web.pages["https://words.example/loop.mp3"] = httpx.Response(302, headers={"location": "/loop.mp3"})
    assert "redirects more than" in await refused("https://words.example/loop.mp3")


async def test_refuses_what_isnt_audio_or_is_too_big(web, fetcher):
    async def refused(url: str) -> str:
        with pytest.raises(DownloadError) as e:
            await fetcher.fetch(url)
        return str(e.value)

    web.pages["https://words.example/page"] = httpx.Response(200, text="<html>", headers={"content-type": "text/html"})
    assert "isn't audio: it's text/html" in await refused("https://words.example/page")
    web.audio("https://words.example/big.mp3", b"x" * (MAX_BYTES + 1))
    assert "over 5 MB" in await refused("https://words.example/big.mp3")
    web.audio("https://words.example/empty.mp3", b"")
    assert "empty file" in await refused("https://words.example/empty.mp3")
    assert "answered 404" in await refused("https://words.example/missing.mp3")


def test_a_recording_is_named_from_its_bytes_and_keeps_its_type_until_leveled():
    assert linked_filename(b"a", "audio/ogg", "https://w.example/a", leveled=True).endswith(".mp3")
    assert linked_filename(b"a", "audio/ogg", "https://w.example/a", leveled=False).endswith(".ogg")
    assert linked_filename(b"a", "application/octet-stream", "https://w.example/a.wav", leveled=False).endswith(".wav")
    assert linked_filename(b"a", "audio/x-unknown", "https://w.example/a", leveled=False).endswith(".mp3")
    assert linked_filename(b"a", "audio/mpeg", "", True) == linked_filename(b"a", "audio/ogg", "x", True)


# ---- the tool ----

async def back(client, nid: int) -> str:
    return (await call(client, "get_notes", note_ids=[nid]))["notes"][0]["fields"]["Back"]


@needs_ffmpeg
async def test_puts_a_leveled_recording_in_the_field_and_it_reaches_another_device(client, cm, web, desktop):
    web.audio("https://words.example/nam.mp3", tone(0.03))
    out = await call(client, "add_audio_from_url", audio=[{"note_id": WATER, "url": "https://words.example/nam.mp3"}],
                     target_field="Back")
    assert out["added"] == 1 and "warning" not in out["results"][0]
    name = out["results"][0]["audio"]
    assert name.startswith("franki-link-") and name.endswith(".mp3")
    field = await back(client, WATER)
    assert field.endswith(f"[sound:{name}]") and field != f"[sound:{name}]"  # the meaning stays
    cm.wait_for_media()
    desktop.run("sync", "+", "media-sync")
    level = await measure_loudness((desktop.path.parent / "collection.media" / name).read_bytes())
    assert level is not None and abs(level - TARGET_LUFS) < 1.0


@needs_ffmpeg
async def test_skips_a_field_with_audio_unless_told_to_replace_it(client, web):
    web.audio("https://words.example/a.mp3", tone(0.03))
    web.audio("https://words.example/b.mp3", tone(0.05))
    link = [{"note_id": WATER, "url": "https://words.example/a.mp3"}]
    await call(client, "add_audio_from_url", audio=link, target_field="Back")
    again = await call(client, "add_audio_from_url", audio=link, target_field="Back")
    assert again["added"] == 0 and "already has audio" in again["results"][0]["error"]
    replaced = await call(client, "add_audio_from_url", audio=[{"note_id": WATER, "url": "https://words.example/b.mp3"}],
                          target_field="Back", overwrite=True)
    field = await back(client, WATER)
    assert field.count("[sound:") == 1 and replaced["results"][0]["audio"] in field


@needs_ffmpeg
async def test_a_link_that_cant_be_used_fails_only_its_own_note(client, web):
    web.audio("https://words.example/good.mp3", tone(0.03))
    web.audio("https://words.example/fake.mp3", b"not audio at all")
    out = await call(client, "add_audio_from_url", target_field="Back", audio=[
        {"note_id": WATER, "url": "https://words.example/good.mp3"},
        {"note_id": BOOK, "url": "https://words.example/fake.mp3"},
        {"note_id": WATER, "url": "https://words.example/good.mp3"},
        {"note_id": 5, "url": "https://words.example/good.mp3"},
    ])
    first, fake, twice, missing = out["results"]
    assert out["added"] == 1 and "audio" in first
    assert "isn't audio that can be played" in fake["error"]
    assert "in the list twice" in twice["error"] and "no note 5" in missing["error"]
    assert "[sound:" not in await back(client, BOOK)
    assert all("was" not in r for r in out["results"])


async def test_says_what_went_wrong(client):
    links = [{"note_id": WATER, "url": "https://words.example/a.mp3"}] * 51
    assert "Up to 50" in await call_error(client, "add_audio_from_url", audio=links, target_field="Back")
    out = await call(client, "add_audio_from_url", audio=[{"note_id": WATER, "url": "http://words.example/a.mp3"}],
                     target_field="Word")
    assert "has no field 'Word'" in out["results"][0]["error"]
    out = await call(client, "add_audio_from_url", audio=[{"note_id": WATER, "url": "http://words.example/a.mp3"}],
                     target_field="Back")
    assert out["added"] == 0 and "Only https" in out["results"][0]["error"]


# ---- credit ----

LINKU = "https://raw.githubusercontent.com/lipu-linku/ijo/main/kalama/kalaasi2023/epiku.mp3"
ASI = ("kala Asi (Lipu Linku), CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/, "
       "https://github.com/lipu-linku/ijo/blob/main/kalama/kalaasi2023/epiku.mp3, loudness-evened")


def test_a_known_publishers_link_is_credited_and_any_other_is_not():
    assert published_credit(LINKU, leveled=True) == ASI
    assert published_credit(LINKU, leveled=False) == ASI.removesuffix(", loudness-evened")
    jan = published_credit("https://raw.githubusercontent.com/lipu-linku/ijo/main/kalama/jlakuse/nasa.mp3", True)
    assert jan and jan.startswith("jan Lakuse (Lipu Linku), CC BY-SA 4.0")
    for other in ("https://words.example/epiku.mp3",
                  "https://raw.githubusercontent.com/lipu-linku/ijo/main/kalama/someone-new/epiku.mp3",  # no speaker made up
                  "https://raw.githubusercontent.com/lipu-linku/ijo/main/kalama/jlakuse/a/b.mp3",
                  "https://raw.githubusercontent.com/other/ijo/main/kalama/jlakuse/epiku.mp3", "not a link"):
        assert published_credit(other, True) is None


@pytest.fixture
def tokipona(desktop):
    desktop.run("add-notetype", "Omnilanguage", "Entry,Meaning,Audio,AudioCredit",
                "+", "add-fields-note", "Omnilanguage", "Default", json.dumps({"Entry": "epiku", "Meaning": "epic"}),
                "+", "add-notetype", "NoCredit", "Entry,Audio",
                "+", "add-fields-note", "NoCredit", "Default", json.dumps({"Entry": "nasa"}),
                "+", "sync")


async def fields_of(client, entry: str) -> tuple[int, dict]:
    nid = (await call(client, "find_notes", query=f"Entry:{entry}"))["notes"][0]["note_id"]
    return nid, (await call(client, "get_notes", note_ids=[nid]))["notes"][0]["fields"]


@needs_ffmpeg
async def test_audio_from_a_known_publisher_is_credited_on_its_own(client, web, tokipona):
    web.audio(LINKU, tone(0.03))
    nid, _ = await fields_of(client, "epiku")
    out = await call(client, "add_audio_from_url", audio=[{"note_id": nid, "url": LINKU}], target_field="Audio")
    assert out["added"] == 1 and out["results"][0]["credit"] == ASI and "credit_was" not in out["results"][0]
    assert (await fields_of(client, "epiku"))[1]["AudioCredit"] == ASI


@needs_ffmpeg
async def test_a_given_credit_is_kept_and_replacing_audio_without_one_clears_the_old_credit(client, web, tokipona):
    web.audio("https://words.example/a.mp3", tone(0.03))
    web.audio("https://words.example/b.mp3", tone(0.05))
    nid, _ = await fields_of(client, "epiku")
    await call(client, "add_audio_from_url", target_field="Audio",
               audio=[{"note_id": nid, "url": "https://words.example/a.mp3", "credit": "jan Sona, CC BY 4.0"}])
    assert (await fields_of(client, "epiku"))[1]["AudioCredit"] == "jan Sona, CC BY 4.0"
    # A recording nobody credited must not keep the previous speaker's name.
    await call(client, "add_audio_from_url", target_field="Audio", overwrite=True,
               audio=[{"note_id": nid, "url": "https://words.example/b.mp3"}])
    assert (await fields_of(client, "epiku"))[1]["AudioCredit"] == ""


@needs_ffmpeg
async def test_a_credit_with_nowhere_to_go_is_said_not_dropped(client, web, tokipona):
    web.audio(LINKU, tone(0.03))
    nid, _ = await fields_of(client, "nasa")
    out = await call(client, "add_audio_from_url", audio=[{"note_id": nid, "url": LINKU}], target_field="Audio")
    assert out["added"] == 1 and "no AudioCredit field" in out["results"][0]["warning"]
    out = await call(client, "add_audio_from_url", audio=[{"note_id": WATER, "url": LINKU, "credit": "x"}], target_field="Back")
    assert out["added"] == 1 and "only for the Audio field" in out["results"][0]["warning"]
