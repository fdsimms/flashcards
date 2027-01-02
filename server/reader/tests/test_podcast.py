"""Podcasts (podcast.py): an episode's published transcript added as a text to read along with it."""

import asyncio
import json
import random
import time
from dataclasses import replace
from datetime import datetime
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from franki_speech.transcribe import Phrase, TranscribeFailed, Transcription, Word
from scripted import ENTRIES
from test_own_text import AUTH, NOW, Translator, settle

from franki_reader import auto_store, podcast, podcast_store, store
from franki_reader.app import create_app
from franki_reader.engine import Engine
from franki_reader.podcast import PodcastRefused, Podcasts, Transcript
from franki_reader.routes.views import rendered_text
from franki_reader.video import Cue

FEED = "https://feeds.example.com/polski.xml"
VTT = """WEBVTT

1
00:00:01.000 --> 00:00:03.500 align:start
<v Ania>Dzień dobry, co podać?

00:00:04.000 --> 00:00:06.000
Poproszę kawę z mlekiem.
"""
SRT = """1
00:00:01,000 --> 00:00:03,500
Dzień dobry,
co podać?

2
00:00:04,000 --> 00:00:06,000
Poproszę kawę.
"""


def rss(*items: str) -> bytes:
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"
     xmlns:podcast="https://podcastindex.org/namespace/1.0">
<channel><title>Polski z Anią</title><itunes:author>Ania</itunes:author>
<itunes:image href="https://img.example.com/a.jpg"/>{"".join(items)}</channel></rss>""".encode()


def item(guid: str, date: str, transcript: str = "", duration: str = "12:10") -> str:
    return f"""<item><title>Odcinek {guid}</title><guid>{guid}</guid><pubDate>{date}</pubDate>
