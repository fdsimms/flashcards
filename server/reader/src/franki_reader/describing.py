"""Describing a picture (docs/read-and-listen/architecture.md, Situations, "Describing a picture"):
the learner tells their friend what is in a picture only the learner can see, and the friend draws
it from what they say.

The phone makes the picture and draws both, so what is right is worked out there (src/reader/
picture/), never here and never by Claude. A turn is sent only how many things the picture has, what
the friend has drawn so far, and which of those wait for a place or have a color to tell: a friend who
knew the picture would draw it whatever was said.
Claude chooses what each line changes in the drawing (`draw`), from the things the phone has
drawings for (picture_catalog.json, written by the app: `npm run catalog:picture`), and `clean_draw`
keeps only what the phone can show.

The other games with a picture, moving.py, differing.py, selling.py, meeting.py and tutoring.py, are built from what's here,
and picture_games.py says which is which.
"""

import json
from collections.abc import Callable
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any, Literal, cast

from franki_reader.drilled import Drill
from franki_reader.languages import Code, VoiceSlot
from franki_reader.played import Play
from franki_reader.stall import Stall
from franki_reader.strangers import Meeting
from franki_reader.tutor_lesson import Lesson

Place = Literal["", "on", "under", "in"]
PLACES: tuple[Place, ...] = ("on", "under", "in")
DRESSED = 2  # the first of the app's sets of drawings (`Picture.draws`) where somebody's clothes can be said
FLOOR = "floor"  # in the room by itself: how a line takes something off what it was on

MAX_DRAWN = 40  # things in a drawing
MAX_FACTS = 40  # sentences about the picture, sent with the feedback
MAX_FACT = 160  # characters in one of them
MAX_CALLED = 80  # characters in what a thing the learner asked about is called


@dataclass(frozen=True)
class Thing:
    english: str
    states: tuple[str, ...]
    # What its color can be called when nobody has said one; empty for what no color can be said of.
    usual: tuple[str, ...]
    waits: bool  # stays out of a drawing until somebody says where it goes
    holds: dict[str, frozenset[str]]  # "on", "under" or "in" to what can be there
    since: int  # the first of the app's sets of drawings (`Picture.draws`) that has it
    wears: bool  # has clothes on, which are in `GARMENTS`
    ground: bool  # the wall, the floor or the sky: only their color is drawn; or a place outside
    scene: bool  # a place outside that the picture can be of
    # What the picture has no more once it has this: it's in one place.
    instead: frozenset[str]


@dataclass(frozen=True)
class Garment:
    english: str
    many: bool
    instead: frozenset[str]  # what it takes the place of when it's put on
    since: int  # as a thing's


def load_catalog(path: Path) -> tuple[tuple[str, ...], dict[str, Thing], dict[str, Garment]]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    things = {
        name: Thing(
            t["english"],
            tuple(t["states"]),
            tuple(t["usual"]),
            t["waits"],
            {place: frozenset(held) for place, held in t["holds"].items()},
            t["since"],
            t["wears"],
            t["ground"],
            t["scene"],
            frozenset(t["instead"]),
        )
        for name, t in raw["things"].items()
    }
    garments = {
        name: Garment(g["english"], g["many"], frozenset(g["instead"]), g["since"])
        for name, g in raw["garments"].items()
    }
    return tuple(raw["colors"]), things, garments


COLORS, THINGS, GARMENTS = load_catalog(Path(__file__).with_name("picture_catalog.json"))
STATES = tuple(dict.fromkeys(s for t in THINGS.values() for s in t.states))
HOLDERS = tuple(name for name, t in THINGS.items() if t.holds)
SCENES = tuple(name for name, t in THINGS.items() if t.scene)
BAG = "bag"  # the one garment that is carried


@dataclass(frozen=True)
class Placed:
    """A thing in the friend's drawing. An empty `state` or `color` is one nobody has said."""

    thing: str
    place: Place = ""
    of: str = ""
    state: str = ""
    color: str = ""
    waiting: bool = False  # beside the friend's drawing until they're told where it goes
    # What somebody has on, each with its color, or "" for one nobody has said.
    wear: tuple[tuple[str, str], ...] = ()


