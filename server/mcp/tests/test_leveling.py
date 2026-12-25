"""The hourly job that levels WaniKani's recordings (normalize_audio itself is in test_audio.py)."""

from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

import pytest

from conftest import call
from franki_mcp import leveling
from franki_mcp.speech import TARGET_LUFS, measure_loudness
from test_audio import field_audio, tone

pytestmark = [pytest.mark.anyio, pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="needs ffmpeg")]


def words(desktop, sounds: dict[str, bytes | None]) -> list[int]:
    """Omnilanguage notes on the server, each playing one of `sounds`, from the user's phone: with the recording
    sent too, or (None) with one that hasn't been."""
    args: list[str] = ["add-notetype", "Omnilanguage", "Entry,Meaning,Audio,Language"]
    for name, data in sounds.items():
        if data is not None:
            (desktop.path.parent / "collection.media" / name).write_bytes(data)
        fields = json.dumps({"Entry": name, "Meaning": "x", "Language": "japanese", "Audio": f"[sound:{name}]"})
        args += ["+", "add-fields-note", "Omnilanguage", "Default", fields]
    return desktop.run(*args, "+", "sync", "+", "media-sync")["notes"]


async def test_the_hourly_job_levels_wanikanis_recordings_and_nothing_else(client, cm, desktop):
    quiet = tone(0.03)
    wanikani, leveled, other = words(desktop, {
        "wanikani-2467-1.mp3": quiet, "wanikani-2468-2.mp3": await leveling.normalize_loudness(quiet), "mine.mp3": quiet,
    })  # fmt: skip
    await cm.sync_now()
    cm.wait_for_media()
    done: set[str] = set()
    assert await leveling.auto_level(cm, done) == 1
    (sound,) = await field_audio(client, wanikani, "Audio")
    assert sound.startswith("franki-level-")
    # Already at the level: left as it is, and not measured again next hour. Someone's own recording isn't looked at.
    assert await field_audio(client, leveled, "Audio") == ["wanikani-2468-2.mp3"] and done == {"wanikani-2468-2.mp3"}
    assert await field_audio(client, other, "Audio") == ["mine.mp3"]
    assert await cm.read(lambda col: leveling._waiting(col, done)) == ([], False)
    assert await leveling.auto_level(cm, done) == 0
    # The leveled copy reaches the user's other devices.
    cm.wait_for_media()
    desktop.run("sync", "+", "media-sync")
    level = await measure_loudness((desktop.path.parent / "collection.media" / sound).read_bytes())
    assert level is not None and abs(level - TARGET_LUFS) < 1.0


async def test_a_recording_that_comes_after_its_note_is_fetched_and_leveled_next_time(client, cm, desktop):
    (word,) = words(desktop, {"wanikani-2470-1.mp3": None})
    done: set[str] = set()
    assert await leveling.auto_level(cm, done) == 0
    assert await field_audio(client, word, "Audio") == ["wanikani-2470-1.mp3"] and not done
    cm.wait_for_media()
    # The phone sends it. A sync of the notes alone wouldn't bring it here, so the job asks for media itself.
    (desktop.path.parent / "collection.media" / "wanikani-2470-1.mp3").write_bytes(tone(0.03))
    desktop.run("media-sync")
    assert await leveling.auto_level(cm, done) == 0
    cm.wait_for_media()
    assert await leveling.auto_level(cm, done) == 1
    assert (await field_audio(client, word, "Audio"))[0].startswith("franki-level-")


def test_a_recording_is_named_as_the_phone_names_it():
    source = (Path(__file__).resolve().parents[3] / "src" / "wanikani" / "production.ts").read_text(encoding="utf-8")
    name = re.search(r"function audioFileName\(.*?return `([^`]+)`", source, re.DOTALL)
    assert name, "audioFileName moved: leveling.WANIKANI_FILE has to match the names it gives"
    assert leveling.WANIKANI_FILE.fullmatch(re.sub(r"\$\{[^}]+\}", "12", name[1]))


async def test_a_collection_with_no_wanikani_words_has_nothing_to_do(client, cm):
    assert await leveling.auto_level(cm, set()) == 0
    assert "error" in (await call(client, "normalize_audio", note_ids=[1], dry_run=True))["results"][0]
