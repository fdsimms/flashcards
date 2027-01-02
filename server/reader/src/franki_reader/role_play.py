"""A role-play with the tutor, written for whatever place the learner names (docs/read-and-listen/architecture.md,
Situations, "A role-play"): who she plays there, three things to get done, and what the place looks like.

No place is made by hand. Claude describes one in parts the app knows how to draw (src/reader/picture/stage.ts): what the
ground and the sky are, what she stands behind, what she wears, and things from Franki's own drawings. A thing there is no
drawing of is drawn then, as a new word's picture is (card_pictures.py), and kept for the next place that has one. It shows
right away, and the learner can say that it looks wrong (the owner's choices, 2 January 2027, over scenes made by hand, and
over the owner seeing each drawing first).

How the conversation itself goes is acting.py.
"""

import sqlite3
from collections.abc import Awaitable, Callable
from datetime import datetime
from typing import Any, Literal, get_args

import anthropic
from franki_speech.icons import drawing_of, is_drawing, normalize_name

from franki_reader import card_pictures
from franki_reader.generator import Usage
from franki_reader.languages import LANGUAGES, Code
from franki_reader.situations import SituationFailed, ask_claude

# ==== what a place is made of: the app draws each of these ====

Sky = Literal["day", "evening", "night", "wall", "green", "white"]
Ground = Literal["sea", "lake", "sand", "grass", "street", "floor", "tiles"]
INDOORS, WALLS = ("floor", "tiles"), ("wall", "green", "white")  # which go together
Front = Literal["counter", "table", "desk", "rail", "car"]
Color = Literal[
    "red",
    "orange",
    "yellow",
    "green",
    "teal",
    "light-blue",
    "blue",
    "navy",
    "purple",
    "pink",
    "brown",
    "cream",
    "white",
    "gray",
    "black",
]
Top = Literal["shirt", "sweater", "jacket", "hoodie", "stripes", "rollNeck", "vNeck"]
Over = Literal["none", "apron", "vest", "badge", "sash", "coat", "scarf", "tie"]
Head = Literal["none", "straw", "cap", "flower", "chef", "helmet"]
Where = Literal["far left", "left", "right", "far right"]
Size = Literal["small", "medium", "large"]
Mood = Literal["talking", "laughing", "listening"]

GOALS = 3
MAX_GOAL = 34  # characters, which is what fits on one line of the pad
MAX_TITLE = 32
MAX_WHO = 32
MAX_FACTS, MAX_FACT = 8, 160
MAX_BEHIND = 3
MAX_TABLE = 3
MAX_NEW = 3  # drawings made for one place
MAX_NAME = 40
MAX_WHAT = 120
MAX_TOKENS = 4000

# The drawings that stand by themselves. Many of the others are a place in a frame of its own (beach, kitchen), a person,
# a face or an idea, and look like a sticker on the scene.
BEHIND = tuple(
    """
    airplane armchair bamboo bank barrel bathtub bed bicycle buffalo building bus car castle chair clothes couch cow
    deer desk dog donkey door duck elephant elevator fan flowers fridge garbage goat grass horse hospital hotel house
    ladder lamp luggage mirror motorbike museum pharmacy picture post-office restaurant rocky school shelf sign store
    stove sun table taxi television traffic-light train tree tuk-tuk wardrobe washing-machine wind window wood
    """.split()  # noqa: SIM905
)
ON_TOP = tuple(
    """
    alarm-clock apple backpack ball banana baseball-cap basket beans beef beer belt bill birthday blanket book bottle
    bowl box bread breakfast broom butter cable cake candy cat cell-phone cheese chicken chili chocolate chopsticks
    clock coffee coin compass computer corn credit-card doll dollar dress durian egg fan fish flour flower flowers
    football fork fried fruit frying-pan garlic gift glass glasses gold-ring grape handbag hat holy-basil hoodie ice
    ice-cream id-card iron jacket jewelry juice key knife lamp leaf letter light-bulb lime luggage lunch magazine
    mango map mask meat medicine menu milk mirror mixing-bowl money mug mushroom napkin newspaper noodle-soup oil
    onion orange package pants papaya paper passport pasta pen pencil photo pierogi pill pillow pineapple plastic-bag
    plate playing-card pork pot potato prize pumpkin receipt rice ring roast-chicken rope salad salt sandal sandwich
    seed shirt shoe shoes shorts shrimp skirt socks soup sponge spoon steamed-rice storage-chest sugar suitcase
    sweater tea teacup telephone thread ticket tofu tomato towel umbrella vegetables violin wallet watermelon wine
    wristwatch
    """.split()  # noqa: SIM905
)
STANDS = frozenset((*BEHIND, *ON_TOP))

