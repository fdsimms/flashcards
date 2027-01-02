"""Automatic preparing (auto_prepare.py): followed shows' new episodes and channels' and playlists' new
videos, prepared without a tap within the month's limit."""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from franki_speech.transcribe import TranscribeFailed, Transcription
from test_own_text import AUTH, NOW, settle
from test_podcast import FEED, VTT_TAG, Azure, Web, engine, item, rss, source
from test_video import CHANNEL, ID, sent

from franki_reader import auto_prepare, auto_store, store
from franki_reader.app import create_app
from franki_reader.podcast import PodcastRefused, Podcasts
from franki_reader.study_day import study_month_start

OLD = item("old", "Mon, 03 Nov 2026 08:00:00 GMT", VTT_TAG)
NEW = item("new", "Mon, 24 Nov 2026 08:00:00 GMT", VTT_TAG)
BARE = item("bare", "Tue, 25 Nov 2026 07:00:00 GMT", duration="10:00")


def texts(e: Any) -> list[tuple[str, str]]:
    return e.conn.execute("SELECT title, status FROM texts ORDER BY id").fetchall()  # type: ignore[no-any-return]


def test_only_a_followed_shows_episodes_from_after_it_was_turned_on_are_prepared() -> None:
    e = engine()
    web = Web(rss(OLD))
    p = source(web)
    azure = Azure()
    on = {"kind": "podcast", "source": FEED, "language": "pl", "on": True}
    with TestClient(create_app(e, "open sesame", None, podcasts=p, transcribe=azure)) as c:
        # Not followed: nothing to turn on.
        refused = c.post("/api/auto-prepare/source", json=on, headers=AUTH)
        assert refused.status_code == 422 and "Follow it first" in refused.json()["detail"]
        c.post(
            "/api/podcasts/follow",
            json={"feed": FEED, "seen_guid": "", "language": "pl"},
            headers=AUTH,
        )
        assert c.post("/api/auto-prepare/source", json=on, headers=AUTH).status_code == 204
        state = c.get("/api/auto-prepare", headers=AUTH).json()
        assert state["sources"] == [{"kind": "podcast", "source": FEED, "language": "pl"}]
        assert (state["limit_usd"], state["spent_usd"]) == (10.0, 0)

        # The episode there when it was turned on is left; two come out, one with no transcript.
        web.feed = rss(BARE, NEW, OLD)
        p._feeds.clear()
        asyncio.run(e_pass(c, e))
        assert sorted(t for t, _ in texts(e)) == ["Odcinek bare", "Odcinek new"]
        assert azure.asked == [("https://cdn.example.com/bare.mp3", "pl-PL")]
        decided = auto_store.considered(e.conn, "podcast", FEED)
        assert decided == {"old": "before", "new": "prepared", "bare": "prepared"}
        spent = c.get("/api/auto-prepare", headers=AUTH).json()["spent_usd"]
        assert spent > 0.17  # the transcript (ten minutes) and both translations

        # A second pass prepares nothing again.
        asyncio.run(e_pass(c, e))
        assert len(texts(e)) == 2 and len(azure.asked) == 1

        # Both finished texts are on the recent list, newest first, with their show.
        recent = c.get("/api/auto-prepare/recent", headers=AUTH).json()["texts"]
        assert sorted(t["title"] for t in recent) == ["Odcinek bare", "Odcinek new"]
        assert {t["kind"] for t in recent} == {"episode"} and all(t["source"] for t in recent)

        # Unfollowing turns it off.
        c.post("/api/podcasts/unfollow", json={"feed": FEED}, headers=AUTH)
        assert c.get("/api/auto-prepare", headers=AUTH).json()["sources"] == []


async def e_pass(c: TestClient, e: Any) -> None:
    await c.app.state.auto.podcasts_pass()  # type: ignore[attr-defined]
    await settle(e)


