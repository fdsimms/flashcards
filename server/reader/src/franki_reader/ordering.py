"""Ordering at the bar (docs/read-and-listen/architecture.md, Situations, "Meeting someone"): there's a
menu on the table with pictures and prices, a waiter who takes the orders, and a check at the end.

The app has the menu, what has been ordered and what's on the table, and draws it. Claude plays the
waiter as well as the two people there (meeting.py), and gives what the learner's line settled. Now and
then the wrong dish comes: the app does that by itself, and Claude hears of it on the next turn as
something nobody has noticed.
"""

from typing import Any

from franki_reader.bar_menu import Item, Menu
from franki_reader.strangers import Meeting

GUESTS = ("learner", "stranger", "friend")  # the friend only with an app from before 2 January 2027
MAX_COUNT = 9  # of one thing in one order

_INTRO = """\
Some evenings there's a menu on the table, with pictures and prices and no words, and a waiter comes by.
Then the message says what's on it, and you play the waiter as well: short, polite lines, the way a waiter
talks there. Ordering is the learner's to do, and only if they want to, so nobody else orders and nobody
presses them to. The waiter speaks only when the learner orders something, asks the waiter something,
says that a dish isn't what they ordered, or asks for the check. {name}{or_friend} says every other line.
The learner may point at one thing on the menu or on the table, or at somebody's drink, which their line then
says ("pointing at the grilled fish", "pointing at {name}'s beer"), so "this" means that thing and "I'll have
this" is a good, clear order. "The same again" is one more of what they point at, or of their own drink. What
they ask about it (what it's called, whether it's good, whether {name} likes it), whoever they're talking with
answers.
- An order: take it as it was said and say back what you're bringing, with its name, and how many the way
the language counts that, so that they hear the words ("One grilled fish and two beers!"). Ask nothing back unless you
can't tell what they want. What isn't on the menu you don't have. With no room on the table for one more
dish, say so kindly. A drink always fits.
- When they order what {name} can't stand, for {name} or to share, it isn't ordered: {name} answers instead
of the waiter, says so kindly, and leaves it to the learner to choose something else.
- The check: say what everything comes to, with the amount written out in words and never in figures, and
nothing else with a number in it. They pay there and then. Don't end the conversation with it.
In `did`, on those evenings:
- `who` is "waiter" when the waiter says your line.
- `order`: what the learner has just ordered, once the waiter takes it. `thing` is what it is, and `count`
how many, 1 when they haven't said. `for` is who it's for, when they say so or it's clear: "learner", "stranger" for
{name}{friend}. Leave it empty otherwise, as for two beers with nobody named. `gone` is true when
they take back something they had ordered.
- `refused`: what they were about to order that {name} can't stand, when {name} says so, and "" otherwise.
- `fixed`: true when they say that a dish isn't what they ordered, they're right, and the waiter changes it.
- `total`: what everything comes to, in the line that says it, and 0 in every other line."""


def intro(name: str, *, friend: bool) -> str:
    """`friend`: the learner's friend walks in (meeting.FRIEND)."""
    return _INTRO.format(
        name=name,
        or_friend=", or the friend," if friend else "",
        friend=', "friend"' if friend else "",
    )


def schema(menu: Menu, *, friend: bool) -> dict[str, Any]:
    """What a line did with the menu, beside what it did at the bar (meeting.did_schema)."""
    guests = [g for g in GUESTS if friend or g != "friend"]
    things = [i.id for i in menu.items]
    order = {
        "type": "object",
        "properties": {
            "thing": {"type": "string", "enum": things},
            "count": {"type": "integer"},
            "for": {"type": "array", "items": {"type": "string", "enum": guests}},
            "gone": {"type": "boolean"},
        },
        "required": ["thing", "count", "for", "gone"],
        "additionalProperties": False,
    }
    return {
        "order": {"type": "array", "items": order},
        "refused": {"type": "string", "enum": ["", *things]},
        "fixed": {"type": "boolean"},
        "total": {"type": "integer"},
    }


# ==== the table, in words ====


def _dishes(n: int) -> str:
    return "one more dish" if n == 1 else f"{n} more dishes"


def total(menu: Menu, more: list[dict[str, Any]] | None = None) -> int:
    """What everything comes to, with what a line orders (`_orders`)."""
    count = {o.thing: o.count for o in menu.ordered}
    for o in more or []:
        count[o["thing"]] = 0 if o.get("gone") else count.get(o["thing"], 0) + o["count"]
    return sum(item.price * count.get(item.id, 0) for item in menu.items)


def turn_parts(menu: Menu, m: Meeting) -> list[str]:
    items = "; ".join(f"{i.name} (`{i.id}`), {i.price} {menu.money}" for i in menu.items)
    parts = [f"On the menu: {items}."]
    parts.extend(f"{m.name} can't stand the {i.name}." for i in menu.items if i.hated)
    parts.extend(f"{m.name} loves the {i.name}." for i in menu.items if i.loved)
    if menu.ordered:
        said = ", ".join(f"{o.count} x {menu.name(o.thing)}" for o in menu.ordered)
        parts.append(
            f"Ordered so far (before their last line): {said}. That comes to {total(menu)} {menu.money}."
        )
    else:
        parts.append("Nothing had been ordered before their last line.")
    if menu.dishes:
        parts.append(f"Dishes on the table: {', '.join(menu.name(d) for d in menu.dishes)}.")
    if menu.billed:
        parts.append("They have asked for the check and paid, so nothing more can be ordered.")
        return parts
    if menu.slip:
        asked, brought = menu.name(menu.slip.asked), menu.name(menu.slip.brought)
        parts.append(
            f"The waiter made a mistake: the learner ordered the {asked}, and the {brought} came. Nobody "
            "has noticed, so say nothing of it unless the learner does. When they do, the waiter says sorry "
            "and changes it: set `fixed`. They may also keep it, which is fine, and `fixed` stays false."
        )
    parts.append(
        f"There's room on the table for {_dishes(menu.room)}."
        if menu.room
        else "There's no room on the table for another dish."
    )
    if m.here == "yes" and not menu.treated and menu.room:
        parts.append(
            f"Once, early on, {m.friend} suggests getting something to eat, and asks the learner what "
            f"{m.name} would like. If that has been said, don't say it again. It's for the learner to "
            f"remember, so never say what {m.name} loves or can't stand before they order."
        )
    return parts


