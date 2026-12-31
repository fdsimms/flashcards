"""The tools against a real Anki sync server: what they change reaches Anki on another device."""

from __future__ import annotations

import asyncio
import base64
import json
import time

import pytest

from anki.collection import Collection  # noqa: F401 - first, for the anki package's imports
from conftest import call, call_error

pytestmark = pytest.mark.anyio

THAI = "👅 Languages::🐘 ภาษาไทย"
TRIVIA = "🧠 Trivia"


async def test_lists_decks_and_note_types(client):
    decks = {d["deck"]: d for d in (await call(client, "list_decks"))["decks"]}
    assert THAI in decks and TRIVIA in decks
    types = {t["note_type"]: t for t in (await call(client, "list_note_types"))["note_types"]}
    assert types["Basic"]["fields"] == ["Front", "Back"]
    assert types["Cloze"]["is_cloze"]


async def test_deck_totals_match_a_search_and_roll_up_into_parents(client):
    decks = {d["deck"]: d for d in (await call(client, "list_decks"))["decks"]}
    waiting = await call(client, "find_notes", query=f'"deck:{TRIVIA}" is:new -is:suspended -is:buried')
    assert decks[TRIVIA]["totals"]["new"]["notes"] == waiting["total"] > 0
    # A card in a filtered deck counts in the deck it came from: Peru's card is one of these.
    assert decks[TRIVIA]["totals"]["new"]["cards"] >= decks[TRIVIA]["totals"]["new"]["notes"]
    parent = THAI.split("::")[0]
    assert decks[parent]["totals"]["new"]["notes"] >= decks[THAI]["totals"]["new"]["notes"]
    # Skill cards are counted under their own state and in no other.
    skilled = await call(client, "find_notes", query=f'"deck:{TRIVIA}" tag:skill')
    assert decks[TRIVIA]["totals"].get("skills", {"notes": 0})["notes"] == skilled["total"]
    # A state with nothing in it is left out rather than listed as zero.
    assert all(v["cards"] > 0 for d in decks.values() for v in d["totals"].values())


async def test_finds_and_reads_notes(client):
    found = await call(client, "find_notes", query='"deck:🧠 Trivia" Capital')
    assert found["total"] == 4  # Peru's card sits in a filtered deck but its home is Trivia
    peru = next(n for n in found["notes"] if n["preview"] == "Capital of Peru?")
    full = (await call(client, "get_notes", note_ids=[peru["note_id"]]))["notes"][0]
    assert full["fields"]["Back"] == "Lima"
    assert full["cards"][0]["deck"] == TRIVIA and full["cards"][0]["filtered_deck"] == "Filtered Deck 1"
    # `fields` returns just those fields and leaves the cards out; a field the note lacks is refused with its fields.
    slim = (await call(client, "get_notes", note_ids=[peru["note_id"]], fields=["Back"]))["notes"][0]
    assert slim["fields"] == {"Back": "Lima"} and "cards" not in slim
    assert "has no field Nope" in await call_error(client, "get_notes", note_ids=[peru["note_id"]], fields=["Nope"])
    assert "couldn't read the search" in await call_error(client, "find_notes", query='"deck:')


async def test_added_notes_reach_another_device(client, desktop):
    out = await call(client, "add_notes", notes=[
        {"deck": TRIVIA, "note_type": "Basic", "fields": {"Front": "Capital of Ecuador?", "Back": "Quito"}, "tags": ["geo"]},
        {"deck": TRIVIA, "note_type": "Basic", "fields": {"Front": "Capital of Chile?", "Back": "Santiago"}},
        {"deck": "Nowhere", "note_type": "Basic", "fields": {"Front": "x"}},
        {"deck": TRIVIA, "note_type": "Basic", "fields": {"Front": "y", "Answer": "z"}},
    ])
    assert out["added"] == 1
    errors = [r.get("error", "") for r in out["results"]]
    assert "same first field" in errors[1]
    assert 'no deck called "Nowhere"' in errors[2]
    assert "has no field 'Answer'" in errors[3]
    desktop.run("sync")
    fronts = [n[6].split("\x1f")[0] for n in desktop.run("dump")["dump"]["notes"]]
    assert "Capital of Ecuador?" in fronts


async def test_updates_tags_and_deletes(client, desktop):
    nid = (await call(client, "find_notes", query='"Front:Capital of Bolivia?"'))["notes"][0]["note_id"]
    await call(client, "update_notes", updates=[{"note_id": nid, "fields": {"Back": "Sucre"}, "add_tags": ["south-america"]}])
    note = (await call(client, "get_notes", note_ids=[nid]))["notes"][0]
    assert note["fields"]["Back"] == "Sucre" and "south-america" in note["tags"]
    assert (await call(client, "manage_tags", action="rename", old_name="south-america", new_name="americas"))["notes_changed"] == 1
    assert "americas" in (await call(client, "manage_tags", action="list"))["tags"]
    assert "Nothing was deleted" in await call_error(client, "delete_notes", note_ids=[nid, 123])
    too_many = [{"note_id": nid, "tags": []}] * 101
    assert "Up to 100" in await call_error(client, "update_notes", updates=too_many)
    assert "Up to 100" in await call_error(client, "get_notes", note_ids=[nid] * 101)
    assert "Up to 100" in await call_error(client, "card_memory_state", card_ids=[1] * 101)
    assert (await call(client, "delete_notes", note_ids=[nid]))["deleted"] == 1
    desktop.run("sync")
    assert all(n[0] != nid for n in desktop.run("dump")["dump"]["notes"])


async def test_a_note_anki_refuses_doesnt_fail_the_rest_of_an_update(client, monkeypatch):
    from anki.collection import Collection

    found = (await call(client, "find_notes", query='"deck:🧠 Trivia" Capital'))["notes"]
    refused, kept = found[0]["note_id"], found[1]["note_id"]
    update_note = Collection.update_note

    def refusing(self, note, *args, **kwargs):
        if note.id == refused:
            raise RuntimeError("the note is broken")
        return update_note(self, note, *args, **kwargs)

    monkeypatch.setattr(Collection, "update_note", refusing)
    out = await call(client, "update_notes", updates=[
        {"note_id": refused, "add_tags": ["checked"]},
        {"note_id": kept, "add_tags": ["checked"]},
    ])
    assert out["results"] == [
        {"note_id": refused, "error": "Anki refused it: the note is broken"},
        {"note_id": kept, "updated": True},
    ]
    notes = (await call(client, "get_notes", note_ids=[refused, kept]))["notes"]
    assert ["checked" in n["tags"] for n in notes] == [False, True]