Game = Literal["tell", "move", "differ", "shop", "meet", "lesson", "play", "drill"]


@dataclass(frozen=True)
class Picture:
    # How many things the learner has to tell the friend about, to say the place of, or to find.
    things: int
    # What the friend has drawn; the room the two are in (moving.py); the friend's own picture
    # (differing.py).
    drawing: tuple[Placed, ...] = ()
    # With the feedback only: what the picture shows, and what the drawing has wrong, in English.
    shows: tuple[str, ...] = ()
    off: tuple[str, ...] = ()
    again: bool = False  # the same picture a second time, after hearing how the first went
    game: Game = "tell"
    # Moving day: what isn't in the room yet; the places with no room for some of that; and whether
    # the cat is asleep somewhere nobody has seen yet.
    carrying: tuple[Placed, ...] = ()
    full: tuple[tuple[Place, str], ...] = ()
    cat: bool = False
    # Spot the difference: what the learner has found.
    found: tuple[str, ...] = ()
    # At a stall: what is on it, what the learner is buying and what is on the counter (selling.py).
    stall: Stall | None = None
    # At the bar: who the learner is getting to know there, and how far that is (meeting.py).
    meeting: Meeting | None = None
    # Describing one: how many of `things` have been told, and what is drawn that has a color still to
    # tell. None from an app that doesn't say, whose pictures have a color on shoes and shirts alone.
    told: int | None = None
    uncolored: tuple[str, ...] | None = None
    # In a lesson: what the tutor has just asked, and what comes next (tutoring.py).
    lesson: Lesson | None = None
    # In a role-play with the tutor: the place, what there is to get done, and where it has got to (acting.py).
    play: Play | None = None
    # Which drawings the app has: 1 is one from before clothes, painted walls and the newer things. And who in
    # the drawing has something on that hasn't been told.
    draws: int = 1
    undressed: tuple[str, ...] = ()
    # In a drill with the tutor: the round being answered and the one after it (drilling.py).
    drill: Drill | None = None
    # It is somewhere outside and the friend hasn't been told where, or what the weather is like.
    unplaced: bool = False
    weather: bool = False


@dataclass(frozen=True)
class Rules:
    """What a game with a picture tells Claude and takes from it."""

    intro: Callable[[str, str], str]  # the cached start of a turn's prompt: language, friend's name
    turn_parts: Callable[[Picture], list[str]]
    first: Callable[[Picture], str]  # what the friend's first line does
    shown: str  # after the learner's name, on a line said with one thing picked in the picture
    # What is wrong with what a line did, for the friend to say the line again; "" when nothing is.
    problem: Callable[[Any, Picture], str]
    clean: Callable[[Any, Picture], Any]
    over: Callable[[Any, Picture], bool]  # whether what a line did ends it
    situation: str
    feedback: str
    feedback_parts: Callable[[Picture], list[str]]
    # What a line did in the picture: the key it's given and sent under, and its shape.
    did: Literal["draw", "did"] = "draw"
    did_schema: Callable[[Picture], dict[str, Any]] = lambda picture: DRAW_SCHEMA
    # What something the learner picked is, and the word that asks for.
    name_of: Callable[[str, Picture], str] = lambda about, picture: name_of(about)
    word_of: Callable[[str, Picture], str] = lambda about, picture: word_of(about)
    # Who the learner is talking with, when it's someone whose name they don't know.
    partner: str = ""
    # Where Claude plays more than one person: who they are, whose voice a line is in, and whose the
    # next one is. Everywhere else it's the one in the conversation's `roles`.
    people: Callable[[Picture, Code], str] | None = None
    voice: Callable[[Any, Picture, Code], VoiceSlot] | None = None
    next_line: Callable[[Picture], str] | None = None
    # Whether a line says something there are no other words for, such as what the check comes to, so
    # words outside the learner's list don't send it back.
    exact: Callable[[Any, Picture], bool] = lambda did, picture: False
    # The same as `problem`, for the line itself.
    said_wrong: Callable[[str, Picture], str] = lambda line, picture: ""