def test_the_months_limit_leaves_an_episode_and_a_new_month_doesnt_go_back_to_it() -> None:
    e = engine()
    web = Web(rss(OLD))
    p = source(web)
    with TestClient(create_app(e, "open sesame", None, podcasts=p)) as c:
        c.post(
            "/api/podcasts/follow",
            json={"feed": FEED, "seen_guid": "", "language": "pl"},
            headers=AUTH,
        )
        on = {"kind": "podcast", "source": FEED, "language": "pl", "on": True}
        c.post("/api/auto-prepare/source", json=on, headers=AUTH)
        patched = c.patch("/api/settings", json={"auto_prepare_usd": 0}, headers=AUTH)
        assert patched.status_code == 200 and patched.json()["auto_prepare_usd"] == 0
        web.feed = rss(NEW, OLD)
        p._feeds.clear()
        asyncio.run(e_pass(c, e))
        assert texts(e) == []
        assert auto_store.considered(e.conn, "podcast", FEED)["new"] == "limit"
        # Raising the limit later prepares only what comes out after.
        c.patch("/api/settings", json={"auto_prepare_usd": 20}, headers=AUTH)
        asyncio.run(e_pass(c, e))
        assert texts(e) == []


def test_without_azure_an_episode_with_no_transcript_is_left_saying_why() -> None:
    e = engine()
    web = Web(rss(OLD))
    p = source(web)
    with TestClient(create_app(e, "open sesame", None, podcasts=p)) as c:
        c.post(
            "/api/podcasts/follow",
            json={"feed": FEED, "seen_guid": "", "language": "pl"},
            headers=AUTH,
        )
        on = {"kind": "podcast", "source": FEED, "language": "pl", "on": True}
        c.post("/api/auto-prepare/source", json=on, headers=AUTH)
        web.feed = rss(BARE, OLD)
        p._feeds.clear()
        asyncio.run(e_pass(c, e))
    assert texts(e) == []
    assert "has no transcript" in auto_store.considered(e.conn, "podcast", FEED)["bare"]


def test_a_followed_channels_new_videos_are_prepared_from_the_subtitles_the_phone_sends() -> None:
    e = engine()
    follow = {
        "kind": "channel",
        "source": CHANNEL,
        "language": "th",
        "title": "Thai Street",
        "seen": [],
    }
    video = {"kind": "channel", "source": CHANNEL, "link": f"https://youtu.be/{ID}"}
    with TestClient(create_app(e, "open sesame", None)) as c:
        on = {"kind": "channel", "source": CHANNEL, "language": "th", "on": True}
        assert c.post("/api/auto-prepare/source", json=on, headers=AUTH).status_code == 422
        c.post("/api/videos/follow", json=follow, headers=AUTH)
        there = {**on, "there": ["AAAAAAAAAAA"]}
        assert c.post("/api/auto-prepare/source", json=there, headers=AUTH).status_code == 204
        ask = {"kind": "channel", "source": CHANNEL, "ids": ["AAAAAAAAAAA", ID, ID]}
        found = c.post("/api/auto-prepare/new-videos", json=ask, headers=AUTH).json()
        assert found == {"ids": [ID], "room": True}

        got = c.post("/api/auto-prepare/video", json={**video, "captions": sent()}, headers=AUTH)
        assert got.status_code == 200, got.json()
        assert got.json()["outcome"] == "prepared" and got.json()["id"] is not None
        # Sent again, it isn't made twice, and it isn't new any more.
        again = c.post("/api/auto-prepare/video", json={**video, "captions": sent()}, headers=AUTH)
        assert again.json() == {"outcome": "prepared", "id": None}
        assert c.post("/api/auto-prepare/new-videos", json=ask, headers=AUTH).json()["ids"] == []

        # One the phone couldn't read subtitles for is kept with why, and not asked about again.
        other = {**video, "link": "https://youtu.be/BBBBBBBBBBB", "refused": "No Thai subtitles."}
        left = c.post("/api/auto-prepare/video", json=other, headers=AUTH).json()
        assert left == {"outcome": "No Thai subtitles.", "id": None}

        # Unfollowed, nothing more is prepared from it.
        c.post("/api/videos/unfollow", json={"kind": "channel", "source": CHANNEL}, headers=AUTH)
        gone = c.post("/api/auto-prepare/video", json={**video, "captions": sent()}, headers=AUTH)
        assert gone.status_code == 422
    asyncio.run(settle(e))
    assert len(texts(e)) == 1