async def test_card_actions(client):
    note = (await call(client, "get_notes", note_ids=[1794408858018]))["notes"][0]
    cid = note["cards"][0]["card_id"]
    await call(client, "manage_cards", action="suspend", card_ids=[cid])
    flagged = await call(client, "manage_cards", action="set_flag", card_ids=[cid], flag=1)
    assert flagged["flag_names"]["1"] == "red"
    card = (await call(client, "get_notes", note_ids=[1794408858018]))["notes"][0]["cards"][0]
    assert card["stage"] == "suspended" and card["flag"] == 1 and card["flag_name"] == "red"
    await call(client, "manage_cards", action="unsuspend", card_ids=[cid])
    await call(client, "manage_cards", action="change_deck", card_ids=[cid], deck="Default")
    await call(client, "manage_cards", action="set_due_date", card_ids=[cid], days="3")
    card = (await call(client, "get_notes", note_ids=[1794408858018]))["notes"][0]["cards"][0]
    assert card["deck"] == "Default" and card["stage"] == "review"
    await call(client, "manage_cards", action="forget", card_ids=[cid])
    card = (await call(client, "get_notes", note_ids=[1794408858018]))["notes"][0]["cards"][0]
    assert card["stage"] == "new"
    assert "set_flag needs flag" in await call_error(client, "manage_cards", action="set_flag", card_ids=[cid], flag=9)
    assert "couldn't read days" in await call_error(client, "manage_cards", action="set_due_date", card_ids=[cid], days="abc")


async def test_studies_in_anki_order_and_the_answer_reaches_another_device(client, desktop):
    first = await call(client, "study_next", deck=TRIVIA)
    card = first["card"]
    assert card and first["question_text"] and set(first["next_if"]) == {"again", "hard", "good", "easy"}
    shown = await call(client, "present_card", card_id=card["card_id"], show_answer=True)
    assert shown["answer_text"]
    await asyncio.sleep(0.3)  # the user thinks it over
    rated = await call(client, "rate_card", card_id=card["card_id"], rating=3)
    assert rated["card"]["reviews"] == card["reviews"] + 1
    # Rating it again fails: it's no longer at the top of the queue (or it is, as a learning step,
    # but then it's a new answer the user has to have seen).
    after = await call(client, "study_next", deck=TRIVIA)
    if after["card"] and after["card"]["card_id"] != card["card_id"]:
        assert "isn't the next card" in await call_error(client, "rate_card", card_id=card["card_id"], rating=3)
    desktop.run("sync")
    # Timed from when study_next showed it (revlog's time column, in ms), not from the answer.
    assert any(r[1] == card["card_id"] and r[7] >= 250 for r in desktop.run("dump")["dump"]["revlog"])


async def test_stats_gives_study_time_per_deck(client):
    def answers(t):
        if t is None:
            return 0
        learning = round((t["new_cards"]["cards"] or 0) * (t["new_cards"]["answers_per_card"] or 0))
        return learning + t["reviews"]["answers"] + t["relearning"]["answers"]

    before = (await call(client, "get_stats", deck=TRIVIA))["last_30_days"]["time"]
    # Answer one card (thinking it over for a moment), then read the time back.
    card = (await call(client, "study_next", deck=TRIVIA))["card"]
    await call(client, "present_card", card_id=card["card_id"], show_answer=True)
    await asyncio.sleep(0.3)
    await call(client, "rate_card", card_id=card["card_id"], rating=3)
    after = (await call(client, "get_stats", deck=TRIVIA))["last_30_days"]["time"]
    assert answers(after) == answers(before) + 1 and after["days_studied"] >= 1 and after["minutes_per_day_studied"] >= 0
    # The whole collection lists the top-level decks that have answers, the one just studied included.
    everything = (await call(client, "get_stats"))["last_30_days"]
    assert everything["time"] and all(t["days_studied"] for t in everything["time_by_subdeck"].values())
    # A deck nothing was answered in has no time to report.
    await call(client, "create_deck", name="Empty deck")
    assert (await call(client, "get_stats", deck="Empty deck"))["last_30_days"]["time"] is None


async def test_a_preset_no_deck_uses_is_listed_and_read_by_name(client):
    p6 = [round(0.1 + i / 10, 4) for i in range(21)]
    await call(client, "set_fsrs_settings", deck=THAI, params=p6, desired_retention=0.85)
    await call(client, "set_deck_preset", decks=[THAI], preset="Moved", copy_from="🧠 Trivia")
    rows = (await client.call_tool("fsrs_overview", {})).structured_content["result"]
    assert rows[-1] == {"preset": "Thai preset", "decks_sharing_it": [], "unused": True, "desired_retention": pytest.approx(0.85)}
    assert not any(r.get("unused") for r in rows[:-1])
    got = await call(client, "get_fsrs_settings", preset="Thai preset")
    assert got["params"] == pytest.approx(p6) and got["decks_sharing_it"] == [] and got["tier_decks_following_it"] == []
    assert (await call(client, "get_fsrs_settings", preset="Moved"))["decks_sharing_it"] == [THAI]
    assert "not both" in await call_error(client, "get_fsrs_settings", deck=THAI, preset="Moved")
    assert "not both" in await call_error(client, "get_fsrs_settings")
    assert "Thai preset (no decks)" in await call_error(client, "get_fsrs_settings", preset="Thai")


