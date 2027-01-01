"""The menu at the bar, as the app sends it (ordering.py): what's on it, what has been ordered and how
the table stands. The app makes the menu up and works all of it out from the lines
(src/reader/picture/orders.ts)."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Item:
    id: str
    name: str  # in English ("grilled fish")
    price: int
    drink: bool
    hated: bool = False  # the one thing the person met can't stand
    loved: bool = False


@dataclass(frozen=True)
class Count:
    thing: str
    count: int


@dataclass(frozen=True)
class Slip:
    """The waiter's mistake, while it's on the table."""

    asked: str
    brought: str


@dataclass(frozen=True)
class Menu:
    money: str
    items: tuple[Item, ...]
    room: int  # dishes there's still room for
    ordered: tuple[Count, ...] = ()  # everything to pay for
    dishes: tuple[str, ...] = ()  # on the table
    billed: bool = False
    treated: bool = False  # the learner has ordered for the person met with the friend there
    slip: Slip | None = None

    def item(self, thing: object) -> Item | None:
        return next((i for i in self.items if i.id == thing), None)

    def name(self, thing: str) -> str:
        item = self.item(thing)
        return item.name if item else ""