def test_a_video_over_the_months_limit_is_left() -> None:
    e = engine()
    store.save_settings(e.conn, store.Settings(language="th", auto_prepare_usd=0))
    follow = {"kind": "playlist", "source": "PLk1fjOl39-50kWobutO8NVFzbw9PHtbbg", "language": "th"}
    with TestClient(create_app(e, "open sesame", None)) as c:
        c.post("/api/videos/follow", json={**follow, "title": "Kru Wee", "seen": []}, headers=AUTH)
        c.post("/api/auto-prepare/source", json={**follow, "on": True}, headers=AUTH)
        ask = {**follow, "ids": [ID]}
        assert (
            c.post("/api/auto-prepare/new-videos", json=ask, headers=AUTH).json()["room"] is False
        )
        body = {"kind": "playlist", "source": follow["source"], "link": ID, "captions": sent()}
        got = c.post("/api/auto-prepare/video", json=body, headers=AUTH).json()
        assert got == {"outcome": "limit", "id": None}
    assert texts(e) == []


def test_the_month_starts_on_its_first_study_day_in_the_owners_zone() -> None:
    zone = ZoneInfo("Asia/Bangkok")  # UTC+7
    # 1 December, 02:00 in Bangkok is still 30 November's study day (it starts at 4 AM).
    assert study_month_start(datetime(2026, 11, 30, 19), 4, zone) == datetime(2026, 10, 31, 21)
    assert study_month_start(datetime(2026, 11, 30, 22), 4, zone) == datetime(2026, 11, 30, 21)


def test_spent_counts_a_texts_own_cost_once_its_made_and_its_estimate_until_then() -> None:
    e = engine()
    auto_store.spend(e.conn, NOW, transcribe_usd=0.5)
    auto_store.spend(e.conn, NOW, text_id=999, estimate_usd=0.25)  # gone: its estimate
    assert auto_store.spent_since(e.conn, NOW) == 0.75
    assert auto_store.spent_since(e.conn, datetime(2027, 1, 1)) == 0


@asynccontextmanager
async def web_client(app: FastAPI) -> AsyncIterator[httpx.AsyncClient]:
    """A client on the test's own event loop, for requests that overlap."""
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test", headers=AUTH
    ) as c:
        yield c


def followed(app: FastAPI) -> None:
    """The show followed and set to prepare its new episodes."""
    with TestClient(app) as c:
        follow = {"feed": FEED, "seen_guid": "", "language": "pl"}
        c.post("/api/podcasts/follow", json=follow, headers=AUTH)
        on = {"kind": "podcast", "source": FEED, "language": "pl", "on": True}
        assert c.post("/api/auto-prepare/source", json=on, headers=AUTH).status_code == 204


def slow_source(web: Web) -> Podcasts:
    """`source`, with a site that takes a moment, so requests asked at once overlap."""

    async def answer(request: httpx.Request) -> httpx.Response:
        await asyncio.sleep(0.05)
        return web(request)

    return Podcasts(httpx.AsyncClient(transport=httpx.MockTransport(answer)), "test")


class HeldAzure(Azure):
    """Azure taking its time: each call waits for `gate`."""

    def __init__(self, fail: str = "") -> None:
        super().__init__(fail)
        self.gate = asyncio.Event()

    async def __call__(self, audio_url: str, locale: str) -> Transcription:
        await self.gate.wait()
        return await super().__call__(audio_url, locale)


def test_a_tap_and_the_pass_share_one_transcript_and_one_text() -> None:
    e = engine()
    web = Web(rss(OLD))
    p = source(web)
    azure = HeldAzure()
    app = create_app(e, "open sesame", None, podcasts=p, transcribe=azure)
    followed(app)
    web.feed = rss(BARE, OLD)
    p._feeds.clear()
    body = {"language": "pl", "feed": FEED, "guid": "bare"}
    which = {"feed": FEED, "guid": "bare"}

    async def scenario() -> None:
        async with web_client(app) as c:
            running = asyncio.create_task(app.state.auto.podcasts_pass())
            while not app.state.auto.transcripts.running(FEED, "bare"):
                assert not running.done()
                await asyncio.sleep(0)
            state = (await c.get("/api/podcasts/transcript", params=which)).json()
            assert state["state"] == "transcribing"
            tapped = await c.post("/api/podcasts/transcribe", json=body)
            assert tapped.json()["state"] == "transcribing"
            await asyncio.sleep(0)
            azure.gate.set()
            await running
            assert (await c.get("/api/podcasts/transcript", params=which)).json()[
                "state"
            ] == "ready"
            assert (await c.post("/api/podcasts", json=body)).json()["id"] == 1
            await settle(e)

    asyncio.run(scenario())
    assert len(azure.asked) == 1
    assert [t for t, _ in texts(e)] == ["Odcinek bare"]