def worn_by(about: str) -> tuple[str, str] | None:
    """Who has it on and what, for one thing of somebody's picked by itself ("woman.shirt")."""
    who, _, garment = about.partition(".")
    return (who, garment) if who in THINGS and THINGS[who].wears and garment in GARMENTS else None


def can_pick(about: str) -> bool:
    return about in THINGS or worn_by(about) is not None


def name_of(about: str) -> str:
    worn = worn_by(about)
    return f"{THINGS[worn[0]].english}'s {word_of(about)}" if worn else THINGS[about].english


def word_of(about: str) -> str:
    worn = worn_by(about)
    return GARMENTS[worn[1]].english if worn else THINGS[about].english


def can_be(thing: str, place: str, of: str) -> bool:
    return of in THINGS and thing in THINGS[of].holds.get(place, frozenset())


def _can_say(name: str) -> str:
    thing = THINGS[name]
    if thing.scene:
        return f"{thing.english} (`{name}`): where the picture is, and nothing else of it"
    said = [", ".join(thing.states)] if thing.states else []
    if thing.ground:
        said.append("only its color")
    if not thing.usual:
        said.append("no color but what they have on" if thing.wears else "no color")
    return f"{thing.english} (`{name}`)" + (f": {'; '.join(said)}" if said else "")


# For somebody who asks about the learner: asked how their day was and told "interesting", one at the bar said
# "Interesting!" and asked their name (the owner, 2 January 2027).
FOLLOW_UP = """\
When they answer something you asked, stay with it: react to what that answer says, and where there's more
to hear, ask about that before anything new. A word like "Interesting!" and then another subject sounds like
you weren't listening. After "My day was interesting", ask what happened."""

SPOKEN = """\
The learner may be speaking, so a line can hold the sounds they made while thinking (um, อ่า, เอ่อ,
えっと), sometimes run into the word beside them, and a word they started over. Read past those to what
they mean: never answer the sound itself, and never call a line unclear because of it.
If the learner's last line is so unclear that you can't tell what they meant (garbled, unrelated to
what you asked, or not {language} at all), ask them to say it again, in one short line in
{language}, and set `repeat`. Only then. A line that is wrong or clumsy but that you understand is
answered as usual, and `repeat` stays false.
Don't correct the learner during the conversation. Plain text only: no `|`, asterisks, tildes or em
dashes.

The word list (word | meaning | M mature, Y young):
"""