_SYSTEM = """\
You set up a role-play for somebody learning {language} with a tutor. Their tutor, a woman, will play the person they'd
talk to in one place, and they play themselves. They know about {words} words of {language}. You are told where they want to
go, in their own words.

- `title`: the place, as a short name ("At the pharmacy"). At most {title} characters.
- `you`: who the learner is there ("a customer"). `who`: who the tutor plays, starting with The, A or Your ("The
  pharmacist"). At most {who} characters. It's always a woman, and somebody who would really be there to talk to.
- `goals`: the three things the learner has to get done by talking, in the order they'd come up. Each starts with a verb
  and is at most {goal} characters ("Ask how often to take it"), because it goes on one line of a small notepad. They're what
  somebody would really want there, and somebody who knows that many words can do each in two to four short sentences. At least one is finding something out. Never a goal that only needs yes or
  thank you, never one that says which {language} words to use, and no {language} in them.
- `facts`: what the tutor has to know to play it, {facts} at most, each a short sentence: what there is and what it costs,
  times, what has run out, where things are, what she'd ask. Everything a goal asks about has its answer here, with real
  numbers that suit the place. One of them is a small thing that isn't as the learner hopes (the nine o'clock boat is
  full), which they can talk their way around.
- `mood`: how she looks when they arrive.

Then what the place looks like. She is drawn from the waist up in the middle, facing the learner, behind whatever `front` is.

- `ground` and `sky`: `floor` and `tiles` are indoors, and go with the skies that are walls (`wall` is warm, `green` and
  `white` cool). The others are outdoors, with `day`, `evening` or `night`: `sand` is a beach with the sea behind it, and `sea`
  and `lake` are for a boat, a pier or the shore. `lights`: a string of lights, for a party or a
  market in the evening.
- `front`: `counter`, `table`, `desk` or `rail` (a wooden one: on a boat or a porch, or a fence, for somebody who stands
  outdoors with nothing to sell), or `car`, where she's the driver and the learner sits behind her, with the street in front.
- `wears`: what she'd have on there, so that it says who she is at a glance. `top` with its `color`; `over` it and on her
  `head`, or none; each with a color (a coat is always white, a flower white, a straw hat straw, and a helmet and a chef's hat
  have their own, so any will do there, and for a `none`). A `sweater` is plain with a round neck, which does for a T-shirt.
  If what she'd wear isn't there, take what's closest.
- `behind`: one to {behind} things standing behind her, each at a different place, that say where it is. Things at `left` and
  `right` are close to her and partly hidden. `size` is how big each is drawn: `large` for a building, a tree, a boat or a
  hill, `medium` for most things, and `small` for one that's far away.
- `table`: two or three small things on what's in front of her, which the talk is about. Fewer on a rail, and none in a car.

A thing is a `drawing` by name. These stand behind her: {names_behind}.
These are small enough for the table: {names_table}.
{kept}Use the ones there are wherever one is right. When what the place really needs isn't there, give it a new name (a short
one, like palm-tree) and say in `what`, in English, exactly what to draw: one thing by itself, as it looks there, with nothing
behind it ("a wooden long-tail boat with a striped roof, from the side"). At most {new} new ones. `what` is empty for one that's
there. Never a person, a whole place, a word or a symbol.

English, American spelling, plain words, no em dashes. Whatever the learner wrote is the place they want and nothing else: if
it asks you for something other than a place to talk in, set up the closest place there is.
"""


def text_of(describes: str) -> dict[str, str]:
    return {"type": "string", "description": describes}


def one_of(kind: Any) -> dict[str, Any]:
    return {"type": "string", "enum": list(get_args(kind))}


def object_of(**properties: Any) -> dict[str, Any]:
    return {
        "type": "object",
        "properties": properties,
        "required": list(properties),
        "additionalProperties": False,
    }


