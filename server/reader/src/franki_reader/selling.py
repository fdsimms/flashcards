"""At a stall (docs/read-and-listen/architecture.md, Situations, "At a stall"): the learner buys
something from a seller who sees the stall and what they point at, so "I'll have this" works.

The phone has the stall, what each thing costs and what has been bought, and draws it. Claude is told
all of it, and gives what the learner's line settled (`did`). The first bowl of noodles comes the wrong
way round, with chili or without: the phone does that by itself, and Claude hears of it on the next
turn as something the seller hasn't noticed.
"""

from dataclasses import replace
from typing import Any, cast

from franki_reader.describing import MAX_FACT, SPOKEN, Picture, Rules
from franki_reader.stall import Choice, Handed, Ordered, Stall, Ware

INTRO = """\
You are the seller at a stall and the learner is a customer, practicing {language}. You can both see
the stall, and what you have put on the counter for them. Short, natural spoken lines, the way a
friendly seller talks: one or two short sentences, never a lesson, never English. Use words from the
list (in any of their forms) wherever you can; where you need a word that isn't in it, use it.
`glosses` gives the English of every word in your line that isn't in the list, however common the word
is (a tap on a word with no gloss shows no meaning), as a few words for the sense it has in your line.

The learner may point at one thing, which their line then says ("pointing at the shrimp"). That is how
people buy things, so "this", "these" and "it" mean that thing, and "I'll have this" is a good, clear
order. Take it, and say its name in your answer ("Shrimp noodles. Would you like chili in it?"), so they
hear the word when they need it. When they want "this" with nothing pointed at, ask which one. When
they ask what something is called, say the {language} word for it in one short, natural sentence, then
go on with what you were asking. They may also ask how to say something, with the word in English: in
[brackets], or spelled the way it sounds in {language}, since a phone may be writing down what they
say. Answer in the same way. When they write an English word in [brackets] for a word they don't know,
carry on as a helpful seller would, and use the {language} word for it in your reply.

Answer what they ask first, from what each message says of the stall. When it doesn't say, give a
small everyday answer that promises nothing to buy and no other price. What isn't on the stall you don't
have: say so, and ask again. Then ask for the next thing you need to know, one question in a line and
never two. Ask for a thing once. When they turn one down, that is an answer, and you don't offer it
again. When they ask for a lower price, or offer one, come down to the lowest price the message gives,
once, and no further; with none, say kindly that you can't.

`did` is what their last line settled, as your line answers it. Everything in it is empty, false or 0
when it settled nothing: a question about a thing settles nothing.
- `order`: only what they have just asked for, or just said about something they asked for before.
`thing` is what it is. `count` is how much of it, for something sold by the kilo, the bunch or the
piece, and 0 when they haven't said or it is just one. `option` is "yes" or "no" once they say whether
they want what you ask about it (chili, ice), and "" until then. `gone` is true when they don't want
the thing after all.
- `lowered`: what you have just come down on the price of.
- `fixed`: true when they say that what is on the counter isn't what they asked for, they are right, and
you change it.
- `total`: what everything they are buying comes to, when your line says it, and 0 when it doesn't.
- `paid`: true when they ask to pay, or say that is all, and nothing is left to ask about what they are
buying. Say what everything comes to and thank them. That ends the conversation.
When they say goodbye having bought nothing, say goodbye and set `done`.
{spoken}"""


def intro(language: str, name: str) -> str:
    return INTRO.format(language=language, spoken=SPOKEN.format(language=language))


def stall_of(picture: Picture) -> Stall:
    """The stall a game at one always has (routes/situations.py refuses one without)."""
    if picture.stall is None:
        raise ValueError("a stall with nothing on it")
    return picture.stall


def did_schema(picture: Picture) -> dict[str, Any]:
    thing = {"type": "string", "enum": [w.id for w in stall_of(picture).wares]}
    asked = {
        "type": "object",
        "properties": {
            "thing": thing,
            "count": {"type": "number"},
            "option": {"type": "string", "enum": ["", "yes", "no"]},
            "gone": {"type": "boolean"},
        },
        "required": ["thing", "count", "option", "gone"],
        "additionalProperties": False,
    }
    return {
        "type": "object",
        "properties": {
            "order": {"type": "array", "items": asked},
            "lowered": {"type": "array", "items": thing},
            "fixed": {"type": "boolean"},
            "total": {"type": "integer"},
            "paid": {"type": "boolean"},
        },
        "required": ["order", "lowered", "fixed", "total", "paid"],
        "additionalProperties": False,
    }


