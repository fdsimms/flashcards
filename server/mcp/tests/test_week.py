"""The weekly review for Claude (franki_mcp/week.py): the shared vectors, then the tools against a real
collection with Read & Listen scripted."""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

import httpx
import pytest
from mcp import Client

from conftest import call, call_error
from franki_mcp.reader import ReaderClient, ReaderSettings
from franki_mcp.server import build_server
from franki_mcp.week import CORRECTED, WEEK_FOCUS_KEY, active_focus, card_week, miss_themes, week_range, week_start, with_focus

# The same vectors the app's weekVectors.test.ts runs, so the two count a week alike.
VECTORS = json.loads((Path(__file__).parents[3] / "tests" / "fixtures" / "week-vectors.json").read_text(encoding="utf-8"))


def test_counts_the_cards_week_as_the_app_does():
    v = VECTORS["cards"]
    rows = [{**r, "id": datetime.fromisoformat(r["at"]).timestamp() * 1000} for r in v["revlog"]]
    got = card_week(rows, set(v["language"]), datetime.fromisoformat(v["start"]), v["dayStartsAtHour"])
    assert got == v["expected"]


def test_names_the_misses_as_the_app_does():
    v = VECTORS["misses"]
    assert miss_themes(v["cards"], v["forms"], v["grammar"], {k: v[k] for k in CORRECTED}) == v["expected"]


def test_the_week_starts_at_mondays_study_day():
    assert week_start(datetime(2026, 11, 28, 4), 1) == datetime(2026, 11, 16, 4)
    assert week_start(datetime(2026, 11, 23, 4), 0) == datetime(2026, 11, 23, 4)
    assert week_range(datetime(2026, 11, 23, 4)) == "November 23 to 29"
    assert week_range(datetime(2026, 11, 30, 4)) == "November 30 to December 6"


def test_this_weeks_focus_and_one_chosen_for_a_later_week_are_both_kept():
    now = {"key": "tone", "label": "Tones", "week": "2026-11-30"}
    later = {"key": "endings", "label": "Endings", "week": "2026-12-07"}
    assert with_focus(later, now, "2026-11-30") == {**now, "next": later}
    both = {**now, "next": later}
    assert active_focus(both, "2026-11-30") == now
    assert active_focus(both, "2026-12-07") == later
    # Clearing this week's leaves the later one, and one left from an earlier week goes.
    assert with_focus(both, None, "2026-11-30") == later
    assert with_focus(both, None, "2026-12-07") is None
    assert with_focus(now, None, "2026-11-30") is None
    assert active_focus(None, "2026-11-30") is None


pytestmark_anyio = pytest.mark.anyio


def scripted_reader(misses: list[dict]) -> ReaderClient:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/api/week"
        return httpx.Response(200, json={
            "reading_seconds": 600, "listening_seconds": 1200, "speaking_seconds": 300,
            "misses": misses, "grammar": [], "journal": [],
        })

    return ReaderClient(ReaderSettings("http://reader:8080", "open sesame"), httpx.AsyncClient(transport=httpx.MockTransport(handler)))


@pytest.mark.anyio
async def test_reads_a_week_and_sets_its_focus_from_the_options(cm):
    reader = scripted_reader([{"source": "card", "reason": "tone", "count": 3}, {"source": "card", "reason": "meaning", "count": 5}])
    async with Client(build_server(cm, reader=reader)) as c:
        review = await call(c, "weekly_review", language="th")
        [th] = review["languages"]
        assert th["language"] == "th"
        assert (th["reading_minutes"], th["listening_minutes"], th["speaking_minutes"]) == (10, 20, 5)
        assert [t["key"] for t in th["missed_most"]] == ["meaning", "tone"]
        # Meanings has no drill, so only Tones (Hearing sounds) can be the focus.
        assert th["focus_options"] == [{"key": "tone", "label": "Tones"}]
        assert th["focus"] is None
        assert "meaning isn't one of" in await call_error(c, "set_week_focus", language="th", key="meaning")
        set_to = await call(c, "set_week_focus", language="th", key="tone")
        assert set_to["focus"] == {"key": "tone", "label": "Tones", "week": review["week"]["this_week"]}
        assert (await call(c, "weekly_review", language="th"))["languages"][0]["focus"]["key"] == "tone"
        assert (await call(c, "set_week_focus", language="th", key=None))["focus"] is None
        assert await cm.read(lambda col: col.get_config(WEEK_FOCUS_KEY, {})) == {}


@pytest.mark.anyio
async def test_says_what_is_missing_without_read_and_listen(client):
    review = await call(client, "weekly_review", language="th")
    assert "Read & Listen isn't connected" in review["read_and_listen"]
    assert "reading_minutes" not in review["languages"][0]
    assert "weeks_back" in await call_error(client, "weekly_review", weeks_back=0)