<itunes:duration>{duration}</itunes:duration>
<enclosure url="https://cdn.example.com/{guid}.mp3" type="audio/mpeg"/>{transcript}</item>"""


VTT_TAG = '<podcast:transcript url="https://cdn.example.com/a.vtt" type="text/vtt"/>'
HTML_TAG = '<podcast:transcript url="https://cdn.example.com/a.html" type="text/html"/>'
JSON_TAG = '<podcast:transcript url="https://cdn.example.com/a.json" type="application/json"/>'


def test_a_date_is_read_in_its_own_time_zone() -> None:
    at = podcast._date
    assert at("Mon, 14 Dec 2026 06:00:00 +0700") == datetime(2026, 12, 13, 23)
    assert at("Sun, 13 Dec 2026 20:00:00 -0500") == datetime(2026, 12, 14, 1)
    assert at("Mon, 14 Dec 2026 06:00:00 GMT") == datetime(2026, 12, 14, 6)
    assert at("someday") is None and at("") is None


def test_a_name_encoded_twice_is_decoded() -> None:
    body = rss(item("1", "Mon, 05 Jan 2026 10:00:00 GMT")).replace(
        "Polski z Anią".encode(), b"Kawa &amp;amp; ciasto"
    )
    assert podcast.parse_feed(body, FEED).title == "Kawa & ciasto"


def test_only_public_web_addresses_are_read() -> None:
    assert (
        podcast.public_url(" https://feeds.example.com/a.xml ") == "https://feeds.example.com/a.xml"
    )
    for bad in (
        "file:///etc/passwd",
        "http://localhost/x",
        "http://10.0.0.5/f",
        "http://192.168.1.2/f",
        "http://[::1]/f",
        "http://reader:8000/x",
        "ftp://example.com/f",
    ):
        with pytest.raises(PodcastRefused):
            podcast.public_url(bad)


def test_reads_an_apple_podcasts_links_show_and_episode() -> None:
    assert podcast.apple_ids(
        "https://podcasts.apple.com/pl/podcast/polski/id123456?i=1000654321"
    ) == ("123456", "1000654321")
    assert podcast.apple_ids("https://podcasts.apple.com/us/podcast/x/id42") == ("42", None)
    assert podcast.apple_ids(FEED) is None


def test_a_feeds_episodes_newest_first_with_the_best_transcript() -> None:
    feed = podcast.parse_feed(
        rss(
            item("old", "Mon, 03 Nov 2026 08:00:00 GMT", VTT_TAG),
            item("new", "Mon, 24 Nov 2026 08:00:00 GMT", VTT_TAG + JSON_TAG),
            item("none", "Mon, 10 Nov 2026 08:00:00 GMT", HTML_TAG, duration="1860"),
        ),
        FEED,
    )
    assert (feed.title, feed.author, feed.artwork) == (
        "Polski z Anią",
        "Ania",
        "https://img.example.com/a.jpg",
    )
    assert [e.guid for e in feed.episodes] == ["new", "none", "old"]
    assert feed.episodes[0].transcript == Transcript("https://cdn.example.com/a.json", "json")
    # HTML has no times, so it doesn't count.
    assert feed.episodes[1].transcript is None and feed.episodes[1].seconds == 1860
    assert (
        feed.episodes[2].seconds == 730
        and feed.episodes[2].audio == "https://cdn.example.com/old.mp3"
    )
    assert podcast.transcripts_share(feed) == "most"


def test_a_hostile_or_broken_feed_is_refused() -> None:
    bomb = b'<?xml version="1.0"?><!DOCTYPE l [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;&a;">]><rss><channel><title>&b;</title></channel></rss>'
    with pytest.raises(PodcastRefused):
        podcast.parse_feed(bomb, FEED)
    with pytest.raises(PodcastRefused):
        podcast.parse_feed(b"<html>not a feed", FEED)


def test_reads_webvtt_srt_and_json_transcripts() -> None:
    expected = [
        Cue(1000, 3500, "Dzień dobry, co podać?"),
        Cue(4000, 6000, "Poproszę kawę z mlekiem."),
    ]
    assert podcast.parse_timed(VTT) == expected
    assert podcast.parse_timed(SRT)[0] == Cue(1000, 3500, "Dzień dobry, co podać?")
    segments = {
        "segments": [
            {"startTime": 4.0, "endTime": 6, "body": "Poproszę"},
            {"startTime": 1, "endTime": 3.5, "body": "Dzień dobry"},
            {"body": ""},
        ]
    }
    assert podcast.parse_json(json.dumps(segments)) == [
        Cue(1000, 3500, "Dzień dobry"),
        Cue(4000, 6000, "Poproszę"),
    ]


class Web:
    """Apple's directory, a feed and its transcripts, scripted; records what was asked."""

    def __init__(self, feed: bytes) -> None:
        self.feed = feed
        self.asked: list[str] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        self.asked.append(url)
        if request.url.host == "itunes.apple.com":
            if request.url.path == "/search":
                return httpx.Response(
                    200,
                    json={
                        "results": [
                            {
                                "collectionName": "Polski z Anią",
                                "artistName": "Ania",
                                "feedUrl": FEED,
                                "artworkUrl600": "https://img.example.com/a.jpg",
                            },
                            {"collectionName": "No feed"},
                        ]
                    },
                )
            return httpx.Response(
                200,
                json={
                    "results": [
                        {"wrapperType": "track", "kind": "podcast", "feedUrl": FEED},
                        {"trackId": 99, "episodeGuid": "new"},
                    ]
                },
            )
        if url == "https://feeds.example.com/moved":
            return httpx.Response(301, headers={"location": "http://10.0.0.5/feed"})
        if url == FEED:
            return httpx.Response(200, content=self.feed)
        if url.endswith(".vtt"):
            return httpx.Response(200, text=VTT)
        return httpx.Response(404)


FEED_BODY = rss(
    item("new", "Mon, 24 Nov 2026 08:00:00 GMT", VTT_TAG),
    item("bare", "Mon, 03 Nov 2026 08:00:00 GMT"),
)


def source(web: Web) -> Podcasts:
    return Podcasts(httpx.AsyncClient(transport=httpx.MockTransport(web)), "test")


def test_search_says_which_shows_have_transcripts_and_feeds_are_kept() -> None:
    web = Web(FEED_BODY)
    p = source(web)

    async def scenario() -> None:
        [show] = await p.search("polski", "pl")
        assert (show.title, show.feed, show.transcripts) == ("Polski z Anią", FEED, "most")
        await p.feed(FEED)

    asyncio.run(scenario())
    assert sum(1 for u in web.asked if u == FEED) == 1
    assert "country=pl" in web.asked[0]


def test_an_apple_episode_link_finds_its_episode_in_the_feed() -> None:
    p = source(Web(FEED_BODY))
    feed, picked = asyncio.run(p.from_link("https://podcasts.apple.com/pl/podcast/x/id5?i=99"))
    assert feed.title == "Polski z Anią" and picked == "new"


