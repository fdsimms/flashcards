"""The Situations with a picture: three games with the language's friend, telling them what is in one
(describing.py), saying where things go (moving.py) and finding what is different (differing.py), the
stalls to buy something at (selling.py), and someone to get to know at the bar (meeting.py), or to see
again there (regulars.py), a lesson with a tutor (tutoring.py), a role-play with her (acting.py) and a
drill (drilling.py)."""

from typing import Any

from franki_reader import (
    acting,
    describing,
    differing,
    drilling,
    meeting,
    moving,
    regulars,
    selling,
    tutoring,
)
from franki_reader.describing import Game, Picture, Rules

RULES: dict[Game, Rules] = {
    "tell": describing.RULES,
    "move": moving.RULES,
    "differ": differing.RULES,
    "shop": selling.RULES,
    "meet": meeting.RULES,  # with nobody in it, which a request can't be
    "lesson": tutoring.RULES,
    "play": acting.THERE,
    "drill": drilling.RULES,
}


def rules_of(picture: Picture) -> Rules:
    if (m := picture.meeting) is not None:
        if m.back is not None:
            return regulars.FRIEND_RULES if m.friend else regulars.RULES
        return meeting.FRIEND_RULES if m.friend else meeting.RULES
    if picture.play is not None:
        return acting.rules_of(picture.play)
    return RULES[picture.game]


def turn_schema(turn: dict[str, Any], picture: Picture) -> dict[str, Any]:
    """A turn's shape with what the line did in the picture."""
    rules = rules_of(picture)
    return {
        **turn,
        "properties": {**turn["properties"], rules.did: rules.did_schema(picture)},
        "required": [*turn["required"], rules.did],
    }


def shown_as(about: str, picture: Picture, to: str = "you", glass: str = "") -> str:
    """What goes after the learner's name on a line said with one thing picked (`Rules.shown`), or with
    the drink in somebody's `glass` (ordering.GUESTS)."""
    rules = rules_of(picture)
    name = rules.name_of(about, picture) if about else ""
    if name and glass and picture.meeting is not None:
        return meeting.glass_shown(name, glass, picture.meeting)
    return rules.shown.format(to=to, thing=name) if name else ""


def can_pick(about: str, picture: Picture) -> bool:
    """Whether it's something the learner can have picked in this picture."""
    if picture.meeting is not None:
        return bool(meeting.name_of(about, picture))
    if picture.lesson is not None or picture.play is not None or picture.drill is not None:
        return False
    if picture.stall is None:
        return describing.can_pick(about)
    return bool(selling.name_of(about, picture))
