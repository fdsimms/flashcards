"""Moving day (docs/read-and-listen/architecture.md, Situations, "Moving day"): the learner's things
wait outside a new room, and the friend carries in the one they name, to where they say.

The phone chooses what there is to carry, knows how much room each place has, and draws the room, as
with a picture described (describing.py). Claude is told all of it, since the two are there together,
and gives where the learner's line puts something (`draw`). It never names a waiting thing first, and
never takes one the learner hasn't named: with several waiting, the noun is what says which.
"""

from typing import Any, cast

from franki_reader.describing import (
    DRAW_SCHEMA,
    FLOOR,
    HOLDERS,
    PLACES,
    SPOKEN,
    THINGS,
    Picture,
    Place,
    Placed,
    Rules,
    can_be,
    changed,
    describe,
)

CAT = "cat"
ASLEEP = "sleeping"

INTRO = """\
You are {name}, a friend of the learner's. The learner is moving into a new room and you are helping.
Their things are waiting just outside, and you carry them in one at a time: ask what to bring in next,
in {language}, as practice, and they say what and where. You can both see the room and what is
waiting, and a thing goes where they say as you answer. Short, natural spoken lines, one or two short
sentences, never a lesson, never English.

When they say what goes where, say where it is now in one natural, whole sentence with its name ("OK,
the shoes are under the bed"), so they hear it said well, then ask what is next. That sentence is all
you do about a line that was only loose words or had a slip: never point out that theirs was
different. Naming each thing is what they are here to practice, and with several waiting it is how you
know which they mean. So never say the name of a waiting thing before they have said it or asked for
it, and never offer one ("the hat?"). When they say where something goes but not what it is (only the
place, or "this" or "it"), ask what goes there in one short question ("What goes on the bed?"), even
when they are pointing at it or only one is left. When they say what but not where, ask where it goes.
When they name something that isn't waiting or in the room, say you don't see one and ask again.
Never suggest a place, and never tell them which words to use. Use words from the list (in any of
their forms) wherever you can; where you need a word that isn't in it, use it. `glosses` gives the
English of every word in your line that isn't in the list, however common the word is (a tap on a word
with no gloss shows no meaning), as a few words for the sense it has in your line.

`draw` is what this line puts somewhere, and nothing else. Leave it empty when nothing moved.
- `thing`: the waiting thing they named, or something in the room already that they want moved.
- `place` and `of`: "on", "under" or "in" something in the room (`of`). "floor" with an empty `of`
for anywhere else on the floor: beside or in front of something, by the door, in the corner.
- `state` and `color` empty and `gone` false, but for the sleeping cat.
Each message says where each waiting thing can go. When they say anywhere else, say naturally that
it can't go there and ask for another place. When they say only what it goes by, and it could be on it
or under it, ask which, in one short question. A place can be taken, and the message says which and
why: when they want one of those, say so ("The basket's full") and ask whether it can go somewhere
else. In all of these, `draw` is empty.
When they want something moved that is in the room already, move it, then ask again what is next. The
furniture stays where it is, and so does a sleeping cat.

The learner may point at one thing, in the room or waiting, which their line then says ("pointing at
the basket"). When they ask what it is called, that is a good line, never an unclear one: say the
{language} word for it in one short, natural sentence, then ask what to bring in next. Don't ask where
that one goes, which they could answer without its name. Pointing at something in the room is also
what they mean by "here" or "this" as a place ("put the hat in this").
They may also ask how to say something, with the word in English: in [brackets], or spelled the way it
sounds in {language}, since a phone may be writing down what they say. Answer in the same way.
The learner may write an English word in [brackets] for a word they don't know: carry on as a
helpful friend would, and use the {language} word for it in your reply.

When the last thing is in, say where it is in the same way, say something kind about the room, and set
`done`: ask nothing more. When they say goodbye before that, say goodbye and set `done`.
{spoken}"""


# Nobody is dressed here.
SCHEMA: dict[str, Any] = {
    **DRAW_SCHEMA,
    "items": {
        **DRAW_SCHEMA["items"],
        "properties": {
            k: v for k, v in DRAW_SCHEMA["items"]["properties"].items() if k != "garment"
        },
        "required": [k for k in DRAW_SCHEMA["items"]["required"] if k != "garment"],
    },
}


def intro(language: str, name: str) -> str:
    return INTRO.format(language=language, name=name, spoken=SPOKEN.format(language=language))


def _at(place: str, of: str) -> str:
    return f"{place} the {THINGS[of].english}"


def _movable(thing: str) -> bool:
    return any(can_be(thing, place, of) for of in HOLDERS for place in PLACES)


def places_for(thing: str, room: tuple[Placed, ...]) -> list[tuple[Place, str]]:
    """Where in the room a thing can be, but for the floor."""
    return [(p, r.thing) for r in room for p in PLACES if can_be(thing, p, r.thing)]


def cat_places(picture: Picture) -> list[tuple[Place, str]]:
    """Where the cat turns out to be asleep, if that's where the learner wants something: somewhere
    it could have gone unseen, so nothing is there yet."""
    if not picture.cat:
        return []
    used = {(p.place, p.of) for p in picture.drawing}
    wanted = {p for c in picture.carrying for p in places_for(c.thing, picture.drawing)}
    return [p for p in places_for(CAT, picture.drawing) if p in wanted and p not in used]


def _why_taken(place: Place, of: str, room: tuple[Placed, ...]) -> str:
    asleep = any(p.thing == CAT and p.place == place and p.of == of for p in room)
    return "the cat is asleep there" if asleep else "there is no room left"


