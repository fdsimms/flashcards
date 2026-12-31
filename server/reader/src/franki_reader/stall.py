"""What a stall has (selling.py), as the phone sends it with each turn: a new stall is only an entry in
the app (src/reader/picture/stalls.ts), so nothing here names one."""

from dataclasses import dataclass
from typing import Literal

Per = Literal["", "kilo", "bunch", "piece"]
Choice = Literal["", "yes", "no"]


@dataclass(frozen=True)
class Ware:
    id: str
    name: str  # what it is when it's pointed at: "red shirt"
    many: bool  # named in the plural
    sold: str  # what it is once it's bought: "shrimp noodles"
    word: str  # what its name means, when they ask what it's called: "shirt"
    price: int  # 0 for what comes with something else
    low: int  # what the seller comes down to when asked; 0 when they don't, or have already
    per: Per
    option: str  # what's asked about it before it's handed over: "chili"; "" for nothing
    handed: bool  # put on the counter for them, once nothing is left to ask
    facts: tuple[str, ...] = ()


@dataclass(frozen=True)
class Ordered:
    thing: str
    count: float  # 0 until they say
    option: Choice  # with its option or without; "" until they say


@dataclass(frozen=True)
class Handed:
    """What's on the counter, which can be the wrong way round (`option`)."""

    id: str
    thing: str
    option: Choice


@dataclass(frozen=True)
class Stall:
    place: str
    first: str
    courses: tuple[str, ...]
    rules: tuple[str, ...]
    money: str
    most: int
    wares: tuple[Ware, ...]
    order: tuple[Ordered, ...] = ()
    counter: tuple[Handed, ...] = ()

    def ware(self, id: str) -> Ware | None:
        return next((w for w in self.wares if w.id == id), None)
