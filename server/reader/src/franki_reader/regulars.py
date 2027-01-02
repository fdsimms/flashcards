"""Someone at the bar the learner has met before (docs/read-and-listen/architecture.md, Situations,
"Meeting someone"): the learner says what they remember of them and finds out what has changed.

It's the same bar as with somebody new (meeting.py), with the same five facts: one or two of them are
different now, which the app settles before the first line. The learner is never told that by a line
nobody asked for. Each line also says what the learner had right from memory (`recalled`), which is what
decides when this person is there again (src/reader/picture/regulars.ts). With an app from before 2 January
2027 the friend walks in here too, and is told only what's new (`FRIEND`; meeting.py says when it can go).
"""

from dataclasses import replace
from typing import Any

from franki_reader import meeting
from franki_reader.describing import Picture
from franki_reader.meeting import FACT_SCHEMA, each, facts_said, items_of, meeting_of, told_in
from franki_reader.strangers import FACTS, Back, Fact, Meeting

AGAIN = {
    "meets": """\
You are {name},
at the bar where the two of you met not long ago. You talked then, and you're glad to see them again. They
are there to see what they remember of {name}, and to find out what's new. Each message says where things
stand.""",
    "finding": """\
It also gives five
facts about {name} as they are now, and how one or two of them were last time, which is what the learner
has to go by. Nothing you say may go against them. Anything else about {name} (a brother, a trip, where
they live now) you make up when it comes up. Keep it ordinary, and keep to what you said before.
The learner is there to remember the five, so never say one of them, the name included, until they have
guessed it or asked for it again. "It's {name}, remember?" gives away what they came to remember.
- They guess right, and it's still so: say so, glad that they remembered ("You remembered!").
- They guess right about how it was, and it's different now: say that it isn't so anymore, and what it is
now ("Not anymore. I'm a teacher now!").
- They guess wrong: put it right kindly, as it is now ("No, I'm {name}!").
- They ask for one again: tell them, as it is now, and don't mind that they forgot. Where it's different
from last time, say that it's new.
Never bring up by yourself that something is different: they find that out by asking. When the talk
stalls (a short answer, nothing asked), ask whether they remember something about you, one thing at a
time, without saying what it is ("Do you remember what I do?"). Don't say how long it has been.
Be as curious about the learner. What you understood about them last time is given: ask how one of those
things is ("And how's your dog?"), one at a time and not in every line, and ask what's new with them too.""",
    "with_friend": "",
    "telling": """\
- `recalled`: what the learner's last line says about {name} from memory, as
something they know or as a guess ("You're {name}, right?", "Are you still a nurse?"). `fact` is which of the
five, `what` is what they said it is, in English, and `right` is whether that's how it was last time, even
where it's different now. Another word for the same thing, or a less exact one, is right. Only asking for
it ("What do you do again?") recalls nothing, and neither does repeating what you've told them today.
- `told`: which of the five facts your line tells the learner as they are now, when {name} is the one
speaking: one they asked for, one they had wrong, or one that's different now. One they remembered that is
still so isn't told.""",
    "introduced": "",
}

# The same with the friend walking in, for an app from before 2 January 2027.
FRIEND = {
    **AGAIN,
    "meets": """\
First you are {name},
at the bar where the two of you met not long ago. You talked then, and you're glad to see them again. They
are there to see what they remember of {name}, and to find out what's new. Later the friend of theirs
whom {name} met that time comes over, and the learner tells that friend what's new with {name}. Then you
play both of them. Each message says who is there and where things stand.""",
    "with_friend": """

When the friend is there, they know the learner well, and they know {name} from last time: all five facts
as they were then. What's different now they haven't heard, and they want to hear it from the learner. The
friend reacts to it by what they knew ("She isn't a nurse anymore?"), and asks the learner for what is
still missing without saying that it's different, or what it is now. The bar is loud, so the friend doesn't
catch what {name} says to the learner. The friend speaks, unless the learner got something about {name}
wrong or asked {name} something: then {name} does, and puts it right kindly ("Not a doctor. A teacher!")
or says it again.""",
    "telling": AGAIN["telling"].replace("`recalled`:", "`recalled`, until the friend is there:", 1),
    "introduced": meeting.introduced(
        " now.\nOnly saying that something isn't so anymore leaves it out, until they say what it is now"
    ),
}


def back_of(m: Meeting) -> Back:
    if m.back is None:
        raise ValueError("someone who has never been met")
    return m.back


def changed(m: Meeting) -> tuple[Fact, ...]:
    return tuple(f for f in FACTS if f in back_of(m).was)