async def test_stats_and_fsrs(client):
    stats = await call(client, "get_stats", deck=THAI)
    assert stats["cards"]["mature"] + stats["cards"]["young"] == 2
    assert sum(stats["cards"].values()) == 4
    fsrs = await call(client, "get_fsrs_settings", deck=THAI)
    assert fsrs["fsrs_enabled"] and THAI in fsrs["decks_sharing_it"]
    # A new preset has Anki's defaults, named as Deck options names them.
    assert (fsrs["new_card_gather_order"], fsrs["new_card_sort_order"], fsrs["new_cards_mix"]) == (
        "Deck", "Card type, then order gathered", "Mix with reviews")
    assert fsrs["day_long_learning_mix"] == "Mix with reviews" and fsrs["review_order"] == "Due date, then random"
    out = await call(client, "set_fsrs_settings", deck=THAI, desired_retention=0.85, new_per_day=7)
    assert THAI in out["decks_affected"]
    fsrs = await call(client, "get_fsrs_settings", deck=THAI)
    assert fsrs["desired_retention"] == pytest.approx(0.85) and fsrs["new_per_day"] == 7
    assert "between 0.7 and 0.99" in await call_error(client, "set_fsrs_settings", deck=THAI, desired_retention=1.5)
    # The gather order is set by the name get_fsrs_settings gives it, and a name it doesn't know lists the ones it does.
    await call(client, "set_fsrs_settings", deck=THAI, new_card_gather_order="Random cards")
    assert (await call(client, "get_fsrs_settings", deck=THAI))["new_card_gather_order"] == "Random cards"
    out = await call(client, "set_fsrs_settings", deck=THAI, new_card_gather_order="deck")
    assert out["decks_affected"] and "tier_presets_changed" in out
    assert (await call(client, "get_fsrs_settings", deck=THAI))["new_card_gather_order"] == "Deck"
    assert "Ascending position" in await call_error(client, "set_fsrs_settings", deck=THAI, new_card_gather_order="shuffled")
    # Burying siblings: off in a new preset, and each switch changes on its own.
    bury = ("bury_new_siblings", "bury_review_siblings", "bury_interday_learning_siblings")
    assert [fsrs[k] for k in bury] == [False, False, False]
    await call(client, "set_fsrs_settings", deck=THAI, bury_new_siblings=True, bury_review_siblings=True)
    fsrs = await call(client, "get_fsrs_settings", deck=THAI)
    assert [fsrs[k] for k in bury] == [True, True, False]
    await call(client, "set_fsrs_settings", deck=THAI, bury_review_siblings=False, bury_interday_learning_siblings=True)
    fsrs = await call(client, "get_fsrs_settings", deck=THAI)
    assert [fsrs[k] for k in bury] == [True, False, True] and fsrs["new_per_day"] == 7
    # 19 numbers take effect even over 21 already there, which Anki would otherwise schedule with.
    p6 = [round(0.1 + i / 10, 4) for i in range(21)]
    await call(client, "set_fsrs_settings", deck=THAI, params=p6)
    assert (await call(client, "get_fsrs_settings", deck=THAI))["params"] == pytest.approx(p6)
    await call(client, "set_fsrs_settings", deck=THAI, params=p6[:19])
    assert (await call(client, "get_fsrs_settings", deck=THAI))["params"] == pytest.approx(p6[:19])
    opt = await call(client, "optimize_fsrs", deck=THAI)
    assert opt["applied"] is False


async def test_retention_reaches_the_cards_as_anki_saves_it(client, desktop):
    # Keeping dates: the Thai deck's studied cards take the new retention, and none moves.
    out = await call(client, "set_fsrs_settings", deck=THAI, desired_retention=0.8)
    assert "cards_rescheduled" not in out
    desktop.run("sync")
    dump = desktop.run("dump")["dump"]
    thai = [c for c in dump["cards"] if c[2] == 1794408857990 and c[6] != 0]
    assert thai and all(json.loads(c[-1])["dr"] == 0.8 for c in thai)
    assert not [r for r in dump["revlog"] if r[-1] == 5]
    # Rescheduling: its two review cards get new due dates, each with a Rescheduled review log row.
    out = await call(client, "set_fsrs_settings", deck=THAI, desired_retention=0.95, reschedule=True)
    assert out["cards_rescheduled"] == 2
    desktop.run("sync")
    assert len([r for r in desktop.run("dump")["dump"]["revlog"] if r[-1] == 5]) == 2


async def test_finds_a_deck_without_its_emoji_or_parents(client):
    # The name as the deck list says it, without the emoji and the deck above, finds the one deck it means.
    assert (await call(client, "get_stats", deck="ภาษาไทย"))["deck"] == THAI
    assert (await call(client, "get_stats", deck="languages::ภาษาไทย"))["deck"] == THAI
    assert (await call(client, "get_stats", deck="trivia"))["deck"] == TRIVIA
    assert 'no deck called "Nowhere"' in await call_error(client, "get_stats", deck="Nowhere")


async def test_a_deck_can_leave_a_shared_preset(client, desktop):
    before = await call(client, "get_fsrs_settings", deck=TRIVIA)
    shared = before["decks_sharing_it"]
    out = await call(client, "set_deck_preset", decks=[TRIVIA], preset="Trivia", copy_from=TRIVIA)
    assert out["created"] and out["moved"] == [{"deck": TRIVIA, "was_on": before["preset"]}]
    got = await call(client, "get_fsrs_settings", deck=TRIVIA)
    assert got["preset"] == "Trivia" and got["decks_sharing_it"] == [TRIVIA]
    # The copy starts as the old preset was, and the one it left keeps its other decks.
    assert got["new_per_day"] == before["new_per_day"] and got["params"] == before["params"]
    other = next(d for d in shared if d != TRIVIA)
    assert TRIVIA not in (await call(client, "get_fsrs_settings", deck=other))["decks_sharing_it"]
    # Changing the new preset's limit leaves the old one alone.
    await call(client, "set_fsrs_settings", deck=TRIVIA, new_per_day=33)
    assert (await call(client, "get_fsrs_settings", deck=other))["new_per_day"] == before["new_per_day"]
    # A second call finds it by name and moves nothing already on it.
    again = await call(client, "set_deck_preset", decks=[TRIVIA], preset="Trivia")
    assert not again["created"] and again["moved"] == []
    assert "copy_from" in await call_error(client, "set_deck_preset", decks=[THAI], preset="No such preset")
    assert "already a preset" in await call_error(client, "set_deck_preset", decks=[THAI], preset="Trivia", copy_from=THAI)
    assert 'no deck called "Nowhere"' in await call_error(client, "set_deck_preset", decks=["Nowhere"], preset="Trivia")
    desktop.run("sync")  # reaches the other device


