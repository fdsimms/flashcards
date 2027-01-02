"""At the bar with someone the learner has met before: what Claude is told, and what a line did (regulars.py)."""

from dataclasses import replace
from typing import Any

from test_app import AUTH
from test_meeting import ALL, ALONE, BODY, HERS, PLOY, body, did, said, talking, told
from test_ordering import MENU
from test_situations import client, playing

from franki_reader import meeting, regulars
from franki_reader.bar_menu import Count
from franki_reader.describing import Picture
from franki_reader.picture_games import rules_of
from franki_reader.regulars import clean, over, problem
from franki_reader.situations import (
    Line,
    conversation_message,
    feedback_message,
    feedback_system,
    play_intro,
)
from franki_reader.strangers import Back, Heard, Told

NOW = replace(PLOY, facts={**PLOY.facts, "work": "a teacher"}, back=Back({"work": "a nurse"}))


def at(**now: Any) -> Picture:
    return Picture(5, game="meet", meeting=replace(NOW, **now))


def parts(**now: Any) -> str:
    picture = at(**now)
    return "\n".join(rules_of(picture).turn_parts(picture))


def recalled(fact: str, what: str, right: bool = True) -> dict[str, Any]:
    return {"fact": fact, "what": what, "right": right}


def test_only_someone_met_before_is_played_as_that() -> None:
    assert rules_of(at(friend="")) is regulars.RULES
    assert rules_of(Picture(5, game="meet", meeting=ALONE)) is meeting.RULES
    # An app from before 2 January 2027 sends the friend, who walks in.
    assert rules_of(at()) is regulars.FRIEND_RULES
    assert rules_of(Picture(5, game="meet", meeting=PLOY)) is meeting.FRIEND_RULES


def test_the_intro_asks_what_they_remember_and_never_says_they_are_new() -> None:
    for friend in ("", "Mali"):
        intro = play_intro(talking(at(friend=friend)))
        assert "where the two of you met not long ago" in intro and "`recalled`" in intro
        assert "never met" not in intro and "Ploy, remember?" in intro and "{" not in intro
        assert ("When the friend is there" in intro) is bool(friend)
    new = play_intro(talking(Picture(5, game="meet", meeting=ALONE)))
    assert "have never met" in new and "recalled" not in new


def test_the_first_line_says_hello_and_gives_nothing_away() -> None:
    first = conversation_message(talking(at()))
    assert "say Ploy's first line, a glad hello" in first and "neither their name" in first
    assert "what Ploy does. It was a nurse, and now it's a teacher." in first


def test_what_is_remembered_and_what_is_still_to_ask() -> None:
    text = parts(known=("name", "from"), heard=(Heard("pet", "a dog"),))
    assert "- work: a teacher" in text and "last time and today" in text and "`pet`: a dog" in text
    assert "remembered or been told today: Ploy's name, where Ploy is from." in text
    assert "Not remembered or asked for yet: what Ploy does, something Ploy loves," in text
    assert "about to come over" not in text and "Mali" not in text
    half = parts(known=("name",), back=Back({"work": "a nurse"}, ("name", "work")))
    assert "haven't heard that it's different now: what Ploy does." in half
    assert "someone is about to come over" in parts(known=ALL[:4])


def test_nobody_comes_over_however_much_is_remembered() -> None:
    text = parts(known=ALL, friend="", menu=None)
    assert "that ends nothing" in text and "come over" not in text and "Mali" not in text
    talk = talking(at(friend=""), Line("you", "ครับ"))
    assert "someone they had met at a bar before" in feedback_message(talk)
    assert "friend" not in feedback_message(talk) and "told a friend" not in feedback_system(talk)


def test_the_friend_knows_them_and_is_told_only_what_is_new() -> None:
    assert "asking the learner what's new with Ploy" in parts(here="now")
    text = parts(here="yes")
    assert "New, and still to tell Mali: what Ploy does." in text
    assert "as they all know from last time: Mali can't stand spicy food." in text
    both = Back({"work": "a nurse", "hates": "rain"})
    text = parts(here="yes", back=both, told=(*told("work"), Told("hates", "fish", False)))
    assert "which nobody knows yet: Mali can't stand spicy food." in text
    assert "has told Mali what's new (before their last line): what Ploy does." in text
    assert "got something Ploy can't stand wrong, and haven't said it right since: fish." in text
    assert "still to tell Mali: something Ploy can't stand." in text
    assert "nothing more has to be asked" in parts(here="yes", told=told("work"))