INTRO = """\
You are {name}, a friend of the learner's. The learner is looking at a picture that you can't see, of
a room or of somewhere outside, and you are drawing it from what they tell you in {language}, as
practice. They see your drawing change after each of your lines. Short, natural spoken lines, one or two short sentences,
never a lesson, never English. React to what they just told you, then ask one thing about the
picture: what else is there, what an animal is doing, how a person looks, what they're wearing.
Ask at most one question in a line, never stack questions, and ask about something you don't know
yet. Something they tell you of without its place waits beside your drawing until you know where it
goes: when their line leaves that out, ask where it is, before anything else about it. Any place they
give is enough, such as on the floor or next to somebody. People, furniture, vehicles, buildings,
trees, a cow, a horse, a dolphin and whatever is on a wall or in the sky don't wait: you draw those
right away and never ask where they are. You draw
{wearers} with their clothes only penciled in, and color in each thing they have on as you hear
of it. Once something is in your
drawing, never ask where it is again. Ask what color something is only when the message says you
haven't been told its color. When their line was only
loose words, or had a slip, say back what you drew in one natural, whole sentence before you ask ("Ah,
the cat is sleeping under the table"), so they hear it said well, and never point out that theirs was
different. Never say or draw anything about the picture that they haven't told you, and never say what is
right or wrong in their picture: you don't know. Use words from the list (in any of their forms) wherever you can; where you need a word that isn't in it, use it. `glosses`
gives the English of every word in your line that isn't in the list, however common the word is (a
tap on a word with no gloss shows no meaning), as a few words for the sense it has in your line.

`draw` is what this line changes in your drawing: each thing they have just told you about, and
nothing else. Draw exactly what their words mean, even if you suspect they picked the wrong word: when
they say dog, it is a dog. Leave `draw` empty when their line changed nothing. Never say you
have added, moved or rubbed out something unless `draw` does it. Noodles are drawn in a bowl of
their own, so draw no bowl or plate for them. For each change:
- `thing`: what it is, from the list below. When they name something that isn't there, use the one
that means the same if there is one. Otherwise say naturally that you can't draw that, and ask about
something else.
- `place` and `of`: "on", "under" or "in" another thing (`of`). "floor" with an empty `of` for one
they say is in the room by itself, on the floor, or beside, near or in front of something, and to move
one off what it was on. Both empty when they haven't said where it is, or it stays where it is.
- `state`: what it is doing or how it looks, and `color`. Each empty when they haven't said it, or it
stays as it is. Anything can be any color, however odd (a green dog, a blue mango): {colors}. Use the
nearest of these for another.
- `garment`: for {wearers}, one thing they have on, with its `color`: {garments}. Each is a
change of its own, with the person as `thing` ("She's wearing a red shirt and black shoes" is two), and
`gone` takes it off. Use the nearest of these for another, such as a shirt for a sweater.
`bag` is one they're carrying. Empty in every other change. A shirt, a hat, shoes or a bag that nobody has are a `thing` by
themselves.
The wall, the floor and the sky are always there, and a change to one is only its `color` ("The wall is
pink"). A picture is of a room unless the message says it's outside. Then it is of {scenes}, and the
one they say is a `thing` with nothing else. The weather is a `thing` too: `sun` when they say it's
sunny, `cloud` when it's cloudy, `rain` when it's raining, and for night a black `sky`, with the `moon`
only when they say there is one. Outside, call what "floor" is the ground.
When they say something of it that you can't draw (a dog that is eating, a cat on the man's head), draw
it without that, and say naturally which part you can't draw. Never let them think it's in the drawing.
- `gone`: true to rub it out, when they say it isn't there.
What you can draw, with what can be said of it:
{things}
What can hold other things: {holders}.

When your drawing has as many things as the picture, or they say that is all, say you are done and
ask whether it looks the same as theirs. When they say something is different, change it and ask
again. When they say it is the same, or say goodbye, thank them and set `done`.

The learner may show you one thing from their picture, which their line then says ("showing you the
basket"), and ask what it is called. That is a good line, never an unclear one: say the {language}
word for it in one short, natural sentence, then ask one thing about it whose answer uses that word,
such as where it is, which is fine to ask of a thing they show you that you haven't drawn, or what color
it is for the wall, the floor, the sky or something somebody has on. You see
that one thing by itself and nothing around it. Being shown a thing
isn't being told about it: draw nothing for it until they say something of it, and never say where it
is. When you have drawn it already, say the word and go on with what you were asking. When they say
something else while showing you a thing, it is what they mean by "this" or "it".
They may also ask how to say something without showing you anything, with the word in English: in
[brackets], or spelled the way it sounds in {language}, since a phone may be writing down what they
say. Answer in the same way.
The learner may write an English word in [brackets] for a word they don't know: carry on as a
helpful friend would, draw it, and use the {language} word for it in your reply.
{spoken}"""


def intro(language: str, name: str) -> str:
    """The cached start of a turn's prompt: the same on every turn, so the drawing and how many
    things there are go in the message (`turn_parts`)."""
    holders = "; ".join(
        f"{THINGS[h].english} ({', '.join(p for p in PLACES if p in THINGS[h].holds)})"
        for h in HOLDERS
    )
    things = "\n".join(f"- {_can_say(t)}" for t in THINGS)
    return INTRO.format(
        language=language,
        name=name,
        colors=", ".join(COLORS),
        garments=", ".join(GARMENTS),
        wearers=one_of([t.english for t in THINGS.values() if t.wears]),
        scenes=one_of([THINGS[s].english for s in SCENES]),
        things=things,
        holders=holders,
        spoken=SPOKEN.format(language=language),
    )