async def test_progress_gates_are_kept_in_the_collection(client, desktop):
    assert await call(client, "get_progress_gates") == {"time_budget": None, "gates": [], "daily_goals": [], "maintaining": {}}
    out = await call(client, "set_progress_gate", decks=[THAI, TRIVIA], cap=40)
    assert out["decks"] == [THAI, TRIVIA]
    assert (await call(client, "get_progress_gates"))["gates"] == [{"deck": THAI, "cap": 40}, {"deck": TRIVIA, "cap": 40}]
    await call(client, "set_progress_gate", decks=[TRIVIA])  # no cap: off
    assert (await call(client, "get_progress_gates"))["gates"] == [{"deck": THAI, "cap": 40}]
    for bad in (0, 5001):
        assert "from 1 to 5000" in await call_error(client, "set_progress_gate", decks=[THAI], cap=bad)
    assert 'no deck called "Nowhere"' in await call_error(client, "set_progress_gate", decks=["Nowhere"], cap=5)
    # The other device keeps the key without knowing it, under the id the phone reads it by.
    desktop.run("sync")
    col = Collection(str(desktop.path))
    try:
        assert col.get_config("frankiProgressGates") == {str(col.decks.id_for_name(THAI)): 40}
    finally:
        col.close()


async def test_daily_goals_set_new_cards_per_day_and_refuse_a_gate(client, cm):
    def keep_to_goals(col):
        ids = {n.name: str(n.id) for n in col.decks.all_names_and_ids()}
        # Thai is kept to minutes (its own config value), Trivia to cards; a value that isn't a goal is left out.
        col.set_config("frankiDailyGoals", {ids[TRIVIA]: 40, ids[THAI]: 120, "999": 5})
        col.set_config("frankiDailyGoalMinutes", {ids[THAI]: 20, "998": 5, ids[TRIVIA]: 5000})
        col.set_config("frankiDailyGoalAverage", {ids[THAI]: 1, ids[TRIVIA]: 2})

    await cm.write(keep_to_goals)
    out = await call(client, "get_progress_gates")
    listed = {d["deck"]: d for d in (await call(client, "list_decks"))["decks"]}
    # A deck in both kinds reads as minutes, as Franki does; 5000 minutes is no goal, so Trivia stays at cards.
    # Only a 1 marks the average, so Trivia (marked 2) keeps to every day.
    assert [(g["deck"], g["goal"], g["unit"], g["fit"], g["sets"]) for g in out["daily_goals"]] == [
        (THAI, 20, "minutes", "average", "new cards per day"),
        (TRIVIA, 40, "cards", "every_day", "new cards per day"),
    ]
    # Today's room is read the way Anki's queue reads it: the preset's limit until the deck has its own
    # (what a goal sets), then a limit for today only; new cards started on an earlier day aren't counted.
    preset = (await call(client, "get_fsrs_settings", deck=THAI))["new_per_day"]
    thai = out["daily_goals"][0]
    assert (thai["new_limit"], thai["new_studied_today"], thai["new_left"]) == (preset, 0, listed[THAI]["new"])

    def tune(col):
        deck = col.decks.get(col.decks.id_for_name(THAI))
        deck["newLimit"] = 7
        deck["newToday"] = [col.sched.today, 3]
        col.decks.save(deck)
        trivia = col.decks.get(col.decks.id_for_name(TRIVIA))
        trivia["newLimit"] = 7
        trivia["newLimitToday"] = {"limit": 2, "today": col.sched.today}
        trivia["newToday"] = [col.sched.today - 1, 5]
        col.decks.save(trivia)

    await cm.write(tune)
    goals = {g["deck"]: g for g in (await call(client, "get_progress_gates"))["daily_goals"]}
    assert (goals[THAI]["new_limit"], goals[THAI]["new_studied_today"]) == (7, 3)
    assert (goals[TRIVIA]["new_limit"], goals[TRIVIA]["new_studied_today"]) == (2, 0)
    # A goal and a gate are never both on: a gate is refused for a goal deck, and turned off without a word.
    assert "kept to a daily goal" in await call_error(client, "set_progress_gate", decks=[TRIVIA], cap=30)
    await call(client, "set_progress_gate", decks=[TRIVIA])
    assert THAI in (await call(client, "get_fsrs_settings", deck=THAI))["new_per_day_set_by_daily_goal"]
    assert (await call(client, "set_fsrs_settings", deck=THAI, new_per_day=8))["new_per_day_set_by_daily_goal"] == [THAI]
    assert "new_per_day_set_by_daily_goal" not in await call(client, "set_fsrs_settings", deck=THAI, desired_retention=0.9)


async def test_media_reaches_the_server(client, cm, desktop):
    name = (await call(client, "store_media", filename="hello.txt", data_base64=base64.b64encode(b"hi").decode()))["filename"]
    assert name == "hello.txt"
    cm.wait_for_media()
    desktop.run("media-sync")
    assert (desktop.path.parent / "collection.media" / "hello.txt").read_bytes() == b"hi"


async def test_fetches_media_at_its_first_sync(client, cm, desktop, tmp_path):
    desktop.run("media-sync")
    await call(client, "list_decks")
    cm.wait_for_media()
    assert any((tmp_path / "mcp" / "collection.media").iterdir())


async def test_sees_changes_made_in_anki_and_follows_a_full_sync(client, desktop):
    await call(client, "list_decks")
    desktop.run("add-note", TRIVIA, "Capital of Peru?", "Lima", "dup" , "+", "sync")
    found = await call(client, "find_notes", query="tag:dup")
    assert found["total"] == 1
    # Another device replaces the server's collection (Anki's "Upload" on a full sync); this copy
    # had nothing unsent, so it takes the server's.
    desktop.run("add-field", "Basic", "Extra", "+", "upload")
    types = {t["note_type"]: t for t in (await call(client, "list_note_types"))["note_types"]}
    assert types["Basic"]["fields"] == ["Front", "Back", "Extra"]