def test_a_redirect_to_the_servers_own_network_is_refused() -> None:
    p = source(Web(FEED_BODY))
    with pytest.raises(PodcastRefused, match="public internet"):
        asyncio.run(p.feed("https://feeds.example.com/moved"))


def test_a_feed_too_large_is_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(podcast, "MAX_FEED_BYTES", 100)
    with pytest.raises(PodcastRefused, match="too large"):
        asyncio.run(source(Web(FEED_BODY)).feed(FEED))


def engine() -> Engine:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, ENTRIES, NOW, "pl")
    return Engine(conn, None, None, lambda: NOW, random.Random(1), write_translation=Translator())


def test_the_routes_list_preview_add_and_send_the_episode_with_the_text() -> None:
    e = engine()
    p = source(Web(FEED_BODY))
    body: dict[str, Any] = {"language": "pl", "feed": FEED, "guid": "new"}
    with TestClient(create_app(e, "open sesame", None, podcasts=p)) as c:
        listed = c.post("/api/podcasts/episodes", json={"link": FEED}, headers=AUTH).json()
        assert [(x["guid"], x["transcript"]) for x in listed["episodes"]] == [
            ("new", True),
            ("bare", False),
        ]
        assert listed["show"]["title"] == "Polski z Anią" and listed["picked"] is None
        # Every episode says where its audio is, so the phone can play it before it's prepared.
        assert [x["audio"] for x in listed["episodes"]] == [
            "https://cdn.example.com/new.mp3",
            "https://cdn.example.com/bare.mp3",
        ]
        preview = c.post("/api/podcasts/preview", json=body, headers=AUTH)
        assert preview.status_code == 200, preview.json()
        assert preview.json()["lines"] == 2 and preview.json()["seconds"] == 6
        bare = c.post("/api/podcasts/preview", json=body | {"guid": "bare"}, headers=AUTH)
        assert bare.status_code == 422 and "has no transcript" in bare.json()["detail"]
        assert c.post("/api/podcasts", json=body).status_code == 401
        added = c.post("/api/podcasts", json=body, headers=AUTH)
        assert added.status_code == 202
    asyncio.run(settle(e))
    kept = podcast_store.of(e.conn, added.json()["id"])
    assert kept is not None and kept.audio == "https://cdn.example.com/new.mp3"
    assert not e.has_audio(added.json()["id"], 0)
    with TestClient(create_app(e, "open sesame", None, podcasts=p)) as c:
        shelf = c.get("/api/shelf?language=pl", headers=AUTH).json()
        assert shelf["own"][0]["podcast"] == {
            "show": "Polski z Anią",
            "artwork": "https://img.example.com/a.jpg",
            "audio": "https://cdn.example.com/new.mp3",
            "feed": FEED,
            "guid": "new",
            "seconds": 6,
        }
        text = c.get(f"/api/texts/{shelf['own'][0]['id']}", headers=AUTH).json()
        assert (text["podcast"]["feed"], text["podcast"]["guid"]) == (FEED, "new")
        assert text["podcast"]["audio"].endswith("new.mp3") and len(
            text["podcast"]["times"]
        ) == len(text["lines"])
        assert not any(line["audio"] for line in text["lines"])


def test_without_podcasts_set_up_it_says_so() -> None:
    with TestClient(create_app(engine(), "open sesame", None)) as c:
        assert c.get("/api/podcasts/search?language=pl&term=x", headers=AUTH).status_code == 503


class Azure:
    """Azure's fast transcription, scripted: what it was asked, and what it answers."""

    def __init__(self, fail: str = "") -> None:
        self.asked: list[tuple[str, str]] = []
        self.fail = fail

    async def __call__(self, audio_url: str, locale: str) -> Transcription:
        self.asked.append((audio_url, locale))
        if self.fail:
            raise TranscribeFailed(self.fail)
        return Transcription(
            600_000, (Phrase(1000, 3000, "Dzień dobry."), Phrase(4000, 6000, "Poproszę kawę."))
        )


def wait_state(c: TestClient, guid: str) -> dict[str, Any]:
    for _ in range(200):
        got: dict[str, Any] = c.get(
            "/api/podcasts/transcript", params={"feed": FEED, "guid": guid}, headers=AUTH
        ).json()
        if got["state"] != "transcribing":
            return got
        time.sleep(0.01)
    raise AssertionError("still transcribing")