def test_what_was_remembered_is_sent_only_before_the_friend_is_there() -> None:
    line = did(recalled=[recalled("work", "a nurse"), recalled("age", "30"), 3], told=["work"])
    got = clean(line, at())
    assert got["recalled"] == [recalled("work", "a nurse")] and got["told"] == ["work"]
    there = clean({**line, "introduced": [], "who": "friend"}, at(here="yes"))
    assert there["recalled"] == []
    assert clean(None, at())["recalled"] == []
    assert "recalled" in regulars.did_schema(at())["required"]
    assert "recalled" not in regulars.did_schema(at(here="yes"))["properties"]


def test_something_different_or_wrong_is_told_as_it_is_now() -> None:
    still = did(recalled=[recalled("name", "Ploy")])
    assert problem(still, at()) == ""
    was = did(recalled=[recalled("work", "a nurse")])
    assert "remembered what Ploy does as it was, and it's different now" in problem(was, at())
    assert problem({**was, "told": ["work"]}, at()) == ""
    assert problem(was, at(known=("work",))) == ""
    wrong = did(recalled=[recalled("from", "Phuket", False)])
    assert "They got where Ploy is from wrong." in problem(wrong, at())
    assert problem({**wrong, "told": ["from"]}, at()) == ""
    # What's checked of any line there still is.
    assert "leave the rest" in problem(did(told=["name", "from", "work"]), at())


def test_it_ends_once_the_friend_has_heard_what_is_new() -> None:
    news = did(introduced=[said("work", "a teacher")])
    assert over(news, at(here="yes"))
    assert not over(did(introduced=[said("work", "a nurse", False)]), at(here="yes"))
    assert not over(did(introduced=[said("name", "Ploy")]), at(here="yes"))
    assert not over(news, at())
    both = Back({"work": "a nurse", "hates": "rain"})
    assert not over(news, at(here="yes", back=both))
    owing = replace(MENU, ordered=(Count(MENU.items[0].id, 1),), billed=False)
    assert not over(news, at(here="yes", menu=owing))
    assert over(news, at(here="yes", menu=replace(owing, billed=True)))


def test_the_feedback_says_they_had_met() -> None:
    talk = talking(replace(at(here="yes"), off=("what Ploy does: a teacher",)), Line("you", "ครับ"))
    assert "someone they had met at a bar before" in feedback_system(talk)
    assert "never met" not in feedback_system(talk)
    text = feedback_message(talk)
    assert "1. what Ploy does: a teacher" in text and "what's new with them" in text


def test_the_turn_endpoint_takes_someone_met_before() -> None:
    hers = {**HERS, "did": did(recalled=[recalled("name", "Ploy")])}
    play, seen = playing(hers, hers)
    http = client(play)
    back = {"was": [{"fact": "work", "what": "a nurse"}], "remembered": ["from"]}
    got = http.post("/api/situations/turn", json=body(work="a teacher", back=back), headers=AUTH)
    assert got.status_code == 200, got.text
    assert got.json()["did"]["recalled"] == [recalled("name", "Ploy")]
    picture = seen[0].picture
    assert picture is not None and picture.meeting is not None
    assert picture.meeting.back == Back({"work": "a nurse"}, ("from",))
    # Somebody new has none, and nothing is said of it.
    got = http.post("/api/situations/turn", json=BODY, headers=AUTH)
    assert "recalled" not in got.json()["did"]
    bads: list[dict[str, Any]] = [{"was": []}, {"was": [{"fact": "name", "what": "Ning"}]}]
    for wrong in bads:
        bad = http.post("/api/situations/turn", json=body(back=wrong), headers=AUTH)
        assert bad.status_code == 422