def test_an_episode_added_twice_at_once_is_made_once() -> None:
    e = engine()
    app = create_app(e, "open sesame", None, podcasts=slow_source(Web(rss(NEW))))
    body = {"language": "pl", "feed": FEED, "guid": "new"}

    async def scenario() -> None:
        async with web_client(app) as c:
            answers = await asyncio.gather(*(c.post("/api/podcasts", json=body) for _ in range(3)))
            assert {a.json()["id"] for a in answers} == {1}
            await settle(e)

    asyncio.run(scenario())
    assert len(texts(e)) == 1


def test_an_episode_added_by_a_tap_while_the_pass_reads_its_transcript_is_made_once() -> None:
    e = engine()
    web = Web(rss(OLD))
    p = slow_source(web)
    app = create_app(e, "open sesame", None, podcasts=p)
    followed(app)
    web.feed = rss(NEW, OLD)
    p._feeds.clear()
    body = {"language": "pl", "feed": FEED, "guid": "new"}

    async def scenario() -> None:
        async with web_client(app) as c:
            await asyncio.gather(app.state.auto.podcasts_pass(), c.post("/api/podcasts", json=body))
            await settle(e)

    asyncio.run(scenario())
    assert len(texts(e)) == 1
    assert auto_store.considered(e.conn, "podcast", FEED)["new"] == "prepared"


def test_an_episode_of_unknown_length_is_only_transcribed_when_the_longest_would_fit() -> None:
    for limit, asked, outcome in (
        (4.99, 0, auto_prepare.LEFT_NO_LENGTH),
        (6.0, 1, "prepared"),
    ):
        e = engine()
        web = Web(rss(OLD))
        p = source(web)
        azure = Azure()
        app = create_app(e, "open sesame", None, podcasts=p, transcribe=azure)
        followed(app)
        with TestClient(app) as c:
            c.patch("/api/settings", json={"auto_prepare_usd": limit}, headers=AUTH)
            unknown = item("unknown", "Wed, 26 Nov 2026 07:00:00 GMT", duration="")
            web.feed = rss(unknown, NEW, OLD)
            p._feeds.clear()
            asyncio.run(e_pass(c, e))
        assert len(azure.asked) == asked
        decided = auto_store.considered(e.conn, "podcast", FEED)
        # Left or not, it doesn't stop the pass from going on to the next one.
        assert (decided["unknown"], decided["new"]) == (outcome, "prepared")


class Measured:
    """How long each episode's audio is, by its guid, or why that can't be read."""

    def __init__(self, **lengths: float | PodcastRefused) -> None:
        self.lengths = lengths
        self.asked: list[str] = []

    async def __call__(self, url: str) -> float:
        guid = url.rsplit("/", 1)[1].removesuffix(".mp3")
        self.asked.append(guid)
        found = self.lengths[guid]
        if isinstance(found, PodcastRefused):
            raise found
        return found