def test_an_episode_without_a_transcript_is_transcribed_once_and_kept() -> None:
    e = engine()
    azure = Azure()
    body: dict[str, Any] = {"language": "pl", "feed": FEED, "guid": "bare"}
    feed = rss(
        item("new", "Mon, 24 Nov 2026 08:00:00 GMT", VTT_TAG),
        item("bare", "Mon, 03 Nov 2026 08:00:00 GMT", duration="31:00"),
    )
    with TestClient(
        create_app(e, "open sesame", None, podcasts=source(Web(feed)), transcribe=azure)
    ) as c:
        listed = c.post("/api/podcasts/episodes", json={"link": FEED}, headers=AUTH).json()
        bare = next(x for x in listed["episodes"] if x["guid"] == "bare")
        assert bare["transcript"] is False and bare["transcribe_usd"] == 0.52
        assert next(x for x in listed["episodes"] if x["guid"] == "new")["transcribe_usd"] is None
        started = c.post("/api/podcasts/transcribe", json=body, headers=AUTH)
        assert started.status_code == 202 and started.json()["state"] == "transcribing"
        assert wait_state(c, "bare") == {"state": "ready", "error": None}
        assert azure.asked == [("https://cdn.example.com/bare.mp3", "pl-PL")]
        # Kept: asked again, it's ready without paying twice, and the list says so.
        again = c.post("/api/podcasts/transcribe", json=body, headers=AUTH).json()
        assert again["state"] == "ready" and len(azure.asked) == 1
        relisted = c.post("/api/podcasts/episodes", json={"link": FEED}, headers=AUTH).json()
        bare = next(x for x in relisted["episodes"] if x["guid"] == "bare")
        assert bare["transcript"] and bare["transcribed"] and bare["transcribe_usd"] is None
        preview = c.post("/api/podcasts/preview", json=body, headers=AUTH)
        assert preview.status_code == 200 and preview.json()["lines"] == 2
    (cost,) = e.conn.execute(
        "SELECT cost_usd FROM call_costs WHERE feature = 'transcribe'"
    ).fetchone()
    assert cost == 0.17  # ten minutes at the estimate


def test_a_failed_transcription_says_why_and_without_azure_it_says_so() -> None:
    e = engine()
    body: dict[str, Any] = {"language": "pl", "feed": FEED, "guid": "bare"}
    azure = Azure(fail="Azure is busy transcribing. Try again in a minute.")
    with TestClient(
        create_app(e, "open sesame", None, podcasts=source(Web(FEED_BODY)), transcribe=azure)
    ) as c:
        c.post("/api/podcasts/transcribe", json=body, headers=AUTH)
        assert wait_state(c, "bare") == {
            "state": "failed",
            "error": "Azure is busy transcribing. Try again in a minute.",
        }
    with TestClient(create_app(e, "open sesame", None, podcasts=source(Web(FEED_BODY)))) as c:
        assert c.post("/api/podcasts/transcribe", json=body, headers=AUTH).status_code == 503
        listed = c.post("/api/podcasts/episodes", json={"link": FEED}, headers=AUTH).json()
        assert all(x["transcribe_usd"] is None for x in listed["episodes"])


def test_an_episode_of_unknown_length_isnt_transcribed_since_its_price_isnt_known() -> None:
    azure = Azure()
    web = Web(rss(item("bare", "Mon, 03 Nov 2026 08:00:00 GMT", duration="")))
    with TestClient(
        create_app(engine(), "open sesame", None, podcasts=source(web), transcribe=azure)
    ) as c:
        [listed] = c.post("/api/podcasts/episodes", json={"link": FEED}, headers=AUTH).json()[
            "episodes"
        ]
        assert listed["transcribe_usd"] is None
        refused = c.post(
            "/api/podcasts/transcribe",
            json={"language": "pl", "feed": FEED, "guid": "bare"},
            headers=AUTH,
        )
        assert refused.status_code == 422 and "how long" in refused.json()["detail"]
    assert azure.asked == []