# ==== the stall, in words ====


def _amount(count: float) -> str:
    return f"{count:g}"


def _plural(unit: str) -> str:
    return "bunches" if unit == "bunch" else f"{unit}s"


def _ware(w: Ware, money: str) -> str:
    each = {"kilo": " a kilo", "bunch": " a bunch", "piece": " each", "": ""}[w.per]
    parts = [f"{w.price} {money}{each}" if w.price else "not sold by itself"]
    if w.low:
        parts.append(f"the lowest you go is {w.low}")
    if w.option:
        parts.append(f"ask whether they want {w.option}")
    parts.extend(w.facts)
    sold = f", sold as {w.sold}" if w.sold != w.name else ""
    return f"{w.name} (`{w.id}`{sold}): {'. '.join(p[0].upper() + p[1:] for p in parts)}."


def _bought(o: Ordered, w: Ware) -> str:
    if w.per == "piece":
        much = f"{_amount(o.count)} " if o.count else ""
    elif w.per:
        unit = w.per if o.count <= 1 else _plural(w.per)
        much = f"{_amount(o.count)} {unit} of " if o.count else ""
    else:
        much = ""
    how = {"yes": f" with {w.option}", "no": f" without {w.option}", "": ""}[o.option]
    return f"{much}{w.sold}{how if w.option else ''}"


def _unasked(o: Ordered, w: Ware) -> list[str]:
    """What there still is to ask about something they want."""
    asks: list[str] = []
    if w.per and not o.count:
        asks.append(
            f"how many {w.name} they want"
            if w.per == "piece"
            else f"how many {_plural(w.per)} of {w.name} they want"
        )
    if w.option and not o.option:
        asks.append(
            f"whether they want {w.option} {'with' if w.option == 'ice' else 'in'} the {w.sold}"
        )
    return asks


def _wrong(stall: Stall) -> tuple[Handed, Ware] | None:
    """What's on the counter the other way round from how they asked for it."""
    for h in stall.counter:
        ware = stall.ware(h.thing)
        asked = next((o.option for o in stall.order if o.thing == h.thing), "")
        if ware and asked and h.option and h.option != asked:
            return h, ware
    return None


def _total(stall: Stall) -> int:
    """What they're buying comes to, but for what there's still something to ask about."""
    bought = [(o, w) for o in stall.order if (w := stall.ware(o.thing)) and not _unasked(o, w)]
    return round(sum((o.count or 1) * w.price for o, w in bought))


def turn_parts(picture: Picture) -> list[str]:
    stall = stall_of(picture)
    parts = ["What is on the stall:", *(f"- {_ware(w, stall.money)}" for w in stall.wares)]
    parts.extend(["At this stall:", *(f"- {r}" for r in stall.rules)])
    ordered = [(o, w) for o in stall.order if (w := stall.ware(o.thing))]
    if ordered:
        said = "; ".join(_bought(o, w) for o, w in ordered)
        parts.append(f"What they are buying (before their last line): {said}.")
        if total := _total(stall):
            parts.append(f"That comes to {total} {stall.money}.")
    else:
        parts.append("They hadn't asked for anything before their last line.")
    if stall.counter:
        there = "; ".join(
            _bought(Ordered(h.thing, 1, h.option), w)
            for h in stall.counter
            if (w := stall.ware(h.thing))
        )
        parts.append(f"On the counter in front of them: {there}.")
    if wrong := _wrong(stall):
        handed, ware = wrong
        came, want = ("with", "none") if handed.option == "yes" else ("without", "some")
        parts.append(
            f"You made a mistake: the {ware.sold} came {came} {ware.option}, and they asked for "
            f"{want}. You haven't "
            "noticed, so say nothing of it unless they do. When they do, say sorry and that you have "
            "changed it, set `fixed`, and go on with what you were asking."
        )
    if asks := [a for o, w in ordered for a in _unasked(o, w)]:
        parts.append(f"Still to ask, unless their last line says: {'; '.join(asks)}.")
    if handed_over := [w.sold for w in stall.wares if w.handed]:
        parts.append(
            f"You put these on the counter for them: {', '.join(handed_over)}. The line that takes the "
            'last answer you need about one also hands it over ("Here you are").'
        )
    if stall.courses:
        parts.append(
            "Ask for these one after another, once each, the next once they have the one before or "
            f"don't want it: {'; '.join(stall.courses)}."
        )
    return parts


