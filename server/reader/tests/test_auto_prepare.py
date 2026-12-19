"""Automatic preparing (auto_prepare.py): followed shows' new episodes and channels' and playlists' new
videos, prepared without a tap within the month's limit."""

import asyncio
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient
from test_own_text import AUTH, NOW, settle
from test_podcast import FEED, VTT_TAG, Azure, Web, engine, item, rss, source
from test_video import CHANNEL, ID, sent

from franki_reader import auto_store, store
from franki_reader.app import create_app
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
    assert "no transcript" in auto_store.considered(e.conn, "podcast", FEED)["bare"]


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