@pytest.mark.parametrize(
    ("says", "length", "limit", "outcome"),
    [
        # What it says fits, and what it is doesn't.
        ("10:00", 5400, 1.0, "limit"),
        ("10:00", 7260, 50, auto_prepare.LEFT_TOO_LONG),
        ("10:00", 612, 1.0, "prepared"),
        # A show that says nothing is taken at the length measured.
        ("", 600, 1.0, "prepared"),
        ("", 5400, 1.0, "limit"),
        # Its audio can't be read: it could be the longest there is.
        ("10:00", PodcastRefused("No audio in it."), 1.0, auto_prepare.LEFT_NOT_MEASURED),
        ("10:00", PodcastRefused("No audio in it."), 6.0, "prepared"),
    ],
)
def test_an_episode_is_measured_before_its_transcript_is_paid_for(
    says: str, length: float | PodcastRefused, limit: float, outcome: str
) -> None:
    e = engine()
    web = Web(rss(OLD))
    p = source(web)
    azure, measured = Azure(), Measured(bare=length)
    app = create_app(e, "open sesame", None, podcasts=p, transcribe=azure, measure_episode=measured)
    followed(app)
    with TestClient(app) as c:
        c.patch("/api/settings", json={"auto_prepare_usd": limit}, headers=AUTH)
        web.feed = rss(item("bare", "Tue, 25 Nov 2026 07:00:00 GMT", duration=says), OLD)
        p._feeds.clear()
        asyncio.run(e_pass(c, e))
        spent = c.get("/api/auto-prepare", headers=AUTH).json()["spent_usd"]
    assert measured.asked == ["bare"]
    assert auto_store.considered(e.conn, "podcast", FEED)["bare"] == outcome
    assert len(azure.asked) == (outcome == "prepared")
    assert (spent > 0) == (outcome == "prepared")


def test_an_episode_is_only_measured_when_it_would_be_transcribed() -> None:
    e = engine()
    web = Web(rss(OLD))
    p = source(web)
    azure, measured = Azure(), Measured()
    app = create_app(e, "open sesame", None, podcasts=p, transcribe=azure, measure_episode=measured)
    followed(app)
    with TestClient(app) as c:
        c.patch("/api/settings", json={"auto_prepare_usd": 1}, headers=AUTH)
        # One with its own transcript, then one whose show already says it's over the limit.
        long = item("long", "Mon, 10 Nov 2026 08:00:00 GMT", duration="1:30:00")
        web.feed = rss(NEW, long, OLD)
        p._feeds.clear()
        asyncio.run(e_pass(c, e))
    decided = auto_store.considered(e.conn, "podcast", FEED)
    assert (decided["new"], decided["long"]) == ("prepared", "limit")
    assert measured.asked == [] and azure.asked == []


def test_an_episode_whose_site_was_down_when_it_was_measured_is_tried_again() -> None:
    now = Clock()
    e = engine()
    e.clock = now
    web = Web(rss(OLD))
    p = source(web)
    azure = Azure()
    measured = Measured(bare=PodcastRefused("Couldn't reach it.", temporary=True))
    app = create_app(e, "open sesame", None, podcasts=p, transcribe=azure, measure_episode=measured)
    followed(app)
    web.feed = rss(BARE, OLD)
    p._feeds.clear()
    with TestClient(app) as c:
        asyncio.run(e_pass(c, e))
        assert "bare" not in auto_store.considered(e.conn, "podcast", FEED)
        assert azure.asked == []
        measured.lengths["bare"] = 600
        now.at += timedelta(hours=2)
        asyncio.run(e_pass(c, e))
    assert auto_store.considered(e.conn, "podcast", FEED)["bare"] == "prepared"


def test_a_pass_that_fails_is_logged_with_the_shows_name_and_not_its_address(
    caplog: pytest.LogCaptureFixture,
) -> None:
    async def broken(url: str) -> float:
        raise RuntimeError("no")

    e = engine()
    web = Web(rss(OLD))
    p = source(web)
    app = create_app(e, "open sesame", None, podcasts=p, transcribe=Azure(), measure_episode=broken)
    followed(app)
    web.feed = rss(BARE, OLD)
    p._feeds.clear()
    with TestClient(app) as c:
        asyncio.run(e_pass(c, e))
    assert "Preparing Polski z Anią's new episodes failed" in caplog.text
    assert FEED not in caplog.text


def test_a_transcription_that_heard_nothing_still_counts_against_the_limit() -> None:
    class Silent(Azure):
        async def __call__(self, audio_url: str, locale: str) -> Transcription:
            raise TranscribeFailed("Azure heard no words in this episode in that language.", 600)

    e = engine()
    web = Web(rss(OLD))
    p = source(web)
    app = create_app(e, "open sesame", None, podcasts=p, transcribe=Silent())
    followed(app)
    with TestClient(app) as c:
        web.feed = rss(BARE, OLD)
        p._feeds.clear()
        asyncio.run(e_pass(c, e))
        assert c.get("/api/auto-prepare", headers=AUTH).json()["spent_usd"] == 0.17
    assert texts(e) == []


