"""The video and podcast tools against a scripted Read & Listen server: no Anki needed."""

from __future__ import annotations

import json

import httpx
import pytest
from mcp import Client
from mcp.server.mcpserver import MCPServer

from conftest import call, call_error
from franki_mcp import media
from franki_mcp.reader import ReaderClient, ReaderSettings

pytestmark = pytest.mark.anyio

A, B, C = "aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc"
FEED = "https://feeds.example.com/polski.xml"
PLAYLIST = {"kind": "playlist", "source": "PL" + "x" * 20, "language": "th", "title": "Thai algorithm", "author": "Mai", "thumbnail": "", "seen": [A, B, C]}
CHANNEL = {"kind": "channel", "source": "UC" + "y" * 22, "language": "th", "title": "Thai Street", "author": "", "thumbnail": "", "seen": [C]}
SHOW = {"title": "Cześć", "author": "Ania", "feed": FEED, "artwork": "", "seen_guid": "", "language": "pl"}


def item(**over):
    base = {"kind": "video", "text_id": 1, "language": "th", "title": "A title", "from_name": "Mai", "video_id": A, "feed": None, "guid": None,
            "status": "ready", "added_at": "2026-12-01T00:00:00+00:00", "finished_at": None, "readings": 0, "published": None, "marked": False}
    return {**base, **over}


class Scripted:
    """A Read & Listen server's answers, and the requests it was sent."""

    def __init__(self):
        self.marks: list[dict] = []
        self.read: list[str] = []  # the feeds asked for
        self.media = {"video": [item(video_id=B, text_id=2, title="Second", published="2026-03-14", finished_at="2026-12-02T00:00:00+00:00", readings=1)],
                      "episode": []}
        self.marked_videos: set[str] = {C}
        self.marked_guids: set[str] = set()
        self.episodes = [
            {"guid": "g2", "title": "Two", "published": "2026-12-02T00:00:00+00:00", "seconds": 600, "transcript": True, "text_id": None, "preparing": False, "marked": False},
            {"guid": "g1", "title": "One", "published": "2026-12-01T00:00:00+00:00", "seconds": 300, "transcript": True, "text_id": 9, "preparing": False, "marked": False},
        ]

    def handler(self, request: httpx.Request) -> httpx.Response:
        path = request.url.path
        body = json.loads(request.content) if request.content else {}
        if path == "/api/videos/follows":
            return httpx.Response(200, json={"follows": [PLAYLIST, CHANNEL]})
        if path == "/api/podcasts/follows":
            return httpx.Response(200, json={"shows": [SHOW]})
        if path == "/api/auto-prepare":
            return httpx.Response(200, json={"limit_usd": 5.0, "spent_usd": 1.25, "sources": [{"kind": "playlist", "source": PLAYLIST["source"], "language": "th"}]})
        if path == "/api/videos/shelf":
            on = [{"video_id": B, "text_id": 2, "preparing": False, "watched": True}] if B in body["ids"] else []
            return httpx.Response(200, json={"videos": on, "marked": [i for i in body["ids"] if i in self.marked_videos]})
        if path == "/api/media":
            kind = request.url.params["kind"]
            return httpx.Response(200, json={"items": self.media[kind]})
        if path == "/api/marks" and request.method == "GET":
            return httpx.Response(200, json={"marks": [{"source": "", "item": i, "marked_at": "2026-12-03T00:00:00+00:00"} for i in sorted(self.marked_videos)]})
        if path == "/api/marks":
            self.marks.append(body)
            have = self.marked_videos if body["kind"] == "video" else self.marked_guids
            before = set(have)
            (have.update if body["on"] else have.difference_update)(body["items"])
            return httpx.Response(200, json={"changed": len(before ^ have)})
        if path == "/api/podcasts/episodes":
            self.read.append(body["link"])
            return httpx.Response(200, json={"show": {"title": "Cześć", "author": "Ania", "feed": FEED, "artwork": ""}, "picked": None,
                                             "episodes": [{**e, "marked": e["guid"] in self.marked_guids} for e in self.episodes]})
        return httpx.Response(404, json={"detail": "Not Found"})


def server(fake: Scripted) -> MCPServer:
    s = MCPServer("test")
    media.register(s, ReaderClient(ReaderSettings("http://reader:8080", "open sesame"), httpx.AsyncClient(transport=httpx.MockTransport(fake.handler))))
    return s


def test_reads_a_video_id_out_of_the_links_people_paste():
    for given in (A, f"https://www.youtube.com/watch?v={A}&list=PLabc", f"https://youtu.be/{A}?si=x", f"youtube.com/shorts/{A}", f"https://music.youtube.com/watch?v={A}"):
        assert media.video_id_of(given) == A, given
    assert media.video_id_of("https://vimeo.com/123456789012") is None
    assert media.video_id_of("not a video") is None