# What a line changes in the drawing.
DRAW_SCHEMA: dict[str, Any] = {
    "type": "array",
    "items": {
        "type": "object",
        "properties": {
            "thing": {"type": "string", "enum": list(THINGS)},
            "place": {"type": "string", "enum": ["", *PLACES, FLOOR]},
            "of": {"type": "string", "enum": ["", *HOLDERS]},
            "state": {"type": "string", "enum": ["", *STATES]},
            "color": {"type": "string", "enum": ["", *COLORS]},
            "garment": {"type": "string", "enum": ["", *GARMENTS]},
            "gone": {"type": "boolean"},
        },
        "required": ["thing", "place", "of", "state", "color", "garment", "gone"],
        "additionalProperties": False,
    },
}


def one_of(names: list[str]) -> str:
    """ "a street, a park or a beach" """
    each = [f"a {n}" for n in names]
    return f"{', '.join(each[:-1])} or {each[-1]}"


def listed(names: list[str]) -> str:
    return f"{', '.join(names[:-1])} and {names[-1]}" if len(names) > 1 else "".join(names)


def worn(wear: tuple[tuple[str, str], ...]) -> str:
    """ "a red shirt and black shoes" """
    names = []
    for garment, color in wear:
        name = f"{color} {GARMENTS[garment].english}".strip()
        names.append(
            name if GARMENTS[garment].many else f"{'an' if name[0] in 'aeiou' else 'a'} {name}"
        )
    return listed(names)


def has_on(wear: tuple[tuple[str, str], ...]) -> str:
    """ "wearing a red shirt and carrying a blue bag" """
    on = tuple(w for w in wear if w[0] != BAG)
    bag = tuple(w for w in wear if w[0] == BAG)
    return " and ".join(
        [*([f"wearing {worn(on)}"] if on else []), *([f"carrying {worn(bag)}"] if bag else [])]
    )


def told(drawing: tuple[Placed, ...]) -> int:
    """How many things in the drawing were something to tell: a table that is only there because the
    cat is on it isn't one more. An app that knows the picture counts them itself (`Picture.told`)."""
    holding = {p.of for p in drawing if p.of}
    return sum(1 for p in drawing if p.place or p.thing not in holding)


def _drawn(thing: str, drawing: tuple[Placed, ...]) -> Placed | None:
    return next((p for p in drawing if p.thing == thing), None)


def _unsaid(p: Placed, picture: Picture) -> str:
    thing = THINGS[p.thing]
    uncolored = ("shoes", "shirt") if picture.uncolored is None else picture.uncolored
    missing = [
        *(["where it goes"] if p.waiting else []),
        *([f"which it is of {', '.join(thing.states)}"] if thing.states and not p.state else []),
        *(["its color"] if p.thing in uncolored and not p.color else []),
        *(
            [f"what {'else ' if p.wear else ''}they're wearing, and its color"]
            if p.thing in picture.undressed
            else []
        ),
        *(f"the color of the {GARMENTS[g].english}" for g, color in p.wear if not color),
    ]
    return f"the {thing.english}: {' and '.join(missing)}" if missing else ""


def describe(p: Placed) -> str:
    where = f" {p.place} the {THINGS[p.of].english}" if p.place and p.of else ""
    look = "".join(
        f", {x}"
        for x in (
            p.state,
            p.color,
            has_on(p.wear),
            "waiting beside it" if p.waiting else "",
        )
        if x
    )
    return f"{THINGS[p.thing].english}{where}{look}"


