"""What every tool does with its arguments: one it doesn't take is refused by name (franki_mcp/strict.py), and
one that can show what it would write does only that until it's told to write."""

from __future__ import annotations

import pytest

from conftest import call, call_error
from franki_mcp.tools import INSTRUCTIONS

pytestmark = pytest.mark.anyio

THAI = "👅 Languages::🐘 ภาษาไทย"

# Where Claude Code cuts a server's instructions, and a tool's description when it's loaded up front
# (code.claude.com/docs/en/mcp).
CUT = 4096


async def test_a_misspelled_argument_is_refused_by_name(client):
    said = await call_error(client, "find_notes", query=f'"deck:{THAI}"', limt=1)
    assert "find_notes doesn't take limt. It takes: query, " in said and "Nothing was done" in said
    assert "It takes: nothing" in await call_error(client, "list_decks", deck=THAI)
    assert (await call(client, "find_notes", query=f'"deck:{THAI}"', limit=1))["notes"]


async def test_an_options_old_name_is_refused_rather_than_ignored(client):
    note = (await call(client, "find_notes", query=f'"deck:{THAI}"', limit=1))["notes"][0]["note_id"]
    for tool, args in (("normalize_audio", {"note_ids": [note], "preview": True}), ("empty_cards", {"apply": True}), ("optimize_fsrs", {"deck": THAI, "apply": True})):
        assert "dry_run" in await call_error(client, tool, **args)


async def test_an_object_inside_an_argument_is_held_to_the_same(client):
    said = await call_error(client, "add_notes", notes=[{"deck": THAI, "note_type": "Basic", "fields": {"Front": "typo", "Back": "x"}, "tag": ["a"]}])
    assert "tag" in said
    assert (await call(client, "find_notes", query="Front:typo"))["notes"] == []
    for tool in (await client.list_tools()).tools:
        for name, made_from in tool.input_schema.get("$defs", {}).items():
            if made_from.get("type") == "object":
                assert made_from.get("additionalProperties") is False, f"{tool.name}'s {name} takes anything: make it a StrictModel."


async def test_the_tools_that_take_plain_objects_are_too(client):
    line = {"text": "สวัสดี", "english": "hello"}
    said = await call_error(client, "add_talking_point", cram="x", title="Greetings", say=[{**line, "roman": "sà-wàt-dii"}])
    assert "say 1 doesn't take roman. It takes: text, english." in said
    said = await call_error(client, "add_talking_point", cram="x", title="Greetings", they_may_ask=[{"question": line, "answer": line, "note": "x"}])
    assert "they_may_ask 1 doesn't take note" in said
    assert "Phrase 1 doesn't take readng" in await call_error(client, "add_cram_phrases", cram="x", phrases=[{**line, "readng": "x"}])
    frame = {"english": "I want to see ___.", "theme": "x", "slot": ["person"], "kind": "statement", "patterns": {"th": {"text": "อยากเจอ___", "romn": "yàak jəəi ___"}}, "vrb": True}
    said = await call_error(client, "add_frames", frames=[frame])
    assert "A frame doesn't take vrb" in said and "th: a pattern doesn't take romn" in said


async def test_every_preview_is_called_dry_run_and_is_on_unless_turned_off(client):
    found = 0
    for tool in (await client.list_tools()).tools:
        takes = tool.input_schema.get("properties", {})
        assert not {"preview", "apply", "confirm"} & set(takes), f"{tool.name}: call it dry_run, as the other tools do."
        if "dry_run" in takes:
            found += 1
            assert takes["dry_run"].get("default") is True, f"{tool.name} writes unless it's told not to."
            assert "dry_run" in tool.description, f"{tool.name}'s description doesn't say what dry_run does."
    assert found >= 16


async def test_nothing_a_client_reads_is_long_enough_to_be_cut(client):
    assert len(INSTRUCTIONS) < CUT, "Move the detail to a tool's description or a guide (agent_skills.py)."
    for tool in (await client.list_tools()).tools:
        assert len(tool.description or "") < CUT, tool.name