async def test_a_full_sync_with_unsent_changes_is_refused_until_told_to_take_the_server(client, cm, desktop):
    await call(client, "list_decks")

    def change_here_while_another_device_uploads(col):
        note = col.new_note(col.models.by_name("Basic"))
        note["Front"] = "Only on the MCP"
        col.add_note(note, col.decks.id_for_name(TRIVIA))
        desktop.run("add-field", "Basic", "Extra", "+", "upload")

    # The sync after the change finds the server's collection replaced: nothing is overwritten.
    await cm.write(change_here_while_another_device_uploads)
    for _ in range(2):  # and it stays refused, rather than taking the server's on a second try
        assert "sync_now with take_server=true" in await call_error(client, "sync_now")
    await call(client, "sync_now", take_server=True)
    types = {t["note_type"]: t for t in (await call(client, "list_note_types"))["note_types"]}
    assert types["Basic"]["fields"] == ["Front", "Back", "Extra"]
    assert (await call(client, "find_notes", query='"Front:Only on the MCP"'))["total"] == 0
    await call(client, "sync_now")  # and syncs normally from then on


async def test_an_unsent_setting_is_a_change_a_full_sync_would_lose(client, cm, desktop):
    await call(client, "list_decks")

    def set_here_while_another_device_uploads(col):
        col.set_config("frankiFormsAutoFill", True)
        desktop.run("add-field", "Basic", "Extra", "+", "upload")

    await cm.write(set_here_while_another_device_uploads)
    assert "sync_now with take_server=true" in await call_error(client, "sync_now")
    await call(client, "sync_now", take_server=True)


async def test_studying_alone_doesnt_count_as_a_change_a_full_sync_would_lose(client, cm, desktop):
    await call(client, "list_decks")

    def pick_a_deck_while_another_device_uploads(col):
        col.decks.select(col.decks.id_for_name(TRIVIA))
        desktop.run("add-field", "Basic", "Extra", "+", "upload")

    await cm.write(pick_a_deck_while_another_device_uploads)
    await call(client, "sync_now")


async def test_flagged_cards_are_found_with_their_reason_and_resolved(client, desktop):
    note = (await call(client, "get_notes", note_ids=[1794408858018]))["notes"][0]
    cid = note["cards"][0]["card_id"]
    assert (await call(client, "flagged_cards"))["total"] == 0
    # What Franki's "Flag for an agent" writes: the purple flag and a reason tag.
    await call(client, "manage_cards", action="set_flag", card_ids=[cid], flag=7)
    await call(client, "manage_tags", action="add", note_ids=[note["note_id"]], tags=["flag::audio", "flagnote::" + "Remove (เสียใจ) from it".encode().hex(), "keep"])
    out = await call(client, "flagged_cards")
    assert out["total"] == 1
    flagged = out["cards"][0]
    assert flagged["card_id"] == cid and flagged["reason"] == "audio" and flagged["fields"] == note["fields"]
    assert flagged["note_from_user"] == "Remove (เสียใจ) from it"
    assert (await call(client, "flagged_cards", deck=THAI))["total"] == 0  # the flagged card is in another deck
    assert "no deck called" in await call_error(client, "flagged_cards", deck="Nowhere")

    # A card that isn't flagged is refused, and nothing is changed.
    other_note = next(n for n in (await call(client, "find_notes", query="-flag:7", limit=5))["notes"] if n["note_id"] != note["note_id"])
    other = (await call(client, "get_notes", note_ids=[other_note["note_id"]]))["notes"][0]["cards"][0]["card_id"]
    assert "isn't flagged" in await call_error(client, "resolve_flag", card_ids=[other])
    assert (await call(client, "flagged_cards"))["total"] == 1

    assert (await call(client, "resolve_flag", card_ids=[cid]))["resolved"] == 1
    assert (await call(client, "flagged_cards"))["total"] == 0
    tags = (await call(client, "get_notes", note_ids=[note["note_id"]]))["notes"][0]["tags"]
    assert "keep" in tags and not any(t.lower().startswith(("flag::", "flagnote::")) for t in tags)


async def test_the_server_instructions_explain_studying(client):
    assert "Never rate a card" in client.instructions
    assert "resolve_flag" in client.instructions


async def test_changes_templates_and_styling_without_a_full_sync(client, desktop):
    nt = await call(client, "get_note_type", note_type="Basic")
    assert nt["card_types"][0]["front"] == "{{Front}}" and nt["css"]
    await call(client, "update_note_type", note_type="Basic",
               card_types={"Card 1": {"front": "<div class=q>{{Front}}</div>"}}, css=nt["css"] + "\n.q { font-size: 30px; }")
    assert "has no card type 'Card 9'" in await call_error(client, "update_note_type", note_type="Basic", card_types={"Card 9": {"front": "x"}})
    assert "Anki refused" in await call_error(client, "update_note_type", note_type="Basic", card_types={"Card 1": {"front": "{{Nope}}"}})
    out = desktop.run("sync")
    assert "full" not in str(out).lower()
    templates = [t for t in desktop.run("dump")["dump"]["templates"]]
    assert len(templates) > 0
    found = (await call(client, "get_note_type", note_type="Basic"))["card_types"][0]["front"]
    assert found == "<div class=q>{{Front}}</div>"


async def test_creates_a_note_type_without_a_full_sync(client, desktop):
    reply = {"name": "Reply", "front": "<div class=ask>{{Ask}}</div>", "back": "{{FrontSide}}<hr id=answer>{{Replies}}"}
    made = await call(client, "create_note_type", name="Reply", fields=["Ask", "Replies"], card_types=[reply], css=".ask { font-size: 28px; }")
    assert made == {"note_type": "Reply", "fields": ["Ask", "Replies"], "card_types": ["Reply"]}
    nt = await call(client, "get_note_type", note_type="Reply")
    assert nt["card_types"][0]["front"] == reply["front"] and nt["css"] == ".ask { font-size: 28px; }"

    assert 'already a note type called "Reply"' in await call_error(client, "create_note_type", name="reply", fields=["A"], card_types=[reply])
    assert "given twice" in await call_error(client, "create_note_type", name="Twice", fields=["A", "a"], card_types=[reply])
    assert "can't be empty" in await call_error(client, "create_note_type", name="Colon", fields=["A:B"], card_types=[reply])
    assert "Anki refused" in await call_error(client, "create_note_type", name="Broken", fields=["Ask"],
                                              card_types=[{"name": "Card 1", "front": "{{Nope}}", "back": "x"}])
    assert not any(t["note_type"] in ("Twice", "Colon", "Broken") for t in (await call(client, "list_note_types"))["note_types"])

    added = await call(client, "add_notes", notes=[{"deck": TRIVIA, "note_type": "Reply", "fields": {"Ask": "กินข้าวหรือยัง", "Replies": "กินแล้ว"}}])
    assert added["results"][0]["cards"] == 1
    out = desktop.run("sync")
    assert "full" not in str(out).lower()
    assert "Reply" in [row[1] for row in desktop.run("dump")["dump"]["notetypes"]]


