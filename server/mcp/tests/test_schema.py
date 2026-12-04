"""Adding a field: a change only a full upload sends, after which every other device downloads."""

from __future__ import annotations

import pytest

from anki.collection import Collection  # noqa: F401 - first, for the anki package's imports
from anki.sync_pb2 import SyncCollectionResponse
from conftest import call, call_error

pytestmark = pytest.mark.anyio
Required = SyncCollectionResponse.ChangesRequired


async def test_refuses_until_every_device_is_said_to_be_synced(client):
    message = await call_error(client, "add_field", note_type="Basic", field="Hint")
    assert "sync Anki on their computer, AnkiMobile and Franki first" in message
    assert '"Basic" already has a field called "Front"' in await call_error(client, "add_field", note_type="Basic", field="front", every_device_synced=True)
    assert "can't be empty" in await call_error(client, "add_field", note_type="Basic", field="a:b", every_device_synced=True)
    assert "no note type" in await call_error(client, "add_field", note_type="Nope", field="Hint", every_device_synced=True)


async def test_the_field_reaches_another_device_through_a_full_download(client, desktop):
    # A note added on the computer and synced first is kept: the MCP syncs before it uploads.
    added = desktop.run("add-note", "🧠 Trivia", "Capital of Bolivia?", "Sucre", "+", "sync")["note"]
    out = await call(client, "add_field", note_type="Basic", field="Hint", every_device_synced=True)
    assert out["fields"] == ["Front", "Back", "Hint"] and "choose Download" in out["next"]

    # The computer can't merge any more: it has to take the server's copy, which has the field.
    assert desktop.run("sync")["sync"]["required"] in (Required.FULL_DOWNLOAD, Required.FULL_SYNC)
    fields = desktop.run("download", "+", "fields", f"nid:{added}")["fields"][str(added)]
    assert fields == {"Front": "Capital of Bolivia?", "Back": "Sucre", "Hint": ""}
    # And afterwards both sync normally again.
    assert desktop.run("sync")["sync"]["required"] in (Required.NO_CHANGES, Required.NORMAL_SYNC)
    assert (await call(client, "get_note_type", note_type="Basic"))["fields"] == ["Front", "Back", "Hint"]


async def test_a_failed_upload_leaves_the_server_and_this_copy_as_they_were(client, cm, desktop):
    def fail() -> None:
        raise OSError("connection reset")

    cm._full_upload = fail
    assert "Nothing changed there" in await call_error(client, "add_field", note_type="Basic", field="Hint", every_device_synced=True)
    del cm._full_upload
    # This copy was thrown away and downloaded again: no field, and syncing works as before.
    assert (await call(client, "get_note_type", note_type="Basic"))["fields"] == ["Front", "Back"]
    assert desktop.run("sync")["sync"]["required"] in (Required.NO_CHANGES, Required.NORMAL_SYNC)


async def _preset_names(desktop) -> set[str]:
    col = Collection(str(desktop.path))
    try:
        return {c["name"] for c in col.decks.all_config()}
    finally:
        col.close()


async def test_a_preset_is_renamed_without_a_full_sync(client, desktop):
    await call(client, "set_deck_preset", decks=["🧠 Trivia"], preset="Quiz", copy_from="🧠 Trivia")
    out = await call(client, "rename_preset", preset="Quiz", new_name="  Trivia quiz ")
    assert out["renamed"] and out["preset"] == "Trivia quiz" and out["decks"] == ["🧠 Trivia"]
    assert (await call(client, "get_fsrs_settings", deck="🧠 Trivia"))["preset"] == "Trivia quiz"
    assert "no preset called" in await call_error(client, "rename_preset", preset="Quiz", new_name="Other")
    assert "already a preset" in await call_error(client, "rename_preset", preset="Trivia quiz", new_name="default")
    assert "can't be empty" in await call_error(client, "rename_preset", preset="Trivia quiz", new_name=" ")
    assert (await call(client, "rename_preset", preset="Trivia quiz", new_name="Trivia quiz"))["renamed"] is False
    # An ordinary sync carries it: no download needed.
    assert desktop.run("sync")["sync"]["required"] in (Required.NO_CHANGES, Required.NORMAL_SYNC)
    assert "Trivia quiz" in await _preset_names(desktop)


async def test_unused_presets_are_deleted_in_one_upload_and_other_devices_download_it(client, desktop):
    await call(client, "set_deck_preset", decks=["🧠 Trivia"], preset="Quiz", copy_from="🧠 Trivia")
    await call(client, "set_deck_preset", decks=["🧠 Trivia"], preset="Old", copy_from="🧠 Trivia")  # Quiz is now unused
    await call(client, "set_deck_preset", decks=["🧠 Trivia"], preset="Older", copy_from="🧠 Trivia")  # and so is Old

    assert "sync Anki on their computer" in await call_error(client, "delete_presets", presets=["Quiz"])
    assert "Name at least one" in await call_error(client, "delete_presets", presets=[], every_device_synced=True)
    in_use = await call_error(client, "delete_presets", presets=["Quiz", "Older"], every_device_synced=True)
    assert '"Older" is still used by 🧠 Trivia' in in_use and "Nothing was deleted" in in_use
    assert "Default preset can't be deleted" in await call_error(client, "delete_presets", presets=["Default"], every_device_synced=True)
    assert "no preset called" in await call_error(client, "delete_presets", presets=["Nope"], every_device_synced=True)

    out = await call(client, "delete_presets", presets=["Quiz", "Old"], every_device_synced=True)
    assert out["deleted"] == ["Quiz", "Old"] and "choose Download" in out["next"]
    assert desktop.run("sync")["sync"]["required"] in (Required.FULL_DOWNLOAD, Required.FULL_SYNC)
    desktop.run("download")
    names = await _preset_names(desktop)
    assert "Older" in names and not {"Quiz", "Old"} & names
