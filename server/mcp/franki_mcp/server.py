"""Builds the MCP server: the tools on a collection, behind sign-in when it's served over HTTP."""

from __future__ import annotations

from functools import partial
from typing import Any

from mcp.server.context import CallNext, HandlerResult, ServerRequestContext
from mcp.server.mcpserver import MCPServer

from franki_speech.commons import Commons

from . import audits as audits_module
from . import agent_skills, crams, forms, frames, frequency, known_words, leveling, lint, media, native, pictures, pronunciation, skills, stress, takes, tiers, tools, week
from . import reader as reader_tools
from .audits import AuditStore
from .collection import CollectionManager, unsynced
from .downloads import AudioFetcher
from .reader import ReaderClient, ReaderSettings
from .speech import SpeechClient
from .strict import refuse_unknown_arguments


async def tell_unsynced(ctx: ServerRequestContext[Any, Any], call_next: CallNext) -> HandlerResult:
    """Says in a tool's result (or its error) when a change it made hasn't reached the sync server, so
    no tool has to. Without it, a change waiting for the server's return reads as one already on the
    user's devices, and an error after one invites making it twice."""
    if ctx.method != "tools/call":
        return await call_next(ctx)
    token = unsynced.set([])
    try:
        result = await call_next(ctx)
        why = unsynced.get()
    finally:
        unsynced.reset(token)
    if not why or not isinstance(result, dict):
        return result
    note = (f"The change was made, but it hasn't reached the sync server yet, so it isn't on the user's devices. {why[-1]} "
            "Don't make the change again: sync_now sends it once the server can be reached.")
    result = {**result, "content": [*result.get("content", []), {"type": "text", "text": note}]}
    if isinstance(result.get("structuredContent"), dict):
        result["structuredContent"] = {**result["structuredContent"], "not_synced_yet": note}
    return result


def build_server(cm: CollectionManager, speech: SpeechClient | None = None, unimorph: forms.UniMorph | None = None,
                 reader_settings: ReaderSettings | None = None, reader: ReaderClient | None = None,
                 downloads: AudioFetcher | None = None, commons: Commons | None = None,
                 audits: AuditStore | None = None, **kwargs) -> MCPServer:
    """The server with every tool. kwargs go to MCPServer (sign-in settings, for one)."""
    server = MCPServer("Franki", instructions=tools.INSTRUCTIONS, **kwargs)
    server.middleware.append(tell_unsynced)
    server.middleware.append(refuse_unknown_arguments(server))
    # Read & Listen's server (optional): its costs, word ranks and Japanese readings.
    client = reader or ReaderClient(reader_settings)
    # add_audio_from_url's downloads: a real fetcher unless a test passes a faked one.
    # Native speakers' recordings from Wikimedia Commons (tests pass one with a faked network).
    recorder = native.NativeRecorder(cm, commons or Commons(user_agent="franki-mcp-native/1.0"))
    # Content audits: their definitions, and what's been checked and found, kept beside the collection's folder.
    store = audits or AuditStore(cm.path.parent.parent / "audits.sqlite")
    tools.register(server, cm, speech, client, downloads, recorder, store, file_new=partial(tiers.file_new, cm, client))
    audits_module.register(server, cm, store, client)
    native.register(server, cm, recorder)
    leveling.register(server, cm)
    takes.register(server, cm)
    # Wiktionary's inflection tables, kept beside the collection's folder.
    tables = unimorph or forms.UniMorph(cm.path.parent.parent / "unimorph")
    forms.register(server, cm, tables, client)
    reader_tools.register(server, client)
    # Followed videos and shows, and marking videos watched and episodes played.
    media.register(server, client)
    # The Omnilanguage house style: its guide, its lint and the cards a note no longer makes.
    lint.register(server, cm)
    # IPA for the Pronunciation field, from the same server.
    pronunciation.register(server, cm, client)
    # A Russian word's stress mark for the Stress field, from the same Wiktionary pages as the tables.
    stress.register(server, cm, tables)
    # Ordering new cards by how common the word is, with the ranks from the same server.
    frequency.register(server, cm, client)
    # Skill cards: the app's drills and single cards, added by the hourly job where a deck's switch is on.
    skills.register(server, cm)
    # Sentence frames: the app's patterns with a slot, and the learner's own, from their phrase notes.
    frames.register(server, cm)
    # Crams: the plan for a lesson, kept in the collection by the app; talking points, questions and phrases added here.
    crams.register(server, cm)
    # Filing a language deck's notes into tier subdecks, each with its own desired retention.
    tiers.register(server, cm, client)
    # Which words the collection already has, matched by the forms each note lists.
    known_words.register(server, cm, client)
    # The pictures the cards have, so a thing keeps one in every language.
    pictures.register(server, cm)
    # The weekly review and the week's focus, the cards' side from the review log and the rest from Read & Listen.
    week.register(server, cm, client)
    # Step-by-step guides for the routines (studying, flags, words from media), as skill:// resources and a tool.
    agent_skills.register(server)
    return server