def _older_app(picture: Picture) -> list[str]:
    """What the list has that the learner's app can't show, when it's from before those."""
    newer = [t.english for t in THINGS.values() if t.since > picture.draws]
    if picture.draws < DRESSED:
        newer.append("what anyone is wearing")
    else:
        newer.extend(f"{g.english} on anyone" for g in GARMENTS.values() if g.since > picture.draws)
    if not newer:
        return []
    return [f"This time you can't draw any of these: {', '.join(newer)}. Never ask about them."]


def _outside(picture: Picture) -> list[str]:
    """What's to be asked of a picture that isn't of a room."""
    weather = "what the weather is like (sunny, cloudy, raining or night)"
    if picture.unplaced:
        places = one_of([THINGS[s].english for s in SCENES])
        return [
            f"The picture is of somewhere outside, and you haven't been told where: {places}. Ask "
            "where it is before anything else."
            + (
                f" You haven't been told {weather} either: ask that next."
                if picture.weather
                else ""
            )
        ]
    return [f"You haven't been told {weather}. Ask about it soon."] if picture.weather else []


def turn_parts(picture: Picture) -> list[str]:
    """Where the drawing is before the friend's next line, and what is still to be asked."""
    if not picture.drawing:
        return [
            *_older_app(picture),
            *_outside(picture),
            f"Your drawing is empty. The picture has {picture.things} things to tell you about.",
            *(
                [
                    (
                        "The learner has told you about this picture once and wants to tell it "
                        "again, better. You don't remember what was in it. In your first line, say "
                        "you have a new sheet of paper and will draw it again from the start."
                    )
                ]
                if picture.again
                else []
            ),
        ]
    parts = [*_older_app(picture), "Your drawing so far (before their last line):"]
    parts.extend(f"- {describe(p)}" for p in picture.drawing)
    if unsaid := [u for p in picture.drawing if (u := _unsaid(p, picture))]:
        parts.append(f"You haven't been told: {'; '.join(unsaid)}. Ask about these first.")
    bare = [
        t
        for t in picture.uncolored or ()
        if THINGS[t].ground and _drawn(t, picture.drawing) is None
    ]
    if bare:
        each = listed([f"the {THINGS[t].english}" for t in bare])
        parts.append(
            f"You haven't been told the color of {each} either. Ask about one of them some time, when "
            "there is nothing of the above to ask."
        )
    parts.extend(_outside(picture))
    left = picture.things - (told(picture.drawing) if picture.told is None else picture.told)
    if left > 0:
        parts.append(
            f"The picture had {left} more {'thing' if left == 1 else 'things'} to tell you about, "
            "counting any in their last line."
        )
    else:
        parts.append(
            "Your drawing has as many things as the picture. If you haven't asked yet, say you are "
            "done and ask whether it looks the same."
        )
    return parts


def _change(raw: Any, draws: int) -> dict[str, Any] | None:
    """One change with only what its thing can have, or None for what the phone can't draw."""
    if not isinstance(raw, dict) or raw.get("thing") not in THINGS:
        return None
    name = cast(str, raw["thing"])
    thing = THINGS[name]
    if thing.since > draws:
        return None
    out: dict[str, Any] = {"thing": name}
    if garment := raw.get("garment"):
        if not thing.wears or garment not in GARMENTS or GARMENTS[garment].since > draws:
            return None
        out["garment"] = garment
        if raw.get("gone") is True:
            return {**out, "gone": True}
        if raw.get("color") in COLORS:
            out["color"] = raw["color"]
        if raw.get("state") in thing.states:
            out["state"] = raw["state"]
        return out
    if thing.scene:
        return {**out, "gone": True} if raw.get("gone") is True else out
    if thing.ground:
        # Always there: a color is all there is to draw, or to rub out.
        if raw.get("gone") is True:
            return {**out, "gone": True}
        return {**out, "color": raw["color"]} if raw.get("color") in COLORS else None
    if raw.get("gone") is True:
        return {**out, "gone": True}
    if raw.get("state") in thing.states:
        out["state"] = raw["state"]
    if thing.usual and raw.get("color") in COLORS:
        out["color"] = raw["color"]
    place, of = raw.get("place"), raw.get("of")
    if (
        place in PLACES
        and isinstance(of, str)
        and can_be(name, cast(str, place), of)
        and THINGS[of].since <= draws
    ):
        out |= {"place": place, "of": of}
    elif place == FLOOR or place in PLACES:
        # Somewhere it can't be drawn, like a man on a table, is in the room by itself.
        out["place"] = FLOOR
    return out