def _evening(m: Meeting) -> list[str]:
    """Who knows what of whom, and what's to come."""
    back = back_of(m)
    parts = meeting.the_facts(m)
    parts[0] = f"The five facts about {m.name}, as they are now:"
    parts.extend(
        f"Different since last time: {facts_said([f], m.name)}. It was {back.was[f]}, and now it's "
        f"{m.facts[f]}."
        for f in changed(m)
    )
    if m.heard:
        heard = "; ".join(f"`{h.about}`: {h.what}" for h in m.heard)
        parts.append(
            f"What {m.name} has understood about the learner, last time and today (before their last "
            f"line): {heard}."
        )
    else:
        parts.append(f"{m.name} knows nothing about the learner.")
    if m.here == "no":
        left = [f for f in FACTS if f not in m.known]
        if m.known:
            parts.append(
                f"The learner has remembered or been told today: {facts_said(list(m.known), m.name)}."
            )
        # Had right as it was, in a line that never said what it is now.
        if half := [f for f in left if f in back.remembered]:
            parts.append(
                f"They remembered how this was, and haven't heard that it's different now: "
                f"{facts_said(half, m.name)}."
            )
        if left:
            parts.append(f"Not remembered or asked for yet: {facts_said(left, m.name)}.")
        return [*parts, *meeting.coming_over(m, len(left))]
    friend = f"The learner's friend {m.friend}"
    if m.here == "now":
        parts.append(
            f"{friend} has just walked in and come over, and hasn't said anything yet. It's "
            f"{m.friend}'s line: glad to see them both, and asking the learner what's new with {m.name}."
        )
        return parts
    right = [t.fact for t in m.told if t.right]
    left = [f for f in changed(m) if f not in right]
    likes = "loves" if m.shared == "loves" else "can't stand"
    both = f"{m.friend} {likes} {m.facts[m.shared]}."
    parts.append(
        f"{friend} is there. True of {m.friend} too, which nobody knows yet: {both} So when the learner "
        f'says it of {m.name}, {m.friend} is delighted: "Me too!"'
        if m.shared in back.was
        else f"{friend} is there. True of {m.friend} too, as they all know from last time: {both}"
    )
    if right:
        parts.append(
            f"The learner has told {m.friend} what's new (before their last line): "
            f"{facts_said(right, m.name)}."
        )
    parts.extend(meeting.told_wrong(m))
    if left:
        parts.append(f"New, and still to tell {m.friend}: {facts_said(left, m.name)}.")
    else:
        parts.append(f"{m.friend} knows all that's new, so nothing more has to be asked.")
    return [*parts, *meeting.ending(m, len(left))]


# ==== what a line did ====


def did_schema(picture: Picture) -> dict[str, Any]:
    schema = meeting.did_schema(picture)
    if meeting_of(picture).here != "no":
        return schema
    said = {"fact": FACT_SCHEMA, "what": {"type": "string"}, "right": {"type": "boolean"}}
    return {
        **schema,
        "properties": {"recalled": each(said), **schema["properties"]},
        "required": ["recalled", *schema["required"]],
    }


def _recalled(raw: Any, m: Meeting) -> list[dict[str, Any]]:
    """What the learner had from memory, right or wrong: only before the friend is there, and each once."""
    out: dict[str, dict[str, Any]] = {}
    for item in items_of(raw, "recalled") if m.here == "no" else []:
        what = meeting.what_of(item).get("what")
        if item.get("fact") in FACTS and what:
            out[item["fact"]] = {
                "fact": item["fact"],
                "what": what,
                "right": item.get("right") is True,
            }
    return list(out.values())


def problem(raw: Any, picture: Picture) -> str:
    m = meeting_of(picture)
    if bad := meeting.problem(raw, picture):
        return bad
    told = told_in(raw)
    for r in _recalled(raw, m):
        fact: Fact = r["fact"]
        if fact in told or fact in m.known or (r["right"] and fact not in back_of(m).was):
            continue
        it = facts_said([fact], m.name)
        if r["right"]:
            return (
                f"They remembered {it} as it was, and it's different now. Say that it isn't so anymore and what "
                f"it is now, and put `{fact}` in `told`."
            )
        return (
            f"They got {it} wrong. Put it right kindly, as it is now, and put `{fact}` in `told`."
        )
    return ""


def clean(raw: Any, picture: Picture) -> dict[str, Any]:
    """What a line did. There's always a `recalled`, which tells the app that this server knows they've met."""
    return {**meeting.clean(raw, picture), "recalled": _recalled(raw, meeting_of(picture))}


def over(did: Any, picture: Picture) -> bool:
    """Once the friend has heard what's new, and what was ordered is paid for."""
    return meeting.over(did, picture, changed(meeting_of(picture)))


FEEDBACK = (
    " The learner was talking with someone they had met at a bar before, going by what they remembered of"
    " them." + meeting.JUDGE
)

RULES = replace(
    meeting.RULES,
    intro=lambda language, name: meeting.intro(language, name, AGAIN),
    turn_parts=lambda picture: meeting.turn_parts(picture, _evening),
    first=lambda picture: (
        "a glad hello to someone they know a little, asking whether they remember them, and saying "
        "neither their name nor anything else about themselves"
    ),
    problem=problem,
    clean=clean,
    over=over,
    situation="the learner was talking with someone they had met at a bar before",
    feedback=FEEDBACK,
    did_schema=did_schema,
    exact=lambda did, picture: "bill" in clean(did, picture),
)

# For an app from before 2 January 2027, whose friend walks in.
FRIEND_RULES = replace(
    RULES,
    intro=lambda language, name: meeting.intro(language, name, FRIEND),
    situation="the learner was talking with someone they had met at a bar before, then told a friend what's "
    "new with them",
    feedback=" The learner was talking with someone they had met at a bar before, going by what they "
    "remembered of them, and then told a friend who knows that person too what's new with them."
    + meeting.JUDGE,
)
