"""A voice saved per language (set_audio_voice), and add_notes recording a new Omnilanguage note with it."""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from anki.collection import Collection  # noqa: F401 - first, for the anki package's imports
from conftest import call, call_error
from franki_mcp.collection import SyncProblem
from franki_mcp.tools import STAND_IN_CODES

pytestmark = pytest.mark.anyio

FIELDS = "Entry,Meaning,Context,ContextTranslation,Register,Language,PartOfSpeech,Audio"
VOICE = "th-TH-PremwadeeNeural"
REPO = Path(__file__).resolve().parents[3]


def note(entry: str, language: str = "thai", **fields: str) -> dict:
    return {"deck": "Thai", "note_type": "Omnilanguage", "tags": ["italki"],
            "fields": {"Entry": entry, "Meaning": "x", "Context": f"<b>{entry}</b>", "ContextTranslation": "x",
                       "Register": "neutral", "Language": language, "PartOfSpeech": "noun", **fields}}


@pytest.fixture
def thai_deck(desktop):
    desktop.run("add-notetype", "Omnilanguage", FIELDS,
                "+", "add-fields-note", "Omnilanguage", "Thai",
                json.dumps({"Entry": "seed", "Meaning": "seed", "Language": "thai"}), "+", "sync")


async def add(client, *notes: dict, **args) -> list[dict]:
    return (await call(client, "add_notes", notes=list(notes), allow_nonstandard=True, **args))["results"]


async def audio_of(client, nid: int) -> str:
    return (await call(client, "get_notes", note_ids=[nid]))["notes"][0]["fields"]["Audio"]


async def test_without_a_saved_voice_a_new_note_gets_no_recording(client, azure, thai_deck):
    (result,) = await add(client, note("คนดู"))
    assert "audio" not in result and "audio_error" not in result
    assert azure.requests == []


async def test_a_saved_voice_records_new_notes_as_they_are_added(client, azure, thai_deck):
    saved = await call(client, "set_audio_voice", language=" Thai ", voice=VOICE, rate=0.9)
    assert saved["audio_voices"] == {"th": {"voice": VOICE, "rate": 0.9}}
    assert (await call(client, "audio_voices"))["audio_voices"] == saved["audio_voices"]
    first, second = await add(client, note("คนดู"), note("เต็ม"))
    assert first["audio"].startswith("franki-tts-") and second["audio"] != first["audio"]
    assert await audio_of(client, first["note_id"]) == f"[sound:{first['audio']}]"
    assert "คนดู".encode() in azure.requests[0].content and "rate='-10%'" in azure.requests[0].content.decode()


async def test_only_the_notes_that_need_a_recording_get_one(client, azure, thai_deck):
    await call(client, "set_audio_voice", language="thai", voice=VOICE)
    has_audio, other_language = await add(client, note("เก่า", Audio="[sound:mine.mp3]"), note("Tisch", language="german"))
    assert "audio" not in has_audio and "audio" not in other_language
    assert await audio_of(client, has_audio["note_id"]) == "[sound:mine.mp3]"
    assert azure.requests == []
    (skipped,) = await add(client, note("ข้าม"), record_audio=False)
    assert "audio" not in skipped and azure.requests == []


async def test_a_failed_recording_leaves_the_note_added_and_says_why(client, azure, thai_deck):
    await call(client, "set_audio_voice", language="thai", voice=VOICE)
    azure.status = 401
    (result,) = await add(client, note("พัง"))
    assert result["note_id"] and "refused the key" in result["audio_error"] and "audio" not in result
    assert await audio_of(client, result["note_id"]) == ""


async def test_a_sync_failing_after_the_add_still_says_the_note_was_added(client, cm, azure, thai_deck, monkeypatch):
    await call(client, "set_audio_voice", language="thai", voice=VOICE)
    real, calls = cm._sync, []

    def sync(**kwargs):
        calls.append(1)
        if len(calls) > 2:  # before the add and after it, then never again
            raise SyncProblem("Couldn't sync with the Anki sync server: down")
        real(**kwargs)

    with monkeypatch.context() as m:
        m.setattr(cm, "_sync", sync)
        (result,) = await add(client, note("คนดู"))
    assert result["note_id"] and "down" in result["audio_error"] and "audio" not in result
    assert await audio_of(client, result["note_id"]) == ""


async def test_a_voice_can_be_checked_and_removed(client, thai_deck):
    assert "isn't an Azure voice" in await call_error(client, "set_audio_voice", language="thai", voice="Premwadee")
    assert "between 0.5 and 2.0" in await call_error(client, "set_audio_voice", language="thai", voice=VOICE, rate=3)
    assert "Say which language" in await call_error(client, "set_audio_voice", language=" ")
    assert "Say which language" in await call_error(client, "set_audio_voice", language="klingon", voice=VOICE)
    await call(client, "set_audio_voice", language="th", voice=VOICE)  # the code works as well as the name
    assert (await call(client, "set_audio_voice", language="thai"))["audio_voices"] == {}


async def test_toki_pona_takes_a_nearby_languages_voice(client, azure, thai_deck):
    # No voice speaks Toki Pona, so its notes are recorded in a Finnish one (#932), saved under its own code.
    saved = await call(client, "set_audio_voice", language="Toki Pona", voice="fi-FI-SelmaNeural")
    assert saved["audio_voices"] == {"tok": {"voice": "fi-FI-SelmaNeural", "rate": 1.0}}
    (result,) = await add(client, note("kili", language="toki pona"))
    assert result["audio"].startswith("franki-tts-") and b"fi-FI-SelmaNeural" in azure.requests[0].content


def test_the_app_knows_the_same_stand_in_languages():
    # The app records a stand-in language's notes from the same saved voice (STAND_IN_LANGUAGES, src/core/recording.ts).
    source = (REPO / "src/core/recording.ts").read_text()
    (body,) = re.findall(r"export const STAND_IN_LANGUAGES[^=]*= \{([^}]*)\}", source)
    assert dict(re.findall(r"'([^']+)': '([^']+)'", body)) == STAND_IN_CODES