def changed(drawing: tuple[Placed, ...], change: dict[str, Any]) -> tuple[Placed, ...]:
    """The drawing with one change made, as the phone makes it (picture.ts, `withChanges`)."""
    name = change["thing"]
    if garment := change.get("garment"):
        who = _drawn(name, drawing) or Placed(name)
        on = dict(who.wear)
        if change.get("gone"):
            on.pop(garment, None)
        else:
            on = {g: c for g, c in on.items() if g not in GARMENTS[garment].instead}
            on[garment] = change.get("color", on.get(garment, ""))
        # Always in the same order, so one said twice is no change.
        wear = tuple((g, on[g]) for g in GARMENTS if g in on)
        dressed = replace(who, wear=wear, state=change.get("state", who.state))
        if all(p.thing != name for p in drawing):
            return (*drawing, dressed)
        return tuple(dressed if p.thing == name else p for p in drawing)
    if change.get("gone"):
        left = (p for p in drawing if p.thing != name)
        return tuple(replace(p, place="", of="") if p.of == name else p for p in left)
    drawing = tuple(p for p in drawing if p.thing not in THINGS[name].instead)
    was = next((p for p in drawing if p.thing == name), None)
    now = was or Placed(name, waiting=THINGS[name].waits)
    if place := change.get("place"):
        at: Place = "" if place == FLOOR else place
        now = replace(now, place=at, of=change.get("of", ""), waiting=False)
    now = replace(now, state=change.get("state", now.state), color=change.get("color", now.color))
    return tuple(now if p is was else p for p in drawing) if was else (*drawing, now)


def clean_draw(raw: Any, drawing: tuple[Placed, ...], draws: int) -> list[dict[str, Any]]:
    """What a line changes, as the phone is sent it: only what it can draw, only what isn't already
    so, and what a thing is on or in drawn before it when it wasn't there."""
    out: list[dict[str, Any]] = []
    for item in raw if isinstance(raw, list) else []:
        change = _change(item, draws)
        if change is None:
            continue
        of = change.get("of")
        steps = [{"thing": of}] if of and all(p.thing != of for p in drawing) else []
        for step in [*steps, change]:
            after = changed(drawing, step)
            if after != drawing and len(after) <= MAX_DRAWN:
                out.append(step)
                drawing = after
    return out


# The drawing of noodles has its own bowl, so in a bowl or on a plate they would look like two bowls.
DISHES = ("bowl", "plate")


def one_bowl(steps: list[dict[str, Any]], drawing: tuple[Placed, ...]) -> list[dict[str, Any]]:
    """The changes with noodles that ended up in a dish standing where the dish was, without it.
    A dish that holds something else too stays."""
    after = drawing
    for step in steps:
        after = changed(after, step)
    noodles = _drawn("noodles", after)
    if noodles is None or noodles.of not in DISHES:
        return steps
    dish = _drawn(noodles.of, after)
    if dish is None or any(p.of == dish.thing and p.thing != "noodles" for p in after):
        return steps
    if _drawn(dish.thing, drawing):
        out = [*steps, {"thing": dish.thing, "gone": True}]
    else:
        # Drawn by this same line: it is never drawn, and the noodles aren't put in it.
        out = [
            {k: v for k, v in s.items() if s["thing"] != "noodles" or k not in ("place", "of")}
            for s in steps
            if s["thing"] != dish.thing
        ]
    if dish.waiting:
        return out
    place = {"place": dish.place, "of": dish.of} if dish.place else {"place": FLOOR}
    return [*out, {"thing": "noodles", **place}]


# ==== the feedback ====