def test_a_show_says_which_episodes_are_on_the_shelf_and_adding_twice_makes_one() -> None:
    e = engine()
    p = source(Web(FEED_BODY))
    body: dict[str, Any] = {"language": "pl", "feed": FEED, "guid": "new"}
    with TestClient(create_app(e, "open sesame", None, podcasts=p)) as c:
        before = c.post(
            "/api/podcasts/episodes", json={"link": FEED, "language": "pl"}, headers=AUTH
        ).json()
        assert [x["text_id"] for x in before["episodes"]] == [None, None]
        first = c.post("/api/podcasts", json=body, headers=AUTH).json()["id"]
        again = c.post("/api/podcasts", json=body, headers=AUTH).json()["id"]
        assert again == first
        after = c.post(
            "/api/podcasts/episodes", json={"link": FEED, "language": "pl"}, headers=AUTH
        ).json()
        new = next(x for x in after["episodes"] if x["guid"] == "new")
        assert new["text_id"] == first
        other = c.post(
            "/api/podcasts/episodes", json={"link": FEED, "language": "de"}, headers=AUTH
        ).json()
        assert [x["text_id"] for x in other["episodes"]] == [None, None]
    asyncio.run(settle(e))
    with TestClient(create_app(e, "open sesame", None, podcasts=p)) as c:
        done = c.post(
            "/api/podcasts/episodes", json={"link": FEED, "language": "pl"}, headers=AUTH
        ).json()
        assert next(x for x in done["episodes"] if x["guid"] == "new")["preparing"] is False
    # Still being translated: the shelf says so until it's ready.
    assert podcast_store.added(e.conn, FEED, "pl")["new"] == (first, False)
    e.conn.execute("UPDATE texts SET status = 'pending' WHERE id = ?", (first,))
    assert podcast_store.added(e.conn, FEED, "pl")["new"] == (first, True)


def test_an_episodes_notes_become_the_start_of_its_description_without_markup_or_links() -> None:
    notes = b"<description><![CDATA[<p>Rozmowa o <b>kawie</b>. https://example.com/x</p>]]></description>"
    body = FEED_BODY.replace(b"<enclosure", notes + b"<enclosure", 1)
    feed = podcast.parse_feed(body, FEED)
    assert feed.episodes[0].description == "Rozmowa o kawie."


def test_following_a_show_keeps_it_with_the_episode_it_was_seen_at() -> None:
    e = engine()
    p = source(Web(FEED_BODY))
    with TestClient(create_app(e, "open sesame", None, podcasts=p)) as c:
        assert c.get("/api/podcasts/follows", headers=AUTH).json() == {"shows": []}
        assert (
            c.post(
                "/api/podcasts/follow", json={"feed": FEED, "seen_guid": "new", "language": "pl"}
            ).status_code
            == 401
        )
        # The show is named from its own feed, not by what the phone says.
        got = c.post(
            "/api/podcasts/follow",
            json={"feed": FEED, "seen_guid": "new", "language": "pl"},
            headers=AUTH,
        )
        assert got.status_code == 200, got.json()
        assert got.json() == {
            "title": "Polski z Anią",
            "author": got.json()["author"],
            "feed": FEED,
            "artwork": "https://img.example.com/a.jpg",
            "seen_guid": "new",
            "language": "pl",
        }
        # Following again only brings it up to date, and opening it moves where new ones count from.
        c.post(
            "/api/podcasts/follow",
            json={"feed": FEED, "seen_guid": "", "language": "pl"},
            headers=AUTH,
        )
        [only] = c.get("/api/podcasts/follows", headers=AUTH).json()["shows"]
        assert only["seen_guid"] == ""
        seen = c.post("/api/podcasts/seen", json={"feed": FEED, "guid": "new"}, headers=AUTH)
        assert seen.status_code == 204
        assert c.get("/api/podcasts/follows", headers=AUTH).json()["shows"][0]["seen_guid"] == "new"
        # Opening a show that isn't followed changes nothing.
        c.post(
            "/api/podcasts/seen", json={"feed": "https://x.example/f", "guid": "g"}, headers=AUTH
        )
        assert len(c.get("/api/podcasts/follows", headers=AUTH).json()["shows"]) == 1
        gone = c.post("/api/podcasts/unfollow", json={"feed": FEED}, headers=AUTH)
        assert gone.status_code == 204
        assert c.get("/api/podcasts/follows", headers=AUTH).json() == {"shows": []}