def still_to_pay(menu: Menu | None, did: Any = None) -> bool:
    """Whether something has been ordered, with what a line orders, and not paid for."""
    return menu is not None and not menu.billed and total(menu, orders(did, menu)) > 0


# ==== what a line did ====


def orders(raw: Any, menu: Menu) -> list[dict[str, Any]]:
    """What a line adds to what has been ordered: only what's on the menu."""
    value = raw.get("order") if isinstance(raw, dict) else None
    out: list[dict[str, Any]] = []
    for o in value if isinstance(value, list) else []:
        item = menu.item(o.get("thing")) if isinstance(o, dict) else None
        if item is None:
            continue
        if o.get("gone") is True:
            if any(c.thing == item.id for c in menu.ordered):
                out.append({"thing": item.id, "count": 1, "for": [], "gone": True})
            continue
        count, who = o.get("count"), o.get("for")
        n = count if isinstance(count, int) and not isinstance(count, bool) else 1
        guests = [g for g in GUESTS if isinstance(who, list) and g in who]
        out.append({"thing": item.id, "count": min(max(n, 1), MAX_COUNT), "for": guests})
    return out


def _hated(order: list[dict[str, Any]], menu: Menu) -> Item | None:
    """What the person met can't stand, ordered for them or to share."""
    for o in order:
        item = menu.item(o["thing"])
        shared = not o["for"] and o["count"] > 1
        if item and item.hated and not o.get("gone") and ("stranger" in o["for"] or shared):
            return item
    return None


def _dish_count(order: list[dict[str, Any]], menu: Menu) -> int:
    """How many dishes an order puts on the table, less what it takes off."""
    dishes = [o for o in order if (i := menu.item(o["thing"])) and not i.drink]
    return sum(-1 if o.get("gone") else o["count"] for o in dishes)


def problem(raw: Any, menu: Menu, m: Meeting, who: str) -> str:
    """What a line says of the menu that can't be so, for it to be said again."""
    if not isinstance(raw, dict):
        return ""
    order, said = orders(raw, menu), raw.get("total")
    if item := _hated(order, menu):
        return (
            f"{m.name} can't stand the {item.name}, so it isn't ordered. {m.name} answers, not the waiter: "
            f'say so kindly, set `who` to "stranger" and `refused` to "{item.id}", and leave it out of '
            "`order`."
        )
    if raw.get("refused") and who != "stranger":
        return f"It's {m.name} who says they can't stand it: set `who` to \"stranger\"."
    if order and menu.billed:
        return "They have paid already. The waiter says kindly that the kitchen has closed, and nothing is ordered."
    if (order or said or raw.get("fixed") is True) and who != "waiter":
        return "It's the waiter who says that. Say the waiter's line, and set `who` to \"waiter\"."
    if _dish_count(order, menu) > menu.room:
        room = f"There's only room on the table for {_dishes(menu.room)}." if menu.room else ""
        return (
            f"{room or 'There is no room on the table for another dish.'} The waiter says so kindly, and "
            "`order` has only what fits."
        )
    if raw.get("fixed") is True and not menu.slip:
        return "What came is what they ordered. The waiter says kindly what it is, and `fixed` stays false."
    right = total(menu, order)
    if said and not right:
        return (
            "Nothing has been ordered, so there's nothing to pay. Say so, and leave `total` at 0."
        )
    if isinstance(said, int) and said and said != right:
        return (
            f"Everything comes to {right} {menu.money}, not {said}. Say it again with the right amount, in "
            "words."
        )
    return ""


def clean(raw: Any, menu: Menu, who: str) -> dict[str, Any]:
    """What a line did with the menu, as the app is sent it. There's always an `order`, which tells the
    app that this server knows the menu. An amount still wrong isn't sent as the check: the app would ask
    the learner to pick out another."""
    order: list[dict[str, Any]] = []
    out: dict[str, Any] = {"order": order}
    if not isinstance(raw, dict):
        return out
    if who == "stranger" and (item := menu.item(raw.get("refused"))) and item.hated:
        out["refused"] = item.id
    if who != "waiter" or menu.billed:
        return out
    room = menu.room
    for o in orders(raw, menu):
        item = menu.item(o["thing"])
        if item is None or _hated([o], menu):
            continue
        if not item.drink:
            left = room - (-1 if o.get("gone") else o["count"])
            if left < 0:
                continue
            room = left
        order.append(o)
    if raw.get("fixed") is True and menu.slip:
        out["fixed"] = True
    if (right := total(menu, order)) and raw.get("total") == right:
        out["bill"] = True
    return out