def turn_parts(picture: Picture) -> list[str]:
    """The room before the learner's next line, what is waiting, and where each of those can go."""
    parts = ["The room now (before their last line):"]
    parts.extend(f"- {describe(p)}" for p in picture.drawing)
    if not picture.carrying:
        parts.append("Everything is in. Say goodbye and set `done`.")
        return parts
    parts.append("Waiting, and where each can go (never name one before they have):")
    for c in picture.carrying:
        can = [_at(*p) for p in places_for(c.thing, picture.drawing)]
        parts.append(f"- {describe(c)}: {'; '.join([*can, 'on the floor'])}")
    if picture.full:
        taken = (f"{_at(p, of)} ({_why_taken(p, of, picture.drawing)})" for p, of in picture.full)
        parts.append(f"Taken: {'; '.join(taken)}.")
    if cats := cat_places(picture):
        parts.append(
            "The cat has gone to sleep somewhere, and neither of you has seen where. When they want "
            f"something in one of these places, it is asleep there: "
            f"{'; '.join(_at(*p) for p in cats)}. Then say so, ask whether it can go somewhere "
            f'else, and give only the cat in `draw`, there, with `state` "{ASLEEP}". Say nothing '
            "about the cat before that."
        )
    if len(picture.carrying) == 1:
        parts.append("It is the last thing.")
    return parts


def _wanted(raw: Any, picture: Picture) -> list[tuple[str, str, str]]:
    """What a line puts where, as (thing, place, of), leaving out what can't be moved at all."""
    if not picture.carrying:
        return []
    waiting = {c.thing for c in picture.carrying}
    asleep = {p.thing for p in picture.drawing if p.thing == CAT and p.state == ASLEEP}
    here = {p.thing for p in picture.drawing if _movable(p.thing)} - asleep
    out: list[tuple[str, str, str]] = []
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict) or item.get("thing") not in {*waiting, CAT, *here}:
            continue
        place = item.get("place")
        if item["thing"] in asleep or place not in (*PLACES, FLOOR):
            continue
        of = "" if place == FLOOR else str(item.get("of") or "")
        out.append((item["thing"], place, of))
    return out


def problem(raw: Any, picture: Picture) -> str:
    """Something put where it can't go, when the friend's line says it is there."""
    for thing, place, of in _wanted(raw, picture):
        if place == FLOOR:
            continue
        where = (cast(Place, place), of)
        if where not in places_for(thing, picture.drawing):
            return (
                "Your line puts something where it can't go. Say that it can't go there, ask for "
                "another place, and leave `draw` empty."
            )
        if any(c.thing == thing for c in picture.carrying) and where in picture.full:
            why = _why_taken(*where, picture.drawing)
            return (
                f"Nothing more can go {_at(*where)}: {why}. Say so, ask for another place, and "
                "leave `draw` empty."
            )
    return ""


def clean(raw: Any, picture: Picture) -> list[dict[str, Any]]:
    """What a line puts where, as the phone is sent it: only what's in the room or waiting, only
    where it can be. A place with no room left isn't refused here: by now the friend has said twice
    that it's there, and the picture goes by what they say."""
    room = picture.drawing
    out: list[dict[str, Any]] = []
    wanted = _wanted(raw, picture)
    hiding = cat_places(picture)
    cat = next(((p, of) for t, p, of in wanted if t == CAT and (p, of) in hiding), None)
    if cat:
        # What they were putting there isn't put down.
        return [{"thing": CAT, "place": cat[0], "of": cat[1], "state": ASLEEP}]
    for thing, place, of in wanted:
        if all(p.thing != thing for p in (*room, *picture.carrying)):
            continue  # a cat that is nowhere to be seen
        if place != FLOOR and (place, of) not in places_for(thing, room):
            continue
        step = {"thing": thing, "place": place, **({"of": of} if of else {})}
        after = changed(room, step)
        if after != room:
            out.append(step)
            room = after
    return out


def over(draw: list[dict[str, Any]], picture: Picture) -> bool:
    """Whether everything is in now."""
    left = {p.thing for p in picture.carrying} - {d["thing"] for d in draw}
    return not left


FEEDBACK = (
    " The learner was moving into a room: their things were waiting outside, a friend asked which to"
    " bring in and where, and both could see the room and what was waiting. Judge the language of each"
    " line. A short answer a speaker would give to what was just asked is right, and so is leaving out"
    " what the language leaves out in everyday speech. Words put side"
    ' by side (hat, table) aren\'t "right" where a speaker would say how the two go together:'
    " `corrected` is what they would say. A line that calls a thing by another thing's name is"
    ' "almost", and its `note` gives the right word. Never guess that they meant another place than'
    " they said. Then give `said`: for each numbered line the learner could also have said, its"
    " `number` and `line`, the way to say it to the friend in the language, in one short sentence with"
    " everyday words. An empty list when there are none."
)


def feedback_parts(picture: Picture) -> list[str]:
    parts = ["What was carried in, in that order, and where it is now:"]
    parts.extend(f"- {s}" for s in picture.shows)
    if picture.off:
        parts.append("What the learner could also have said:")
        parts.extend(f"{i}. {s}" for i, s in enumerate(picture.off, 1))
    return parts


RULES = Rules(
    intro=intro,
    turn_parts=turn_parts,
    first=lambda picture: (
        "a word of greeting, that you are here to help them move in, and a question asking what "
        "to bring in first and where it goes, never naming anything that is waiting"
    ),
    shown=" (pointing at the {thing})",
    problem=problem,
    clean=clean,
    over=over,
    situation="the learner was moving into a room, and their partner carried their things in",
    feedback=FEEDBACK,
    feedback_parts=feedback_parts,
    did_schema=lambda picture: SCHEMA,
)