async def test_filtered_decks(client):
    made = await call(client, "filtered_deck", action="create", name="Cram", search=f'"deck:{TRIVIA}"', order="random", reschedule=False)
    assert made["cards"] > 0
    assert any(d["deck"] == "Cram" for d in (await call(client, "list_decks"))["decks"])
    await call(client, "filtered_deck", action="empty", name="Cram")
    assert (await call(client, "filtered_deck", action="rebuild", name="Cram"))["cards"] > 0
    await call(client, "filtered_deck", action="delete", name="Cram")
    assert not any(d["deck"] == "Cram" for d in (await call(client, "list_decks"))["decks"])
    # Only the cards the search names: a new deck's empty second search term used to gather others too.
    narrow = await call(client, "filtered_deck", action="create", name="Narrow", search=f'"deck:{TRIVIA}" "Front:Capital of Bolivia?"')
    assert narrow["cards"] == 1
    await call(client, "filtered_deck", action="delete", name="Narrow")
    assert "normal deck" in await call_error(client, "filtered_deck", action="empty", name=TRIVIA)
    assert "no filtered deck" in await call_error(client, "filtered_deck", action="rebuild", name="Nope")


async def test_memory_state_after_an_answer(client):
    first = (await call(client, "study_next", deck=TRIVIA))["card"]
    before = (await call(client, "card_memory_state", card_ids=[first["card_id"]]))["cards"][0]
    await call(client, "rate_card", card_id=first["card_id"], rating=3)
    after = (await call(client, "card_memory_state", card_ids=[first["card_id"]]))["cards"][0]
    assert before.get("memory_state", "x") is None or before.get("stability_days")
    assert after["stability_days"] > 0 and 1 <= after["difficulty"] <= 10 and 0 <= after["difficulty_percent"] <= 100
    assert after["desired_retention"]


async def test_deletes_media_only_when_unused_unless_asked(client, cm, desktop):
    desktop.run("media-sync")  # the fixture's images reach the server, and from it the MCP
    await call(client, "sync_now")
    cm.wait_for_media()
    flag = (await call(client, "get_notes", note_ids=[1794408858030]))["notes"][0]["fields"]["Front"].split('src="')[1].split('"')[0]
    await call(client, "store_media", filename="spare.txt", data_base64=base64.b64encode(b"x").decode())
    cm.wait_for_media()
    desktop.run("media-sync")
    assert (desktop.path.parent / "collection.media" / "spare.txt").exists()
    out = await call(client, "delete_media", filenames=["spare.txt", flag, "missing.png"])
    assert out["deleted"] == 1
    errors = {r["filename"]: r.get("error", "") for r in out["results"]}
    assert "Notes still use it" in errors[flag] and "no media file" in errors["missing.png"]
    cm.wait_for_media()
    desktop.run("media-sync")
    assert not (desktop.path.parent / "collection.media" / "spare.txt").exists()


async def test_a_file_used_under_its_html_spelling_is_kept(client):
    # Anki's editor writes a space in <img src> as %20, and a field's & is &amp;.
    name = (await call(client, "store_media", filename="my pic & more.jpg", data_base64=base64.b64encode(b"x").decode()))["filename"]
    assert name == "my pic & more.jpg"
    await call(client, "add_notes", notes=[
        {"deck": TRIVIA, "note_type": "Basic", "fields": {"Front": "Which picture?", "Back": '<img src="my%20pic%20&amp;%20more.jpg">'}},
    ])
    out = await call(client, "delete_media", filenames=[name])
    assert out["deleted"] == 0 and "Notes still use it" in out["results"][0]["error"]


async def test_a_file_a_card_template_or_its_styling_uses_is_kept(client, cm):
    names = [(await call(client, "store_media", filename=n, data_base64=base64.b64encode(b"x").decode()))["filename"]
             for n in ("_logo 1.png", "_font.ttf", "_spare.png")]

    def use(col):
        nt = col.models.by_name("Basic")
        nt["tmpls"][0]["afmt"] += '<img src="_logo%201.png">'
        nt["css"] += "@font-face { font-family: f; src: url('_font.ttf'); }"
        col.models.update_dict(nt)

    await cm.write(use)
    out = await call(client, "delete_media", filenames=names)
    assert [r.get("used_by_note_types") for r in out["results"]] == [["Basic"], ["Basic"], None] and out["deleted"] == 1
    assert "Note types still use it in their cards (Basic)" in out["results"][0]["error"]
    assert (await call(client, "delete_media", filenames=names[:2], even_if_used=True))["deleted"] == 2


async def test_cards_come_as_text_unless_html_is_asked_for(client):
    card = (await call(client, "study_next", deck=TRIVIA))["card"]["card_id"]
    plain = await call(client, "present_card", card_id=card, show_answer=True)
    assert plain["question_text"] and plain["answer_text"]
    assert "question_html" not in plain and "answer_html" not in plain
    full = await call(client, "present_card", card_id=card, show_answer=True, include_html=True)
    assert full["answer_html"] and "<style" not in full["question_html"] and "<style" not in full["answer_html"]
    assert "question_html" not in await call(client, "study_next", deck=TRIVIA)


async def test_create_deck_refuses_empty_names(client):
    for name in ("", "  ", "A::", "::B", "A::::B"):
        assert "empty" in await call_error(client, "create_deck", name=name)


async def test_deck_names_with_search_characters_are_matched_literally(client):
    await call(client, "create_deck", name='Odd_deck "x"')
    stats = await call(client, "get_stats", deck='Odd_deck "x"')
    assert stats  # no search error for a quote or an underscore in the name
    await call(client, "flagged_cards", deck='Odd_deck "x"')