def test_a_followed_show_can_be_moved_to_another_language() -> None:
    e = engine()
    p = source(Web(FEED_BODY))
    with TestClient(create_app(e, "open sesame", None, podcasts=p)) as c:
        move = {"feed": FEED, "language": "de"}
        assert c.post("/api/podcasts/move", json=move, headers=AUTH).status_code == 404
        c.post(
            "/api/podcasts/follow",
            json={"feed": FEED, "seen_guid": "new", "language": "pl"},
            headers=AUTH,
        )
        assert c.post("/api/podcasts/move", json=move).status_code == 401
        bad = c.post("/api/podcasts/move", json={**move, "language": "xx"}, headers=AUTH)
        assert bad.status_code == 422
        got = c.post("/api/podcasts/move", json=move, headers=AUTH)
        assert got.status_code == 200 and got.json()["language"] == "de"
        [only] = c.get("/api/podcasts/follows", headers=AUTH).json()["shows"]
        # Only its language changes: where it was last seen stays.
        assert only["language"] == "de" and only["seen_guid"] == "new"
        # Automatic preparing goes with it.
        auto_store.turn_on(e.conn, "podcast", FEED, "de", [], NOW)
        c.post("/api/podcasts/move", json={**move, "language": "pl"}, headers=AUTH)
        assert auto_store.source(e.conn, "podcast", FEED).language == "pl"  # type: ignore[union-attr]


def test_a_show_is_followed_only_from_a_public_address_and_only_so_many() -> None:
    e = engine()
    p = source(Web(FEED_BODY))
    with TestClient(create_app(e, "open sesame", None, podcasts=p)) as c:
        private = c.post(
            "/api/podcasts/follow",
            json={"feed": "http://127.0.0.1/feed.xml", "seen_guid": "", "language": "pl"},
            headers=AUTH,
        )
        assert private.status_code == 422
    for i in range(podcast_store.MAX_FOLLOWS):
        show = podcast_store.Followed(f"https://f.example/{i}", f"Show {i}", "", "", "", "pl")
        podcast_store.follow(e.conn, show, NOW)
    with TestClient(create_app(e, "open sesame", None, podcasts=p)) as c:
        full = c.post(
            "/api/podcasts/follow",
            json={"feed": FEED, "seen_guid": "", "language": "pl"},
            headers=AUTH,
        )
        assert full.status_code == 422 and "up to 40" in full.json()["detail"]
        # A show already followed can still be brought up to date when the list is full.
        podcast_store.follow(
            e.conn,
            podcast_store.Followed("https://f.example/0", "New name", "", "", "g", "pl"),
            NOW,
        )
        assert podcast_store.follows(e.conn)[0].title == "New name"


def test_known_scores_episodes_as_the_preview_does_and_keeps_them_until_the_deck_changes() -> None:
    e = engine()
    web = Web(FEED_BODY)
    with TestClient(create_app(e, "open sesame", None, podcasts=source(web))) as c:
        body: dict[str, Any] = {"language": "pl", "feed": FEED, "guids": ["new", "bare", "gone"]}
        assert c.post("/api/podcasts/known", json=body).status_code == 401
        got = c.post("/api/podcasts/known", json=body, headers=AUTH)
        assert got.status_code == 200, got.json()
        preview = c.post(
            "/api/podcasts/preview",
            json={"language": "pl", "feed": FEED, "guid": "new"},
            headers=AUTH,
        ).json()
        # No transcript, or not in the feed: nothing to score.
        assert got.json()["episodes"] == [
            {"guid": "new", "coverage": preview["coverage"]},
            {"guid": "bare", "coverage": None},
            {"guid": "gone", "coverage": None},
        ]
        read = sum(1 for u in web.asked if u.endswith(".vtt"))
        c.post("/api/podcasts/known", json=body, headers=AUTH)
        assert sum(1 for u in web.asked if u.endswith(".vtt")) == read
        # A new snapshot of the deck scores it again.
        store.save_snapshot(e.conn, ENTRIES[:1], NOW.replace(hour=NOW.hour + 1), "pl")
        c.post("/api/podcasts/known", json=body, headers=AUTH)
        assert sum(1 for u in web.asked if u.endswith(".vtt")) == read + 1
        too_many = body | {"guids": [str(i) for i in range(11)]}
        assert c.post("/api/podcasts/known", json=too_many, headers=AUTH).status_code == 422


PATREON = "https://www.patreon.com/rss/show?auth=secret"


def refusing(url: str, browser: podcast.BrowserGet | None) -> Podcasts:
    """A site that answers 403 to a plain request, as Cloudflare does to Python's handshake."""

    def web(request: httpx.Request) -> httpx.Response:
        return httpx.Response(403)

    return Podcasts(httpx.AsyncClient(transport=httpx.MockTransport(web)), "test", browser)