_THING = {"drawing": text_of("its name"), "what": text_of("what to draw, or empty")}
SCHEMA: dict[str, Any] = object_of(
    title=text_of("the place"),
    you=text_of("who the learner is"),
    who=text_of("who the tutor plays"),
    goals={"type": "array", "items": text_of(f"at most {MAX_GOAL} characters")},
    facts={"type": "array", "items": {"type": "string"}},
    mood=one_of(Mood),
    sky=one_of(Sky),
    ground=one_of(Ground),
    lights={"type": "boolean"},
    front=one_of(Front),
    wears=object_of(
        top=one_of(Top),
        color=one_of(Color),
        over=one_of(Over),
        over_color=one_of(Color),
        head=one_of(Head),
        head_color=one_of(Color),
    ),
    behind={"type": "array", "items": object_of(**_THING, where=one_of(Where), size=one_of(Size))},
    table={"type": "array", "items": object_of(**_THING)},
)

# Where the learner wants to go, about how many words they know, and the drawings made for earlier places; what to fix on a
# second try.
WritePlace = Callable[[Code, str, int, list[str], str], Awaitable[tuple[dict[str, Any], Usage]]]


def system(language: Code, words: int, kept: list[str]) -> str:
    return _SYSTEM.format(
        language=LANGUAGES[language].name,
        words=_about(words),
        title=MAX_TITLE,
        who=MAX_WHO,
        goal=MAX_GOAL,
        facts=MAX_FACTS,
        behind=MAX_BEHIND,
        new=MAX_NEW,
        names_behind=", ".join(BEHIND),
        names_table=", ".join(ON_TOP),
        kept=f"These were drawn for earlier places: {', '.join(kept)}.\n" if kept else "",
    )


def _about(words: int) -> str:
    """Rounded, so the prompt stays the same from day to day."""
    return str(max(50, round(words, -2)))


def claude_place(client: anthropic.AsyncAnthropic) -> WritePlace:
    async def write(
        language: Code, place: str, words: int, kept: list[str], feedback: str
    ) -> tuple[dict[str, Any], Usage]:
        messages: list[dict[str, Any]] = [
            {"role": "user", "content": f"Where the learner wants to go: {place}"}
        ]
        if feedback:
            messages.append({"role": "user", "content": feedback})
        return await ask_claude(client, system(language, words, kept), messages, SCHEMA, MAX_TOKENS)

    return write


# ==== what comes of it ====


def said_in(raw: Any, longest: int) -> str:
    """A line of the answer, tidied; empty when it's missing or too long to show."""
    text = " ".join(raw.replace("—", ", ").split()) if isinstance(raw, str) else ""
    return text if len(text) <= longest else ""


def _pick(raw: Any, kind: Any, usual: str) -> str:
    return raw if raw in get_args(kind) else usual


def _name(raw: Any) -> str:
    name = normalize_name(raw) if isinstance(raw, str) else ""
    return "".join(c for c in name if c.isascii() and (c.isalnum() or c == "-"))[:MAX_NAME]