async def test_moving_cards_into_a_filtered_deck_says_why(client):
    found = await call(client, "find_notes", query='"deck:🧠 Trivia" Capital')
    full = (await call(client, "get_notes", note_ids=[found["notes"][0]["note_id"]]))["notes"][0]
    card_id = full["cards"][0]["card_id"]
    err = await call_error(client, "manage_cards", action="change_deck", card_ids=[card_id], deck="Filtered Deck 1")
    assert "filtered deck" in err


async def test_text_overrides_need_note_ids(client):
    found = await call(client, "find_notes", query='"deck:🧠 Trivia" Capital')
    err = await call_error(
        client, "add_tts_audio", dry_run=False, note_ids=[found["notes"][0]["note_id"]], source_fields=["Front"],
        target_field="Back", voice="en-US-JennyNeural", text_overrides={"not-an-id": "x"},
    )
    assert "note ids" in err


async def test_a_drawing_is_written_and_read_by_its_name(client, desktop):
    desktop.run(
        "add-notetype", "Omnilanguage", "Entry,Meaning,Icon",
        "+", "add-fields-note", "Omnilanguage", "Deutsch", json.dumps({"Entry": "Pferd", "Meaning": "horse"}),
        "+", "sync",
    )
    nid = (await call(client, "find_notes", query="Pferd"))["notes"][0]["note_id"]
    out = await call(client, "update_notes", allow_nonstandard=True, updates=[{"note_id": nid, "fields": {"Icon": "drawing:horse"}}])
    assert out["results"][0]["updated"]
    # Read by its name, which can be written back, and kept as the drawing itself, which is what a phone draws.
    assert (await call(client, "get_notes", note_ids=[nid], fields=["Icon"]))["notes"][0]["fields"] == {"Icon": "drawing:horse"}
    assert (await call(client, "find_notes", query="Icon:*~2.4*"))["total"] == 1
    assert (await call(client, "find_notes", query="Icon:drawing*"))["total"] == 0


async def test_one_word_in_two_languages_is_not_a_duplicate(client, desktop):
    # One Omnilanguage note type holds every language: German "in" and Norwegian "in" are two notes.
    desktop.run(
        "add-notetype", "Omnilanguage", "Entry,Meaning,Language",
        "+", "add-fields-note", "Omnilanguage", "Deutsch", json.dumps({"Entry": "in", "Meaning": "in", "Language": "german"}),
        "+", "sync",
    )

    def note(language: str) -> dict:
        return {"deck": "Deutsch", "note_type": "Omnilanguage", "fields": {"Entry": "in", "Meaning": "in (trendy)", "Language": language}}

    out = await call(client, "add_notes", notes=[note("norwegian"), note("german")], allow_nonstandard=True, record_audio=False)
    assert "note_id" in out["results"][0]
    assert "same first field" in out["results"][1]["error"]


def test_flag_names_are_the_users_own_else_the_color():
    from franki_mcp.tools import _flag_name

    class Col:
        def __init__(self, labels):
            self.labels = labels

        def get_config(self, key, default=None):
            return self.labels if key == "flagLabels" else default

    assert _flag_name(Col({"1": "Hard words"}), 1) == "Hard words"
    assert _flag_name(Col({"1": "  "}), 1) == "red"
    assert _flag_name(Col({}), 7) == "purple"
    assert _flag_name(Col(None), 4) == "blue"
    assert _flag_name(Col({}), 0) is None


async def test_set_daily_goal_fit_marks_goal_decks_and_refuses_the_rest(client, cm):
    def goals(col):
        ids = {n.name: str(n.id) for n in col.decks.all_names_and_ids()}
        col.set_config("frankiDailyGoalMinutes", {ids[THAI]: 20})
        col.set_config("frankiDailyGoals", {ids[TRIVIA]: 40})
        col.set_config("frankiDailyGoalAverage", {ids[TRIVIA]: 1, "999": 1})

    await cm.write(goals)
    async def current():
        return {g["deck"]: g["fit"] for g in (await call(client, "get_progress_gates"))["daily_goals"]}

    out = await call(client, "set_daily_goal_fit", decks=[THAI, TRIVIA], fit="average")
    assert out == {"fit": "average", "decks": [{"deck": THAI, "changed": True}, {"deck": TRIVIA, "changed": False}]}
    assert await current() == {THAI: "average", TRIVIA: "average"}
    out = await call(client, "set_daily_goal_fit", decks=[THAI], fit="every_day")
    assert out["decks"] == [{"deck": THAI, "changed": True}]
    assert await current() == {THAI: "every_day", TRIVIA: "average"}
    # The goal itself is untouched, and another deck's mark is left where it was.
    assert (await call(client, "get_progress_gates"))["daily_goals"][0]["goal"] == 20
    assert 'fit must be "every_day" or "average"' in await call_error(client, "set_daily_goal_fit", decks=[THAI], fit="sometimes")
    # Nothing is written when one deck is refused.
    await cm.write(lambda col: col.set_config("frankiDailyGoals", {}))
    assert "has no daily goal" in await call_error(client, "set_daily_goal_fit", decks=[THAI, TRIVIA], fit="every_day")
    assert (await current())[THAI] == "every_day"
    assert 'no deck called "Nowhere"' in await call_error(client, "set_daily_goal_fit", decks=["Nowhere"], fit="average")
    # A deck in the time budget has the budget's fit.
    await cm.write(lambda col: col.set_config("frankiTimeBudget", {"minutes": 45, "decks": {str(col.decks.id_for_name(THAI)): 2}}))
    assert "daily time budget" in await call_error(client, "set_daily_goal_fit", decks=[THAI], fit="average")