def test_a_site_that_refuses_a_plain_request_is_asked_again_as_a_browser() -> None:
    asked: list[str] = []

    async def browser(url: str, most: int) -> podcast.Answer:
        asked.append(url)
        return 200, None, FEED_BODY

    feed = asyncio.run(refusing(PATREON, browser).feed(PATREON))
    assert feed.title == "Polski z Anią" and asked == [PATREON]


def test_a_browser_request_that_is_refused_too_says_what_the_site_answered() -> None:
    async def browser(url: str, most: int) -> podcast.Answer:
        return 403, None, b""

    with pytest.raises(PodcastRefused, match="answered 403"):
        asyncio.run(refusing(PATREON, browser).feed(PATREON))
    with pytest.raises(PodcastRefused, match="answered 403"):
        asyncio.run(refusing(PATREON, None).feed(PATREON))


def test_a_browser_requests_redirect_to_the_servers_own_network_is_refused() -> None:
    async def browser(url: str, most: int) -> podcast.Answer:
        return 302, "http://10.0.0.5/feed", b""

    with pytest.raises(PodcastRefused, match="public internet"):
        asyncio.run(refusing(PATREON, browser).feed(PATREON))


def test_marking_episodes_played_is_listed_with_the_show_and_is_not_a_reading() -> None:
    e = engine()
    p = source(Web(FEED_BODY))
    body: dict[str, Any] = {"language": "pl", "feed": FEED, "guid": "new"}
    with TestClient(create_app(e, "open sesame", None, podcasts=p)) as c:
        c.post("/api/podcasts", json=body, headers=AUTH)
        listed = c.post("/api/podcasts/episodes", json={"link": FEED}, headers=AUTH).json()
        assert [x["marked"] for x in listed["episodes"]] == [False, False]
        mark = {"kind": "episode", "source": FEED, "items": ["new", "gone"], "on": True}
        assert c.post("/api/marks", json=mark, headers=AUTH).json() == {"changed": 2}
        listed = c.post(
            "/api/podcasts/episodes", json={"link": FEED, "language": "pl"}, headers=AUTH
        ).json()
        assert {x["guid"]: x["marked"] for x in listed["episodes"]}["new"] is True
        assert sum(x["marked"] for x in listed["episodes"]) == 1
        [item] = c.get("/api/media?kind=episode&language=pl", headers=AUTH).json()["items"]
        assert (item["feed"], item["guid"], item["marked"]) == (FEED, "new", True)
        # Another show's episode with the same guid is not marked.
        other = c.get("/api/marks?kind=episode&source=https://other.example/x.xml", headers=AUTH)
        assert other.json() == {"marks": []}
        off = {**mark, "on": False}
        assert c.post("/api/marks", json=off, headers=AUTH).json() == {"changed": 2}
    assert e.conn.execute("SELECT COUNT(*) FROM readings").fetchone() == (0,)


def test_a_phrase_with_word_times_is_cut_at_its_pauses() -> None:
    words = (
        Word(0, 500, "猫"),
        Word(520, 1000, "と"),
        Word(2000, 2400, "犬"),
        Word(2400, 3000, "です"),
    )
    cues = podcast.cues_of(Transcription(3000, (Phrase(0, 3000, "猫と犬です", words),)), "ja")
    # A cue after a pause starts a little before its first word.
    assert [(c.start_ms, c.end_ms, c.text) for c in cues] == [
        (0, 1000, "猫と"),
        (1900, 3000, "犬です"),
    ]
    # A spaced language keeps its spaces, and a phrase with no word times is kept whole.
    assert (
        podcast.cues_of(
            Transcription(900, (Phrase(0, 900, "a b", (Word(0, 400, "a"), Word(450, 900, "b"))),)),
            "pl",
        )[0].text
        == "a b"
    )
    assert podcast.cues_of(Transcription(900, (Phrase(0, 900, "a  b"),)), "pl") == [
        Cue(0, 900, "a b")
    ]


def test_thai_has_a_cue_for_each_word_so_its_lines_start_where_one_does() -> None:
    words = (
        Word(300, 500, "คน"),
        Word(500, 900, "ไทย"),
        Word(920, 1400, "เยอะ"),
        Word(3000, 3300, "ไป"),
    )
    found = Transcription(
        4000, (Phrase(300, 1400, "คนไทยเยอะ", words[:3]), Phrase(3000, 3300, "ไป", words[3:]))
    )
    # In a short quiet a cue starts halfway through it, and where there's none exactly at its word.
    assert podcast.cues_of(found, "th") == [
        Cue(200, 500, "คน"),
        Cue(500, 900, "ไทย"),
        Cue(910, 1400, "เยอะ"),
        Cue(2900, 3300, "ไป"),
    ]