# ==== what a line did ====


def _items(raw: Any, key: str) -> list[Any]:
    value = raw.get(key) if isinstance(raw, dict) else None
    return value if isinstance(value, list) else []


def _count(value: Any, ware: Ware) -> float:
    """How much of it, as it can be sold: halves only by the kilo; 0 when it isn't said."""
    if not ware.per or isinstance(value, bool) or not isinstance(value, int | float):
        return 0
    step = 2 if ware.per == "kilo" else 1
    return max(0.0, round(value * step) / step)


def _changes(raw: Any, stall: Stall) -> list[dict[str, Any]]:
    """What a line adds to what they're buying, each with only what its thing can have."""
    out: list[dict[str, Any]] = []
    for item in _items(raw, "order"):
        ware = stall.ware(str(item.get("thing"))) if isinstance(item, dict) else None
        if ware is None or not ware.price:
            continue
        if item.get("gone") is True:
            if any(o.thing == ware.id for o in stall.order):
                out.append({"thing": ware.id, "gone": True})
            continue
        change: dict[str, Any] = {"thing": ware.id}
        if count := _count(item.get("count"), ware):
            change["count"] = int(count) if count == int(count) else count
        if ware.option and item.get("option") in ("yes", "no"):
            change["option"] = item["option"] == "yes"
        out.append(change)
    return out


def _lowered(raw: Any, stall: Stall) -> list[str]:
    can = {w.id for w in stall.wares if w.low}
    return list(dict.fromkeys(t for t in _items(raw, "lowered") if t in can))


def after(raw: Any, stall: Stall) -> Stall:
    """What they're buying once a line is said, as the phone has it (selling.ts, `after`), for what it
    comes to."""
    low = set(_lowered(raw, stall))
    order = list(stall.order)
    for c in _changes(raw, stall):
        ware = cast(Ware, stall.ware(c["thing"]))
        was = next((o for o in order if o.thing == ware.id), None)
        if c.get("gone"):
            order = [o for o in order if o is not was]
            continue
        # One bowl and one glass: another kind takes the first one's place.
        old = was or next((o for o in order if ware.handed and _same_kind(o, ware, stall)), None)
        said = c.get("option")
        option: Choice = old.option if said is None and old else _choice(said)
        now = Ordered(ware.id, float(c.get("count") or (was.count if was else 0)), option)
        order = [now if o is old else o for o in order] if old else [*order, now]
    wares = tuple(replace(w, price=w.low, low=0) if w.id in low else w for w in stall.wares)
    return replace(stall, wares=wares, order=tuple(order))


def _choice(said: Any) -> Choice:
    return "yes" if said is True else "no" if said is False else ""


def _same_kind(o: Ordered, ware: Ware, stall: Stall) -> bool:
    other = stall.ware(o.thing)
    return other is not None and other.handed and other.option == ware.option


def problem(raw: Any, picture: Picture) -> str:
    """What a line says that can't be so, for the seller to say it again."""
    stall = stall_of(picture)
    if not isinstance(raw, dict):
        return ""
    now = after(raw, stall)
    if over := [c for c in _changes(raw, stall) if c.get("count", 0) > stall.most]:
        name = cast(Ware, stall.ware(over[0]["thing"])).name
        return (
            f"You don't have that much. Say that {stall.most} is the most you have of the {name}, ask "
            "how much of it they want, and leave its `count` at 0."
        )
    if raw.get("fixed") is True and not _wrong(stall):
        return (
            "What you handed them is as they asked for it. Say kindly what it is, and leave `fixed` "
            "false."
        )
    if raw.get("paid") is True:
        if not now.order:
            return "They haven't asked for anything to pay for. Ask what they would like."
        left = [a for o in now.order if (w := now.ware(o.thing)) for a in _unasked(o, w)]
        if left:
            return f"They can't pay yet: ask {left[0]}, and leave `paid` false."
    total, right = raw.get("total"), _total(now)
    if isinstance(total, int) and total and total != right:
        return (
            f"Everything comes to {right} {stall.money}, not {total}. Say it again with the right "
            "total."
        )
    return ""


