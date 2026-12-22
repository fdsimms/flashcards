"""Changes made while the sync server can't be reached: kept across a restart, and said in the result."""

from __future__ import annotations

import json

import pytest

from anki.collection import Collection  # noqa: F401 - first, for the anki package's imports
from conftest import call
from franki_mcp.collection import CollectionManager, SyncProblem
from franki_mcp.server import build_server
from mcp import Client
from mcp.server.mcpserver.exceptions import ToolError

pytestmark = pytest.mark.anyio
TRIVIA = "🧠 Trivia"


def fail_after_change(cm, monkeypatch, fails: int = 1):
    """The sync before the next change works; the `fails` after it don't."""
    real, calls = cm._sync, []

    def sync(**kwargs):
        calls.append(1)
        if 1 < len(calls) <= 1 + fails:
            raise SyncProblem("Couldn't sync with the Anki sync server: down")
        real(**kwargs)

    monkeypatch.setattr(cm, "_sync", sync)


def restarted(cm) -> CollectionManager:
    cm.close()
    return CollectionManager(cm.path.parent, cm.sync_settings)


def add_note(col) -> None:
    note = col.new_note(col.models.by_name("Basic"))
    note["Front"] = "Only on the MCP"
    col.add_note(note, col.decks.id_for_name(TRIVIA))


@pytest.mark.parametrize("change", [add_note, lambda col: col.set_config("frankiFormsAutoFill", True)], ids=["note", "setting"])
async def test_an_unsent_change_survives_a_restart(cm, desktop, monkeypatch, change):
    await cm.read(lambda col: None)
    fail_after_change(cm, monkeypatch)
    await cm.write(change)
    desktop.run("add-field", "Basic", "Extra", "+", "upload")
    again = restarted(cm)
    try:
        with pytest.raises(SyncProblem, match="take_server=true"):
            await again.read(lambda col: None)
        await again.sync_now(take_server=True)
        await again.sync_now()
    finally:
        again.close()
    # The server's copy was taken, so the next restart has nothing to protect.
    last = restarted(again)
    assert not last._unsent


async def test_a_crash_before_anything_changed_stops_nothing(cm, desktop):
    # A setting's usn stays -1 once synced, so this one must not read as a change made since.
    await cm.write(lambda col: col.set_config("frankiFormsAutoFill", True))
    cm._synced_wall += 2
    cm._mark_unsent()
    desktop.run("sync", "+", "add-field", "Basic", "Extra", "+", "upload")
    again = restarted(cm)
    try:
        assert again._unsent
        fields = await again.read(lambda col: col.models.field_names(col.models.by_name("Basic")))
        assert fields == ["Front", "Back", "Extra"] and not again._unsent
    finally:
        again.close()


async def test_a_change_that_syncs_leaves_no_mark(client, cm):
    out = await call(client, "create_deck", name="New")
    assert "not_synced_yet" not in out
    assert not restarted(cm)._unsent


async def test_the_result_says_when_a_change_hasnt_synced(client, cm, monkeypatch):
    fail_after_change(cm, monkeypatch)
    r = await client.call_tool("create_deck", {"name": "New"})
    assert not r.is_error
    assert "Don't make the change again" in r.structured_content["not_synced_yet"] and "down" in r.structured_content["not_synced_yet"]
    assert r.content[-1].text == r.structured_content["not_synced_yet"]
    json.loads(r.content[0].text)  # the tool's own result is still first, as it was
    assert "not_synced_yet" not in await call(client, "list_decks")  # sent by then


async def test_an_error_after_an_unsynced_change_says_so_too(cm, monkeypatch):
    server = build_server(cm)

    @server.tool()
    async def change_then_fail() -> dict:
        await cm.write(add_note)
        raise ToolError("no")

    fail_after_change(cm, monkeypatch)
    async with Client(server) as c:
        r = await c.call_tool("change_then_fail", {})
    assert r.is_error and "Don't make the change again" in r.content[-1].text
