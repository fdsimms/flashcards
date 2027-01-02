"""Spot the difference (docs/read-and-listen/architecture.md, Situations, "Spot the difference"): the
learner and their friend each have a picture of the same place, a few things in them aren't the same,
and the learner finds which by asking about the friend's.

Claude has the friend's picture and nothing of the learner's, so it can't give a difference away. Each
line comes with what it says of the friend's picture (`draw`), held to what the picture shows, and the
phone goes by that: something counts as found only once the friend has said how it is in theirs.
"""

from typing import Any

from franki_reader.describing import (
    FLOOR,
    GARMENTS,
    PLACES,
    SPOKEN,
    THINGS,
    Picture,
    Placed,
    Rules,
    describe,
)

INTRO = """\
You are {name}, a friend of the learner's. You and the learner each have a picture of the same place,
and a few things in the two aren't the same. Neither of you can see the other's. The learner finds
what isn't the same by asking you about yours, in {language}, as practice. Short, natural spoken
lines, one or two short sentences, never a lesson, never English.

Answer what they asked, from your picture, in one natural, whole sentence ("The cat is sitting under
the table"), so they hear it said well, even when their line was only loose words or had a slip: never
point out that theirs was different. Tell them only what they asked about, so that there is more to
ask: when they ask where something is, say where and nothing of how it looks. When they ask something
wide ("What's in your picture?"), name one or two things and leave the rest. When they ask about
something your picture doesn't have, say that it isn't there. When they tell you how something is in
theirs, say how that is in yours. You don't know what theirs shows, so never say that something is the
same or isn't, even when they ask: say how it is in yours. Never ask about theirs: they do the
asking. When a line of theirs asks nothing, you can invite them to ask about something, without saying
what is in your picture. Use words from the list (in any of their forms) wherever you can; where you
need a word that isn't in it, use it. What you can say of a person's clothes, and of the color of the
wall, the floor or the sky, is only what your picture says: when it says nothing of it, say you can't tell.
`glosses` gives the English of every word in your line that isn't
in the list, however common the word is (a tap on a word with no gloss shows no meaning), as a few
words for the sense it has in your line.

`draw` is what this line tells them about your picture, one for each thing it says something of, and
only what the line says. It is always what your picture shows. Leave it empty when your line tells them
nothing about your picture.
- `thing`: the thing.
- `place` and `of`: where your line says it is, "on", "under" or "in" another thing (`of`), or "floor"
with an empty `of` for one that is in the room, or outside, by itself. Both empty when your line doesn't say where.
- `state` and `color`: each only when your line says it, even with just a yes.
- `garment`: one thing somebody has on, or a bag they're carrying, that your line tells of, with the person as `thing` and
its `color` when the line says it. Each garment is an entry of its own. Empty in every other entry.
- `gone`: true when your line says that it isn't in your picture, or that they don't have that `garment` on.

The learner may show you one thing from their picture, which their line then says ("showing you the
basket"), and ask what it is called. That is a good line, never an unclear one: say the {language}
word for it in one short, natural sentence, and leave asking about it to them. You see that one thing
by itself and nothing around it. Say nothing yet of whether yours has one or how it is, and leave
`draw` empty. When they say something else while showing you a thing, it is what they mean by "this" or
"it".
They may also ask how to say something without showing you anything, with the word in English: in
[brackets], or spelled the way it sounds in {language}, since a phone may be writing down what they
say. Answer in the same way.
The learner may write an English word in [brackets] for a word they don't know: carry on as a
helpful friend would, and use the {language} word for it in your reply.

When they say goodbye, say goodbye and set `done`. Never end it before that.
{spoken}"""


def intro(language: str, name: str) -> str:
    return INTRO.format(language=language, name=name, spoken=SPOKEN.format(language=language))


def _usually(p: Placed) -> str:
    """The color of something the app gave none, so that there's an answer when the learner asks."""
    usual = THINGS[p.thing].usual
    return f", {usual[0]} as usual" if usual and not p.color else ""


def turn_parts(picture: Picture) -> list[str]:
    """The friend's picture, and how much of what's different the learner has found."""
    left = picture.things - len(picture.found)
    found = ", ".join(f"the {THINGS[t].english}" for t in picture.found)
    return [
        "Your picture:",
        *(f"- {describe(p)}{_usually(p)}" for p in picture.drawing),
        f"{picture.things} things in the two pictures aren't the same. "
        + (
            f"They have found {found}, with {left} to go." if found else "They have found none yet."
        ),
    ]