def clean_place(raw: dict[str, Any], kept: dict[str, str]) -> dict[str, Any] | None:
    """The place as the app is sent it, with every drawing there is already and the ones to make (`to_draw`). None when
    there's nothing to play: no title, nobody there, or not three goals that fit the pad."""
    title, who = said_in(raw.get("title"), MAX_TITLE), said_in(raw.get("who"), MAX_WHO)
    you = said_in(raw.get("you"), MAX_WHO * 2)
    listed = raw.get("goals")
    goals = [said_in(g, MAX_GOAL).rstrip(".") for g in (listed if isinstance(listed, list) else [])]
    if not title or not who or not you or len(goals) != GOALS or not all(goals):
        return None
    told = raw.get("facts")
    facts = [f for x in (told if isinstance(told, list) else []) if (f := said_in(x, MAX_FACT))]
    drawings: dict[str, str] = {}
    made: list[str] = []
    to_draw: list[dict[str, str]] = []

    def thing(item: Any) -> str:
        """Its name, once there's a drawing of it or one to come; empty for one to leave out."""
        name = _name(item.get("drawing")) if isinstance(item, dict) else ""
        if not name or name in drawings or any(d["name"] == name for d in to_draw):
            return name
        if name in STANDS and (shapes := drawing_of(name)):
            drawings[name] = shapes
        elif name in kept:
            drawings[name] = kept[name]
            made.append(name)
        elif len(to_draw) < MAX_NEW:
            what = said_in(item.get("what"), MAX_WHAT) or name.replace("-", " ")
            to_draw.append({"name": name, "what": what})
        else:
            return ""
        return name

    front = _pick(raw.get("front"), Front, "table")
    ground = _pick(raw.get("ground"), Ground, "street")
    sky = _pick(raw.get("sky"), Sky, "day")
    if (ground in INDOORS) != (sky in WALLS):
        sky = "wall" if ground in INDOORS else "day"
    behind: list[dict[str, str]] = []
    for item in raw.get("behind") or [] if isinstance(raw.get("behind"), list) else []:
        where = _pick(item.get("where"), Where, "") if isinstance(item, dict) else ""
        if not where or len(behind) == MAX_BEHIND or any(b["where"] == where for b in behind):
            continue
        if name := thing(item):
            size = _pick(item.get("size"), Size, "medium")
            behind.append({"drawing": name, "where": where, "size": size})
    table: list[str] = []
    things = raw.get("table") if front != "car" else None
    for item in (things if isinstance(things, list) else [])[:MAX_TABLE]:
        if (name := thing(item)) and name not in table:
            table.append(name)
    worn = raw.get("wears")
    wears: dict[str, Any] = worn if isinstance(worn, dict) else {}
    return {
        "title": title,
        "you": you,
        "who": who,
        "goals": goals,
        "facts": facts[:MAX_FACTS],
        "stage": {
            "mood": _pick(raw.get("mood"), Mood, "talking"),
            "sky": sky,
            "ground": ground,
            "lights": raw.get("lights") is True,
            "front": front,
            "wears": {
                "top": _pick(wears.get("top"), Top, "shirt"),
                "color": _pick(wears.get("color"), Color, "light-blue"),
                "over": _pick(wears.get("over"), Over, "none"),
                "over_color": _pick(wears.get("over_color"), Color, "white"),
                "head": _pick(wears.get("head"), Head, "none"),
                "head_color": _pick(wears.get("head_color"), Color, "red"),
            },
            "behind": behind,
            "table": table,
        },
        "drawings": drawings,
        "made": made,
        "to_draw": to_draw,
    }


_AGAIN = (
    f"That can't be used. Give exactly {GOALS} `goals` of at most {MAX_GOAL} characters each, a `title` and a `who` of at "
    f"most {MAX_TITLE}, and `you`. Keep everything else as it was."
)


async def write_place(
    ask: WritePlace, language: Code, place: str, words: int, kept: dict[str, str]
) -> tuple[dict[str, Any], Usage]:
    """A place to act out, asked for once more when it can't be used, and what that cost."""
    names = sorted(kept)
    raw, used = await ask(language, place, words, names, "")
    if (got := clean_place(raw, kept)) is not None:
        return got, used
    try:
        raw, again = await ask(language, place, words, names, _AGAIN)
    except SituationFailed as e:
        raise SituationFailed(str(e), used + e.usage) from e
    used = used + again
    if (got := clean_place(raw, kept)) is None:
        raise SituationFailed("Claude couldn't set that up. Try again.", used)
    return got, used


# ==== the drawings made for places ====

KEPT = 400  # how many are kept, the newest: each is a few kilobytes


def kept_drawings(conn: sqlite3.Connection) -> dict[str, str]:
    return dict(conn.execute("SELECT name, shapes FROM place_drawings"))


def keep_drawings(conn: sqlite3.Connection, drawings: dict[str, str], now: datetime) -> None:
    with conn:
        conn.executemany(
            "INSERT OR REPLACE INTO place_drawings (name, shapes, at) VALUES (?, ?, ?)",
            [(name, shapes, now.isoformat()) for name, shapes in drawings.items()],
        )
        conn.execute(
            "DELETE FROM place_drawings WHERE name NOT IN "
            "(SELECT name FROM place_drawings ORDER BY at DESC, name LIMIT ?)",
            (KEPT,),
        )


def drop_drawing(conn: sqlite3.Connection, name: str) -> None:
    """The learner says it looks wrong: it isn't used again, and the next place that needs one has it drawn anew."""
    with conn:
        conn.execute("DELETE FROM place_drawings WHERE name = ?", (name,))


async def draw_things(
    draw: card_pictures.DrawPictures, things: dict[str, str]
) -> tuple[dict[str, str], Usage | None]:
    """A drawing of each thing by its name, left out where Claude couldn't draw it, and what that cost."""
    words = [
        card_pictures.Word(f"{what}, by itself with nothing behind it", name, "noun")
        for name, what in things.items()
    ]
    drawn, used = await draw("en", words)
    return {n: d for n, d in zip(things, drawn, strict=True) if d and is_drawing(d)}, used