async def test_the_daily_time_budget_makes_its_decks_goal_decks(client, cm):
    def budget(col):
        ids = {n.name: str(n.id) for n in col.decks.all_names_and_ids()}
        # Thai is in the budget at Normal; Trivia has a goal of its own in cards, and a weight that isn't one is dropped.
        col.set_config("frankiTimeBudget", {"minutes": 45, "decks": {ids[THAI]: 2, ids[TRIVIA]: 99, "999": 4}})
        col.set_config("frankiDailyGoals", {ids[THAI]: 120, ids[TRIVIA]: 40})

    await cm.write(budget)
    out = await call(client, "get_progress_gates")
    assert out["time_budget"] == {"minutes": 45, "fit": "every_day", "decks": [{"deck": THAI, "weight": 2}]}
    # A deck in the budget reads as in it, whatever goal it also has; the other keeps its own.
    assert [(g["deck"], g["goal"], g["unit"], g.get("shared_budget"), g.get("weight")) for g in out["daily_goals"]] == [
        (THAI, 45, "minutes", True, 2),
        (TRIVIA, 40, "cards", None, None),
    ]
    # A budget that holds to the average says so, for the budget and for its decks; only "average" is that.
    await cm.write(lambda col: col.set_config("frankiTimeBudget", {"minutes": 45, "fit": "average", "decks": {str(col.decks.id_for_name(THAI)): 2}}))
    out = await call(client, "get_progress_gates")
    assert out["time_budget"]["fit"] == "average"
    assert [g["fit"] for g in out["daily_goals"] if g["deck"] == THAI] == ["average"]
    await cm.write(lambda col: col.set_config("frankiTimeBudget", {"minutes": 45, "fit": "ceiling", "decks": {str(col.decks.id_for_name(THAI)): 2}}))
    assert (await call(client, "get_progress_gates"))["time_budget"]["fit"] == "every_day"
    await cm.write(budget)
    assert "kept to a daily goal" in await call_error(client, "set_progress_gate", decks=[THAI], cap=30)
    assert THAI in (await call(client, "get_fsrs_settings", deck=THAI))["new_per_day_set_by_daily_goal"]

    # A total that isn't one is no budget, and the deck goes back to what it had.
    await cm.write(lambda col: col.set_config("frankiTimeBudget", {"minutes": 0, "decks": {}}))
    out = await call(client, "get_progress_gates")
    assert out["time_budget"] is None
    assert [(g["deck"], g["goal"], g["unit"]) for g in out["daily_goals"]] == [(THAI, 120, "cards"), (TRIVIA, 40, "cards")]


def test_a_review_is_timed_with_its_repeats_and_skill_cards_apart():
    rows = [(1, 1, 5000, 10_000), (1, 2, 3000, 20_000), (1, 1, 4000, 10_000 - 86_400_000)]
    db = type("Db", (), {"all": lambda self, _sql, _since: rows})()
    from franki_mcp import tools

    times = tools._answer_times(db, "1", 0, 100)
    # The relearning answer joins the card's review that day; the day before is a second review.
    assert (times["reviews"], times["review_secs"]) == (2, 6.0)
    words = {"seconds_per_review": 5.0, "seconds_per_new_card": 18.0}
    mine = {"reviews": tools.MIN_TIMED_SKILL_REVIEWS, "review_secs": 17.0, "new_cards": 0, "new_secs": None}
    nothing = {"reviews": 0, "review_secs": None, "new_cards": 0, "new_secs": None}
    assert tools._skill_seconds(mine, nothing, words) == {"seconds_per_skill_review": 17.0, "seconds_per_new_skill_card": 18.0}


async def test_get_time_budget_prices_each_deck_and_borrows_where_it_has_little_timing(client, cm):
    def budget(col):
        ids = {n.name: str(n.id) for n in col.decks.all_names_and_ids()}
        col.set_config("frankiTimeBudget", {"minutes": 45, "decks": {ids[THAI]: 4, ids[TRIVIA]: 2}})
        # 60 timed reviews of Thai cards, 3 seconds each, in the last 30 days (a review is a card on a study day, so
        # each card's are a day apart); an untimed one and a manual one are left out.
        cards = col.find_cards(f'"deck:{THAI}"')
        cid = cards[0]
        now = int(time.time() * 1000)
        rows = [(now - 60_000 - (k // len(cards)) * 86_400_000 - k, cards[k % len(cards)], -1, 3, 1, 1, 2500, 3000, 1) for k in range(60)]
        rows += [(now - 5_000, cid, -1, 3, 1, 1, 2500, 0, 1), (now - 4_000, cid, -1, 0, 1, 1, 2500, 9000, 4)]
        col.db.executemany("insert into revlog (id, cid, usn, ease, ivl, lastIvl, factor, time, type) values (?,?,?,?,?,?,?,?,?)", rows)
        # What any learning answer already in the collection makes a new card cost, which no deck has enough of to use as its own.
        month_ms = (col.sched.day_cutoff - 30 * 86400) * 1000
        per_card = [t for (t,) in col.db.all("select sum(time) from revlog where id >= ? and type = 0 and ease > 0 and time > 0 group by cid", month_ms)]
        return round(sum(per_card) / len(per_card) / 1000, 1) if per_card else 25.0

    new_secs = await cm.write(budget)
    out = (await call(client, "get_time_budget"))["time_budget"]
    assert out["minutes"] == 45
    by_deck = {d["deck"]: d for d in out["decks"]}
    thai, trivia = by_deck[THAI], by_deck[TRIVIA]
    assert (thai["weight"], thai["level"], trivia["level"]) == (4, "more", "normal")
    # Thai has enough timed reviews of its own, but too few new cards, so those take the collection's average (or the default).
    assert (thai["seconds_per_review"], thai["seconds_per_new_card"], thai["borrowed"]) == (3.0, new_secs, True)
    # Trivia has none of its own timing, so it takes the collection's review average, which is Thai's reviews.
    assert thai["reviews_due_today"] >= 0 and trivia["seconds_per_review"] == 3.0 and trivia["borrowed"] is True
    for d in out["decks"]:
        assert d["new_minutes"] == round(min(d["new_limit"], d["new_studied_today"] + d["new_left"]) * d["seconds_per_new_card"] / 60, 1)
        assert d["review_minutes"] == round(d["reviews_due_today"] * d["seconds_per_review"] / 60, 1)
    assert out["minutes_today"] == round(sum(d["new_minutes"] + d["review_minutes"] for d in out["decks"]), 1)
    # No budget, no answer to give.
    await cm.write(lambda col: col.remove_config("frankiTimeBudget"))
    assert await call(client, "get_time_budget") == {"time_budget": None}