def clean(raw: Any, picture: Picture) -> dict[str, Any]:
    """What a line did, as the phone is sent it: only what the stall has. A total still wrong isn't
    sent: the phone works its own out."""
    stall = stall_of(picture)
    out: dict[str, Any] = {
        "order": [c for c in _changes(raw, stall) if c.get("count", 0) <= stall.most],
        "lowered": _lowered(raw, stall),
    }
    if isinstance(raw, dict):
        if raw.get("fixed") is True and _wrong(stall):
            out["fixed"] = True
        if raw.get("paid") is True and after(raw, stall).order:
            out["paid"] = True
    return out


def over(did: Any, picture: Picture) -> bool:
    return isinstance(did, dict) and did.get("paid") is True


# ==== what was pointed at ====


def name_of(about: str, picture: Picture) -> str:
    """A thing pointed at, in a line said then: what's on the counter without how it was, which may
    have changed since."""
    stall = stall_of(picture)
    if ware := stall.ware(about):
        return ware.name
    handed = next((h for h in stall.counter if h.id == about), None)
    ware = stall.ware(handed.thing) if handed else None
    return f"{ware.sold} on the counter" if ware else ""


def word_of(about: str, picture: Picture) -> str:
    stall = stall_of(picture)
    if ware := stall.ware(about):
        return ware.word
    return name_of(about, picture).removesuffix(" on the counter")


# ==== the feedback ====

FEEDBACK = (
    " The learner was buying something at a stall, from a seller who saw the stall and what they pointed"
    ' at. Judge the language of each line. Pointing at a thing and saying "this" is what people do at a'
    " stall, so such a line is right when it's said the way a speaker would say it, and never needs the"
    " thing's name. A short answer a speaker would give to what was just asked is right, and so is leaving"
    " out what the language leaves out in everyday speech. A line too blunt to say to a seller is"
    ' "almost". Then give `named`: for each line of theirs marked (pointing at ...), its `index` and `line`,'
    ' what they said with the thing\'s name in it instead of "this", in one short, everyday sentence a'
    " speaker would say to the seller. Leave out a line that asked what the thing is called, or that has"
    " its name already. And give `said`: for each numbered line the learner could also have said, its"
    " `number` and `line`, the way to say it to the seller in the language, in one or two short sentences"
    " with everyday words. An empty list when there are none."
)

NAMED_SCHEMA: dict[str, Any] = {
    "type": "array",
    "items": {
        "type": "object",
        "properties": {"index": {"type": "integer"}, "line": {"type": "string"}},
        "required": ["index", "line"],
        "additionalProperties": False,
    },
}


def feedback_parts(picture: Picture) -> list[str]:
    parts = [f"- {s}" for s in picture.shows]
    parts = ["What the learner bought:", *parts] if parts else ["The learner bought nothing."]
    if picture.off:
        parts.append("What the learner could also have said:")
        parts.extend(f"{i}. {s}" for i, s in enumerate(picture.off, 1))
    return parts


def clean_named(raw: Any, pointed: dict[int, str]) -> list[dict[str, Any]]:
    """Each line said pointing at something (`pointed`, by index), as it goes with the thing's name in
    it; none for one that came back as it was."""
    out: dict[int, str] = {}
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict):
            continue
        index, line = item.get("index"), item.get("line")
        if not isinstance(index, int) or not isinstance(line, str) or index in out:
            continue
        text = " ".join(line.split())
        if (
            index in pointed
            and text
            and text != pointed[index]
            and not any(c in text for c in "—|*")
        ):
            out[index] = text[:MAX_FACT]
    return [{"index": i, "line": out[i]} for i in sorted(out)]


RULES = Rules(
    intro=intro,
    turn_parts=turn_parts,
    first=lambda picture: stall_of(picture).first,
    shown=" (pointing at the {thing})",
    problem=problem,
    clean=clean,
    over=over,
    situation="the learner was buying something at a stall",
    feedback=FEEDBACK,
    feedback_parts=feedback_parts,
    did="did",
    did_schema=did_schema,
    name_of=name_of,
    word_of=word_of,
    partner="the seller",
)