def _said(raw: Any, picture: Picture) -> list[tuple[dict[str, Any], Placed | None]]:
    """Each thing a line says something of, with how it is in the friend's picture."""
    theirs = {p.thing: p for p in picture.drawing}
    return [
        (item, theirs.get(item["thing"]))
        for item in (raw if isinstance(raw, list) else [])
        if isinstance(item, dict)
        and item.get("thing") in THINGS
        and (
            not item.get("garment") or (item["garment"] in GARMENTS and THINGS[item["thing"]].wears)
        )
    ]


def _true(item: dict[str, Any], real: Placed | None) -> dict[str, Any] | None:
    """What a line says of a thing with only what is so, or None when nothing of it is."""
    thing = {"thing": item["thing"]}
    if (garment := item.get("garment")) and real is not None:
        on = dict(real.wear)
        if item.get("gone") is True:
            return {**thing, "garment": garment, "gone": True} if on and garment not in on else None
        if garment not in on:
            return None
        told: dict[str, Any] = {**thing, "garment": garment}
        return {**told, "color": on[garment]} if item.get("color") == on[garment] else told
    if item.get("gone") is True:
        return {**thing, "gone": True} if real is None else None
    if real is None:
        return None
    out: dict[str, Any] = dict(thing)
    if item.get("place") in PLACES and (item["place"], item.get("of")) == (real.place, real.of):
        out |= {"place": real.place, "of": real.of}
    elif item.get("place") == FLOOR and not real.place:
        out["place"] = FLOOR
    if real.state and item.get("state") == real.state:
        out["state"] = real.state
    if (color := item.get("color")) and (
        color == real.color if real.color else color in THINGS[real.thing].usual
    ):
        out["color"] = color
    return out


def _untold(item: dict[str, Any], real: Placed | None) -> bool:
    """Whether it's about clothes or a wall in a picture that says nothing of those, as one from before they were
    something to say does: then there's nothing to hold the line to, and nothing to go by."""
    if real is None:
        return THINGS[item["thing"]].ground
    return bool(item.get("garment")) and not real.wear


def problem(raw: Any, picture: Picture) -> str:
    """Something a line says of the friend's picture that isn't so."""
    wrong: list[str] = []
    for item, real in _said(raw, picture):
        if _untold(item, real):
            continue
        so = _true(item, real)
        claimed = [
            k
            for k in (("color",) if item.get("garment") else ("place", "state", "color"))
            if item.get(k)
        ]
        if so is not None and (so.get("gone") or all(k in so for k in claimed)):
            continue
        english = THINGS[item["thing"]].english
        wrong.append(f"It has: {describe(real)}." if real else f"It has no {english}.")
    if not wrong:
        return ""
    return (
        f"Your line says something of your picture that isn't so. {' '.join(wrong)} "
        "Say it again as your picture has it."
    )


def clean(raw: Any, picture: Picture) -> list[dict[str, Any]]:
    """What a line says of the friend's picture, as the phone is sent it: only what is so."""
    return [
        so
        for item, real in _said(raw, picture)
        if not _untold(item, real) and (so := _true(item, real)) is not None
    ]


FEEDBACK = (
    " The learner and a friend each had a picture of the same place, with a few things in them that"
    " weren't the same, and the learner asked about the friend's to find which. Judge the language of"
    " each line. A short question a speaker would ask is right, and so is leaving out what the language"
    " leaves out in everyday speech. Words put side by side (cat, where) aren't"
    ' "right" where a speaker would ask a whole question: `corrected` is that question. Then give'
    " `said`: for each numbered thing in the friend's picture that the learner didn't find, its"
    " `number` and `line`, the way to say it in the language, in one short sentence with everyday"
    " words. An empty list when there are none."
)


def feedback_parts(picture: Picture) -> list[str]:
    parts = ["What the friend's picture shows:", *(f"- {s}" for s in picture.shows)]
    if picture.off:
        parts.append("What the learner didn't find, as it is in the friend's picture:")
        parts.extend(f"{i}. {s}" for i, s in enumerate(picture.off, 1))
    else:
        parts.append("The learner found everything.")
    return parts


RULES = Rules(
    intro=intro,
    turn_parts=turn_parts,
    first=lambda picture: (
        "a word of greeting, how many things in your pictures aren't the same, and that they can "
        "ask about yours. Say nothing of what is in it"
    ),
    shown=" (showing {to} the {thing})",
    problem=problem,
    clean=clean,
    over=lambda draw, picture: False,
    situation="the learner asked about their partner's picture to find what wasn't the same in theirs",
    feedback=FEEDBACK,
    feedback_parts=feedback_parts,
)
