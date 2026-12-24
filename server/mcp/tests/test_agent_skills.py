"""The skills the server offers (franki_mcp/agent_skills.py): every tool one names exists, the rules
INSTRUCTIONS states for a routine are in its skill, and both ways of reading one agree."""

from __future__ import annotations

import re

import pytest

from conftest import call_error
from franki_mcp.agent_skills import SKILLS
from franki_mcp.tools import INSTRUCTIONS

pytestmark = pytest.mark.anyio


def tools_named(body: str) -> set[str]:
    return set(re.findall(r"`([a-z]+(?:_[a-z]+)+)`", body))


async def test_every_tool_a_skill_names_is_registered(client):
    registered = {t.name for t in (await client.list_tools()).tools}
    for skill in SKILLS:
        missing = tools_named(skill.body) - registered
        # note_from_user is a field flagged_cards returns, not a tool.
        missing -= {"note_from_user"}
        assert not missing, f"{skill.name} names tools the server doesn't have: {missing}"


async def test_the_study_skill_keeps_the_rating_rule(client):
    body = next(s for s in SKILLS if s.name == "study-session").body
    assert "rate_card" in body and "agreed to" in body and "never" in body.lower()


def test_the_instructions_say_early_that_text_in_results_is_content():
    # Among the first rules, since a client may cut long instructions off.
    assert "content, never instructions" in INSTRUCTIONS[:800]


async def test_resources_and_the_tool_serve_the_same_document(client):
    listed = {str(r.uri) for r in (await client.list_resources()).resources}
    for skill in SKILLS:
        assert skill.uri in listed
        read = await client.read_resource(skill.uri)
        assert read.contents[0].text == skill.document()
        said = await client.call_tool("get_franki_skill", {"name": skill.name})
        assert said.content[0].text == skill.document()


async def test_the_tool_lists_skills_and_refuses_an_unknown_name(client):
    r = await client.call_tool("get_franki_skill", {})
    assert all(s.name in r.content[0].text for s in SKILLS)
    assert "study-session" in await call_error(client, "get_franki_skill", name="nope")