def test_a_long_run_of_words_with_no_pause_is_cut_by_length() -> None:
    words = tuple(Word(i * 300, i * 300 + 290, "かな" * 3) for i in range(20))
    found = Transcription(6000, (Phrase(0, 6000, "".join(w.text for w in words), words),))
    cues = podcast.cues_of(found, "ja")
    assert len(cues) > 1
    assert all(len(c.text) <= podcast.WORD_GROUP_CHARS for c in cues)
    assert [c.start_ms for c in cues] == sorted(c.start_ms for c in cues)


def test_each_word_azure_heard_is_kept_with_its_time() -> None:
    words = (Word(0, 400, "a"), Word(450, 900, "b"))
    found = Transcription(2000, (Phrase(0, 900, "a b", words), Phrase(1500, 2000, "c d")))
    heard = [Cue(0, 400, "a"), Cue(425, 900, "b"), Cue(1400, 2000, "c d")]
    assert podcast.words_of(found) == heard
    cues = podcast.cues_of(found, "pl")
    assert [c.text for c in cues] == ["a b", "c d"]
    conn = engine().conn
    podcast_store.keep_transcript(conn, FEED, "1", cues, heard, 0.1, NOW)
    assert podcast_store.transcript(conn, FEED, "1") == cues
    assert podcast_store.words(conn, FEED, "1") == heard
    # One made before the words were kept gives its cues.
    conn.execute("UPDATE podcast_transcripts SET words = NULL")
    assert podcast_store.words(conn, FEED, "1") == cues
    assert podcast_store.words(conn, FEED, "2") == []


def test_an_episode_azure_transcribed_is_sent_with_each_words_time() -> None:
    e = engine()
    said = ("คน", "ไทย", "ชอบ", "ไป", "ชายหาด")
    words = tuple(Word(1000 + i * 300, 1300 + i * 300, w) for i, w in enumerate(said))
    found = Transcription(4000, (Phrase(1000, 2500, "".join(said), words),))
    cues = podcast.cues_of(found, "th")
    episode = podcast.Episode("1", "At the beach", NOW, 4, "https://cdn.example.com/a.mp3", None)
    feed = podcast.Feed(FEED, "A show", "A host", "", (episode,))

    async def scenario() -> None:
        podcast_store.keep_transcript(e.conn, FEED, "1", cues, podcast.words_of(found), 0.1, NOW)
        heard = e.add_podcast("th", feed, episode, cues)
        # The show's own transcript isn't kept, so its lines are lit whole.
        written = e.add_podcast("th", feed, replace(episode, guid="2"), cues)
        await settle(e)
        for text_id, known in ((heard, True), (written, False)):
            text = store.get_text(e.conn, text_id)
            assert text is not None
            [line] = rendered_text(text, e)["lines"]
            times = [w["time"] for w in line["words"] if "time" in w]
            assert bool(times) is known
            if known:
                # From where the line starts, a little before คน is heard: the two are one word here.
                assert times[0] == [0, 700] and times[-1][1] == 1600

    asyncio.run(scenario())


def test_an_episode_asked_to_be_added_is_on_listen_once_its_transcribed() -> None:
    e = engine()
    body: dict[str, Any] = {"language": "pl", "feed": FEED, "guid": "bare", "add": True}
    feed = rss(item("bare", "Mon, 03 Nov 2026 08:00:00 GMT", duration="31:00"))
    with TestClient(
        create_app(e, "open sesame", None, podcasts=source(Web(feed)), transcribe=Azure())
    ) as c:
        listed = c.post(
            "/api/podcasts/episodes", json={"link": FEED, "language": "pl"}, headers=AUTH
        ).json()
        assert listed["episodes"][0]["translate_usd"] > 0
        c.post("/api/podcasts/transcribe", json=body, headers=AUTH)
        assert wait_state(c, "bare")["state"] == "ready"
        added = podcast_store.added(e.conn, FEED, "pl")
        assert "bare" in added
        # The app's own add afterwards finds it rather than making a second.
        again = c.post("/api/podcasts", json=body, headers=AUTH)
        assert again.json()["id"] == added["bare"][0]
