"""Someone met at the bar, as the app sends them (meeting.py): who they are, and where things stand between
them and the learner. The app makes all of it up and works out
what has been said from the lines (src/reader/picture/meeting.ts)."""

from dataclasses import dataclass
from typing import Literal

from franki_reader.bar_menu import Menu

# What there is to find out about them.
Fact = Literal["name", "from", "work", "loves", "hates"]
FACTS: tuple[Fact, ...] = ("name", "from", "work", "loves", "hates")

# Whether the learner's friend is there: not yet (or never), just walked over, or talking with them.
Here = Literal["no", "now", "yes"]


@dataclass(frozen=True)
class Heard:
    """Something the person met understood about the learner."""

    about: str  # what it's about ("pet"), the same when it's put right later
    what: str  # in English ("a horse")


@dataclass(frozen=True)
class Told:
    """Something the learner has told the friend about them."""

    fact: Fact
    what: str  # as they said it, in English
    right: bool


@dataclass(frozen=True)
class Back:
    """They've met before (regulars.py), and the learner goes by how things were then."""

    was: dict[Fact, str]  # how it was last time, in English, for each fact that's different now
    remembered: tuple[Fact, ...] = ()  # what the learner has had right from memory


@dataclass(frozen=True)
class Meeting:
    name: str
    spelled: str  # the name in the language's own letters
    gender: str
    age: str  # "in her twenties"
    manner: str  # how they come across: "shy at first, and warmer once the talk gets going"
    looks: str  # as they're drawn: "long dark hair and a denim jacket"
    facts: dict[Fact, str]  # every one but the name, in English ("a nurse")
    friend: str  # the language's friend, who walks in; "" when nobody comes (meeting.py)
    friend_gender: str  # whose voice is then taken, whether they come or not
    friend_looks: str
    table: str  # what's to drink and to eat: "a beer in front of Ploy, and peanuts to share"
    shared: Fact  # the one that's true of the friend too
    known: tuple[Fact, ...] = ()  # what the learner has been told of them
    heard: tuple[Heard, ...] = ()
    here: Here = "no"
    told: tuple[Told, ...] = ()
    soon: bool = False  # the friend walks in after this line, whatever is still unknown
    menu: Menu | None = None  # what there is to order; None from an app older than the menu
    back: Back | None = None  # None for somebody new