async def test_lists_what_is_followed_with_how_far_each_playlist_is():
    async with Client(server(Scripted())) as c:
        got = await call(c, "list_followed_media")
        [thai, street] = got["playlists"]
        assert (thai["title"], thai["listed"], thai["on_listen"], thai["watched"], thai["automatic"]) == ("Thai algorithm", 3, 1, 2, True)
        assert (street["listed"], street["watched"], street["automatic"]) == (1, 1, False)
        assert got["shows"] == [{"title": "Cześć", "author": "Ania", "language": "pl", "feed": FEED, "automatic": False}]
        assert (await call(c, "list_followed_media", language="pl"))["playlists"] == []


async def test_lists_a_playlists_videos_by_the_name_it_was_given():
    async with Client(server(Scripted())) as c:
        got = await call(c, "list_videos", playlist="thai alg")
        assert got["playlist"] == "Thai algorithm" and got["listed"] == 3
        by_id = {v["video_id"]: v for v in got["videos"]}
        assert [v["position"] for v in got["videos"]] == [1, 2, 3]
        assert (by_id[A]["watched"], by_id[A]["on_listen"], by_id[A]["title"]) == (None, "no", None)
        assert (by_id[B]["watched"], by_id[B]["on_listen"], by_id[B]["title"]) == ("finished", "yes", "Second")
        assert (by_id[B]["published"], by_id[A]["published"]) == ("2026-03-14", None)
        assert by_id[C]["watched"] == "marked"
        unwatched = await call(c, "list_videos", playlist="thai alg", watched="no")
        assert [v["video_id"] for v in unwatched["videos"]] == [A]
        # Two followed names share "Thai": the caller is told which to pick from.
        assert "more than one" in await call_error(c, "list_videos", playlist="Thai")
        assert "No followed channel or playlist matches" in await call_error(c, "list_videos", playlist="Polish")
        assert "between 1 and 500" in await call_error(c, "list_videos", limit=0)


async def test_lists_the_videos_on_the_shelf_when_no_playlist_is_named():
    async with Client(server(Scripted())) as c:
        got = await call(c, "list_videos", language="th")
        [video] = got["videos"]
        assert (video["video_id"], video["watched"], video["last_finished_at"]) == (B, "finished", "2026-12-02T00:00:00+00:00")
        assert video["published"] == "2026-03-14"


async def test_marks_a_playlists_unwatched_videos_and_leaves_one_watched_to_the_end_alone():
    fake = Scripted()
    async with Client(server(fake)) as c:
        got = await call(c, "mark_videos_watched", playlist="thai alg")
        # B was watched to the end in Watch and C was marked: only A is new.
        assert got == {"changed": 1, "already": 1, "finished_in_watch": 1, "video_ids": [A], "watched": True}
        assert fake.marks == [{"kind": "video", "items": [A, C], "on": True}]
        assert fake.marked_videos == {A, C}


async def test_marks_the_first_few_videos_of_a_playlist_and_videos_by_link_and_takes_marks_off():
    fake = Scripted()
    async with Client(server(fake)) as c:
        got = await call(c, "mark_videos_watched", playlist=PLAYLIST["source"], first=1)
        assert got["video_ids"] == [A] and fake.marks[-1]["items"] == [A]
        got = await call(c, "mark_videos_watched", video_ids=[f"https://youtu.be/{C}?si=1", C])
        assert (got["changed"], got["already"], got["video_ids"]) == (0, 1, [])
        got = await call(c, "mark_videos_watched", video_ids=[A, C], watched=False)
        assert (got["changed"], got["video_ids"]) == (2, [A, C]) and fake.marked_videos == set()
        # Watched to the end in Watch can't be taken off here, and says so.
        got = await call(c, "mark_videos_watched", video_ids=[B], watched=False)
        assert got["finished_in_watch"] == 1


async def test_refuses_a_bad_selection_before_changing_anything():
    fake = Scripted()
    async with Client(server(fake)) as c:
        assert "either video_ids or playlist" in await call_error(c, "mark_videos_watched")
        assert "either video_ids or playlist" in await call_error(c, "mark_videos_watched", video_ids=[A], playlist="thai alg")
        assert "isn't a YouTube video's id or link" in await call_error(c, "mark_videos_watched", video_ids=[A, "nope"])
        assert "goes with playlist" in await call_error(c, "mark_videos_watched", video_ids=[A], first=2)
        assert "goes with playlist" in await call_error(c, "mark_videos_watched", playlist="thai alg", first=0)
    assert fake.marks == []


async def test_lists_a_shows_episodes_with_which_are_played_and_which_are_prepared():
    fake = Scripted()
    fake.marked_guids = {"g1"}
    fake.media["episode"] = [item(kind="episode", video_id=None, feed=FEED, guid="g2", text_id=3, finished_at="2026-12-04T00:00:00+00:00", language="pl")]
    async with Client(server(fake)) as c:
        got = await call(c, "list_podcast_episodes", show="cze")
        assert (got["show"], got["feed"], got["language"], got["episodes_in_feed"]) == ("Cześć", FEED, "pl", 2)
        assert [(e["guid"], e["played"], e["on_listen"]) for e in got["episodes"]] == [("g2", "finished", "no"), ("g1", "marked", "yes")]
        unplayed = await call(c, "list_podcast_episodes", show="cze", played="no")
        assert unplayed["episodes"] == [] and unplayed["matching"] == 0
        assert (await call(c, "list_podcast_episodes", show=FEED))["matching"] == 2
        assert (await call(c, "list_podcast_episodes", show=FEED, language="pl"))["matching"] == 2
        assert "No followed show" in await call_error(c, "list_podcast_episodes", show="Deutsch")