FEEDBACK = (
    " The learner was describing a picture to a friend who couldn't see it and drew it from what they"
    " said. Judge the language of each line, not the picture: a line that is good but doesn't fit the"
    " picture keeps its verdict, and its `note` says which word would have fit. `corrected` never"
    " swaps in that word: it fixes the language of what the learner said. The drawing can come"
    ' out right from words put side by side (cat, table, sleep), so such a line is not "right" where'
    " a speaker would say a sentence: `corrected` is that sentence. A short answer a speaker would give"
    " to the question (the color alone, or only where it is) is right, and so is leaving out what the"
    " language leaves out in everyday speech. Then give `said`: for"
    " each numbered thing the drawing got wrong, its `number` and `line`, the way to say it in the"
    " language, in one short sentence with everyday words. An empty list when there are none."
)

SAID_SCHEMA: dict[str, Any] = {
    "type": "array",
    "items": {
        "type": "object",
        "properties": {"number": {"type": "integer"}, "line": {"type": "string"}},
        "required": ["number", "line"],
        "additionalProperties": False,
    },
}


# Added when the learner showed their friend something, to say what each of those is called.
CALLED = (
    " The learner could show their friend one thing, or point at it, and ask what it is called. Then give"
    " `called`: for each numbered thing they showed and asked the name of, its `number` and `word`, what"
    " the language calls it, in the dictionary form. Leave out one they didn't ask about, and leave"
    " those words out of `words`."
)

CALLED_SCHEMA: dict[str, Any] = {
    "type": "array",
    "items": {
        "type": "object",
        "properties": {"number": {"type": "integer"}, "word": {"type": "string"}},
        "required": ["number", "word"],
        "additionalProperties": False,
    },
}


def called_parts(shown: tuple[str, ...]) -> list[str]:
    """`shown`: the English of each thing the learner picked."""
    if not shown:
        return []
    return [
        "What the learner showed their partner:",
        *(f"{i}. {t}" for i, t in enumerate(shown, 1)),
    ]


def clean_called(raw: Any, shown: tuple[str, ...]) -> list[dict[str, str]]:
    """What each thing the learner asked the name of is called, in the order they first showed them."""
    called: dict[int, str] = {}
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict):
            continue
        number, word = item.get("number"), item.get("word")
        if isinstance(number, int) and isinstance(word, str) and number not in called:
            text = " ".join(word.split())
            if text and not any(c in text for c in "—|*"):
                called[number] = text[:MAX_CALLED]
    return [{"thing": t, "word": called[i]} for i, t in enumerate(shown, 1) if i in called]


def feedback_parts(picture: Picture) -> list[str]:
    parts = ["What the picture shows:", *(f"- {s}" for s in picture.shows)]
    if picture.off:
        parts.append("What the drawing got wrong, as it is in the picture:")
        parts.extend(f"{i}. {s}" for i, s in enumerate(picture.off, 1))
    else:
        parts.append("The drawing got nothing wrong.")
    return parts


def clean_said(raw: Any, picture: Picture) -> list[str]:
    """How to say each thing the drawing got wrong, in the picture's order; empty for one Claude
    gave nothing usable for, which the phone then shows in English alone."""
    said: dict[int, str] = {}
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict):
            continue
        number, line = item.get("number"), item.get("line")
        if isinstance(number, int) and isinstance(line, str) and number not in said:
            text = " ".join(line.split())
            said[number] = "" if "—" in text or "|" in text else text[:MAX_FACT]
    return [said.get(i, "") for i in range(1, len(picture.off) + 1)]


RULES = Rules(
    intro=intro,
    turn_parts=turn_parts,
    first=lambda picture: "a word of greeting and one question asking what the learner sees",
    shown=" (showing {to} the {thing})",
    problem=lambda raw, picture: "",
    clean=lambda raw, picture: one_bowl(
        clean_draw(raw, picture.drawing, picture.draws), picture.drawing
    ),
    over=lambda draw, picture: False,
    situation="the learner described a picture and their partner drew it",
    feedback=FEEDBACK,
    feedback_parts=feedback_parts,
)