class Clock:
    """The engine's clock, moved on by hand."""

    def __init__(self) -> None:
        self.at = NOW

    def __call__(self) -> datetime:
        return self.at


class Flaky(Azure):
    """Fails its first `times` calls with a passing failure."""

    def __init__(self, times: int) -> None:
        super().__init__()
        self.times = times
        self.calls = 0

    async def __call__(self, audio_url: str, locale: str) -> Transcription:
        self.calls += 1
        if self.calls <= self.times:
            raise TranscribeFailed(BUSY, temporary=True)
        return await super().__call__(audio_url, locale)


BUSY = "Azure is busy transcribing. Try again in a minute."


def test_an_episode_azure_was_busy_for_is_tried_again_a_bounded_number_of_times() -> None:
    for failures, outcome in ((2, "prepared"), (1000, BUSY)):
        now = Clock()
        e = engine()
        e.clock = now
        web = Web(rss(OLD))
        p = source(web)
        azure = Flaky(failures)
        app = create_app(e, "open sesame", None, podcasts=p, transcribe=azure)
        followed(app)
        web.feed = rss(BARE, NEW, OLD)
        p._feeds.clear()
        with TestClient(app) as c:
            asyncio.run(e_pass(c, e))
            decided = auto_store.considered(e.conn, "podcast", FEED)
            # The rest of the show goes on without it, and it isn't decided on.
            assert decided["new"] == "prepared" and "bare" not in decided
            # Not at once: another pass, or the server restarting, asks for nothing.
            calls = azure.calls
            asyncio.run(e_pass(c, e))
            assert azure.calls == calls
            for _ in range(100):
                now.at += timedelta(hours=1)
                asyncio.run(e_pass(c, e))
        assert auto_store.considered(e.conn, "podcast", FEED)["bare"] == outcome
        assert azure.calls == (3 if failures == 2 else len(auto_store.RETRY_AFTER) + 1)
        assert e.conn.execute("SELECT COUNT(*) FROM auto_retries").fetchone() == (0,)


def test_a_transcripts_site_that_is_down_is_tried_again_and_one_that_is_gone_isnt() -> None:
    for status, again in ((503, True), (429, True), (404, False)):
        now = Clock()
        e = engine()
        e.clock = now
        web = Web(rss(OLD))
        down = [True]

        def answer(
            request: httpx.Request, web: Web = web, down: list[bool] = down, status: int = status
        ) -> httpx.Response:
            if down[0] and request.url.path.endswith(".vtt"):
                return httpx.Response(status)
            return web(request)

        p = Podcasts(httpx.AsyncClient(transport=httpx.MockTransport(answer)), "test")
        app = create_app(e, "open sesame", None, podcasts=p)
        followed(app)
        web.feed = rss(NEW, OLD)
        p._feeds.clear()
        with TestClient(app) as c:
            asyncio.run(e_pass(c, e))
            assert ("new" in auto_store.considered(e.conn, "podcast", FEED)) is not again
            down[0] = False
            now.at += timedelta(hours=2)
            asyncio.run(e_pass(c, e))
        assert len(texts(e)) == int(again)


def test_episodes_left_by_a_passing_failure_before_it_was_tried_again_are_new(
    tmp_path: Path,
) -> None:
    db = tmp_path / "reader.db"
    conn = store.connect(db)
    outcomes = {
        "busy": BUSY,
        "down": "The podcast's site answered 503. Try again later.",
        "gone": "The podcast's site answered 404. Try again later.",
        "long": auto_prepare.LEFT_TOO_LONG,
        "limit": "limit",
        "made": "prepared",
    }
    for item_, outcome in outcomes.items():
        auto_store.consider(conn, "podcast", FEED, item_, outcome, NOW)
    # As it was before retries were kept.
    conn.execute("DROP TABLE auto_retries")
    conn.commit()
    conn.close()
    conn = store.connect(db)
    assert set(auto_store.considered(conn, "podcast", FEED)) == {"gone", "long", "limit", "made"}
    # Once only: one decided on since stays decided.
    auto_store.consider(conn, "podcast", FEED, "busy", BUSY, NOW)
    conn.close()
    assert "busy" in auto_store.considered(store.connect(db), "podcast", FEED)
