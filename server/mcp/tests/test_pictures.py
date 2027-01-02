"""Pictures the cards already have: find_pictures, an Icon taken from another note, and what's said when two
notes for one thing would have different pictures."""

from __future__ import annotations

import json

import pytest

from conftest import call, call_error
from franki_speech.icons import drawing_of

pytestmark = pytest.mark.anyio

HOODIE = "#e0604e~2.4 M10,10H110V110Z|~3 M40,10V60"
OTHER = "#4fa35a~2.4 M30,30H90V90Z"


@pytest.fixture
async def ids(client, desktop) -> dict[str, int]:
    """A hoodie Claude drew, a horse that's one of Franki's, and orange the fruit, on cards in three languages."""
    notes = [
        {"Entry": "sudadera", "Meaning": "hoodie; sweatshirt", "Language": "spanish", "PartOfSpeech": "noun", "Icon": HOODIE},
        {"Entry": "Pferd", "Meaning": "horse", "Language": "german", "PartOfSpeech": "noun", "Icon": drawing_of("horse")},
        {"Entry": "πορτοκάλι", "Meaning": "orange", "Language": "greek", "PartOfSpeech": "noun", "Icon": OTHER},
        {"Entry": "bluza", "Meaning": "sweatshirt", "Language": "polish", "PartOfSpeech": "noun"},
    ]
    args = ["add-notetype", "Omnilanguage", "Entry,Meaning,Language,PartOfSpeech,Icon"]
    for n in notes:
        args += ["+", "add-fields-note", "Omnilanguage", "Languages", json.dumps(n)]
    desktop.run(*args, "+", "sync")
    return {n["Entry"]: (await call(client, "find_notes", query=f"Entry:{n['Entry']}"))["notes"][0]["note_id"] for n in notes}


def note(entry: str, meaning: str, icon: str, part: str = "noun") -> dict:
    return {"deck": "Languages", "note_type": "Omnilanguage",
            "fields": {"Entry": entry, "Meaning": meaning, "Language": "polish", "PartOfSpeech": part, "Icon": icon}}


async def add(client, *notes: dict) -> list[dict]:
    return (await call(client, "add_notes", notes=list(notes), allow_nonstandard=True, record_audio=False))["results"]


async def icon_of(client, nid: int) -> str:
    return (await call(client, "get_notes", note_ids=[nid], fields=["Icon"]))["notes"][0]["fields"]["Icon"]


async def test_a_word_is_given_the_picture_a_card_for_the_same_thing_has(client, ids):
    words = [{"meaning": "a hoodie"}, {"meaning": "horse; steed", "part_of_speech": "noun"}, {"meaning": "orange", "part_of_speech": "adjective"},
             {"meaning": "to run (for exercise)", "part_of_speech": "verb"}, {"meaning": "justice"}]
    hoodie, horse, color, run, idea = (await call(client, "find_pictures", words=words))["words"]
    assert hoodie == {"meaning": "a hoodie", "on_card": {"icon": f"note:{ids['sudadera']}", "word": "sudadera", "language": "spanish"}}
    assert horse["on_card"] == {"icon": "drawing:horse", "word": "Pferd", "language": "german"}
    # The color isn't the fruit on the Greek card, and both of Franki's are named to choose from.
    assert color["on_card"] is None and {"drawing:orange", "drawing:orange-color"} <= set(color["drawings"])
    assert "drawing:to-run" in run["drawings"] and "drawing:to-exercise" not in run["drawings"]
    assert idea == {"meaning": "justice", "on_card": None, "drawings": []}


async def test_what_find_pictures_gives_is_what_is_written(client, ids):
    for given, kept in ((f"note:{ids['sudadera']}", HOODIE), ("drawing:horse", "drawing:horse")):
        (added,) = await add(client, note(f"x{given}", "something else", given))
        assert await icon_of(client, added["note_id"]) == kept
    out = await call(client, "update_notes", updates=[{"note_id": ids["bluza"], "fields": {"Icon": f" Note: {ids['sudadera']} "}}])
    assert out["results"] == [{"note_id": ids["bluza"], "updated": True}]
    assert await icon_of(client, ids["bluza"]) == HOODIE


async def test_a_note_with_no_picture_or_none_at_all_is_refused_by_name(client, ids):
    results = await add(client, note("a", "b", f"note:{ids['bluza']}"), note("c", "d", "note:12"))
    assert "has no picture" in results[0]["error"] and "no note 12" in results[1]["error"]
    assert all("find_pictures" in r["error"] for r in results)


async def test_a_second_picture_for_one_thing_is_saved_and_said(client, ids):
    (second,) = await add(client, note("bluza z kapturem", "hoodie", OTHER))
    (said,) = second["to_review"]
    assert "sudadera (spanish)" in said and f"note:{ids['sudadera']}" in said
    # The same picture, the color beside the fruit, and a word with no picture have nothing to say.
    quiet = await add(client, note("bluza2", "hoodie", HOODIE), note("pomarańczowy", "orange", HOODIE, "adjective"), note("koń", "horse", ""))
    assert all("to_review" not in r for r in quiet)
    # Changing the one picture a thing has is nobody else's business, and changing it on one card of two is.
    async def redrawn(entry: str) -> dict:
        return (await call(client, "update_notes", allow_nonstandard=True, updates=[{"note_id": ids[entry], "fields": {"Icon": "#fff M0,0Z"}}]))["results"][0]
    assert "to_review" not in await redrawn("πορτοκάλι")
    assert "bluza z kapturem (polish)" in (await redrawn("sudadera"))["to_review"][0]


async def test_bad_requests_say_what_to_change(client, ids):
    assert "at least one word" in await call_error(client, "find_pictures", words=[])
    assert "Up to 200" in await call_error(client, "find_pictures", words=[{"meaning": "x"}] * 201)


async def test_a_word_takes_a_picture_for_each_numbered_meaning(client, ids):
    both = f"drawing:horse;note:{ids['sudadera']}"
    (added,) = await add(client, note("x", "1. horse<br>2. hoodie", both))
    nid = added["note_id"]
    assert await icon_of(client, nid) == f"drawing:horse; {HOODIE}"
    # Each is found by its own meaning, and taken by which one it is.
    assert await call(client, "find_pictures", words=[{"meaning": "hoodie"}])
    (one,) = await add(client, note("y", "something", f"note:{nid}:2"))
    assert await icon_of(client, one["note_id"]) == HOODIE
    (error,) = await add(client, note("z", "something", f"note:{nid}"))
    assert "has 2 pictures" in error["error"]
