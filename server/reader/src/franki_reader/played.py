"""What a role-play is, as the phone sends it with each turn (acting.py): where it has got to, and what there is to get done
or to put right. The phone works it out from the lines (src/reader/picture/play.ts)."""

from dataclasses import dataclass, field
from typing import Literal

MAX_FIXES = 3
NONE, SHOWN, TOLD = range(3)  # how much help a line has had: none; what's off; the right one
Part = Literal["there", "table"]
Heard = Literal["right", "almost", "hint", "other", "start"]


@dataclass(frozen=True)
class Fix:
    """One of the learner's lines to put right."""

    said: str
    right: str
    english: str  # what the right one says


@dataclass(frozen=True)
class Fixing:
    """Where going over them has got to."""

    fixes: tuple[Fix, ...]
    at: int = 0  # the one being put right
    help: int = NONE
    tries: int = 0  # at saying it back, once told


@dataclass(frozen=True)
class Play:
    title: str
    you: str
    who: str
    goals: tuple[str, ...]
    facts: tuple[str, ...] = ()
    part: Part = "there"
    done: tuple[int, ...] = ()  # the goals that got done, counted from 1
    fixing: Fixing = field(default_factory=lambda: Fixing(()))
    heard: Heard | None = None  # at the table: what the learner's last line did, once it's known