async def test_only_a_followed_shows_feed_is_read():
    fake = Scripted()
    other = "https://feeds.example.com/another.xml"
    async with Client(server(fake)) as c:
        for asked in ({"show": other}, {"show": other, "language": "pl"}, {"show": f"{FEED}?more=1"}, {"show": FEED, "language": "th"}):
            for tool, how in (("list_podcast_episodes", {}), ("mark_episodes_played", {"all_episodes": True})):
                refused = await call_error(c, tool, **asked, **how)
                assert "isn't the feed of a show the user follows" in refused and "follow it in Franki" in refused
        assert fake.read == [] and fake.marks == []
        # The followed show's own address is what's asked for, however it was written.
        await call(c, "list_podcast_episodes", show=FEED.upper())
        assert fake.read == [FEED]


async def test_marks_episodes_played_by_guid_or_through_one_or_all_of_the_feed():
    fake = Scripted()
    async with Client(server(fake)) as c:
        got = await call(c, "mark_episodes_played", show="cze", guids=["g1"])
        assert (got["changed"], got["guids"]) == (1, ["g1"])
        assert fake.marks[-1] == {"kind": "episode", "source": FEED, "items": ["g1"], "on": True}
        # The feed lists newest first, so "through" an episode is it and every older one.
        got = await call(c, "mark_episodes_played", show="cze", through_guid="g2")
        assert (got["changed"], got["already"], got["guids"]) == (1, 1, ["g2"])
        # From the show's first episode up to the one named, and the range says which.
        assert got["range"] == {"count": 2, "first": {"guid": "g1", "title": "One", "published": "2026-12-01T00:00:00+00:00"},
                                "last": {"guid": "g2", "title": "Two", "published": "2026-12-02T00:00:00+00:00"}}
        # Not including the one named: only what came before it.
        fake.marked_guids.clear()
        got = await call(c, "mark_episodes_played", show="cze", through_guid="g2", inclusive=False)
        assert (got["guids"], got["range"]["count"], got["range"]["last"]["guid"]) == (["g1"], 1, "g1")
        assert "no episodes to change" in await call_error(c, "mark_episodes_played", show="cze", through_guid="g1", inclusive=False)
        fake.marked_guids = {"g1", "g2"}
        got = await call(c, "mark_episodes_played", show="cze", all_episodes=True, played=False)
        assert (got["changed"], got["guids"]) == (2, ["g2", "g1"])
        assert "exactly one" in await call_error(c, "mark_episodes_played", show="cze")
        assert "exactly one" in await call_error(c, "mark_episodes_played", show="cze", guids=["g1"], all_episodes=True)
        assert "Not in Cześć's feed: nope" in await call_error(c, "mark_episodes_played", show="cze", guids=["g1", "nope"])
        assert "isn't in Cześć's feed" in await call_error(c, "mark_episodes_played", show="cze", through_guid="nope")


async def test_an_episode_listened_to_the_end_in_watch_is_left_alone_when_marking():
    fake = Scripted()
    fake.media["episode"] = [item(kind="episode", video_id=None, feed=FEED, guid="g2", finished_at="2026-12-04T00:00:00+00:00")]
    async with Client(server(fake)) as c:
        got = await call(c, "mark_episodes_played", show="cze", all_episodes=True)
        assert (got["changed"], got["finished_in_watch"], got["guids"]) == (1, 1, ["g1"])
        assert fake.marks[-1]["items"] == ["g1"]


async def test_lists_prepared_episodes_and_the_months_automatic_spending():
    fake = Scripted()
    fake.media["episode"] = [item(kind="episode", video_id=None, feed=FEED, guid="g1", text_id=4, from_name="Cześć", marked=True, readings=2, language="pl")]
    async with Client(server(fake)) as c:
        got = await call(c, "list_prepared_episodes")
        assert got["episodes"][0]["played"] == "marked" and got["episodes"][0]["show"] == "Cześć" and got["episodes"][0]["readings"] == 2
        # Its date comes from the show's feed.
        assert got["episodes"][0]["published"] == "2026-12-01T00:00:00+00:00"
        assert (await call(c, "list_prepared_episodes", played="yes"))["matching"] == 1
        assert (await call(c, "list_prepared_episodes", played="no"))["matching"] == 0
        spend = await call(c, "auto_prepare_status")
        assert (spend["limit_usd"], spend["spent_usd"], spend["left_usd"]) == (5.0, 1.25, 3.75)
        assert spend["sources"] == [{"kind": "playlist", "title": "Thai algorithm", "language": "th"}]
