"""The Situations with a picture, each a game with the language's friend: telling them what is in one
(describing.py), saying where things go (moving.py) and finding what is different (differing.py)."""

from franki_reader import describing, differing, moving
from franki_reader.describing import Game, Picture, Rules

RULES: dict[Game, Rules] = {
    "tell": describing.RULES,
    "move": moving.RULES,
    "differ": differing.RULES,
}


def rules_of(picture: Picture) -> Rules:
    return RULES[picture.game]
