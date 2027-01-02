"""What a drill with the tutor is, as the phone sends it with each turn (drilling.py): the round the learner is answering, and
the one after it. The phone works out both from the lines (src/reader/picture/drill.ts), since it has every round."""

from dataclasses import dataclass
from typing import Literal

from franki_reader.played import NONE

Kind = Literal["picture", "change", "join", "free"]
# What the learner's line did. "without": nothing is wrong with it, but what's being drilled isn't in it.
Heard = Literal["right", "almost", "without", "hint", "other", "start"]


@dataclass(frozen=True)
class Sentence:
    thai: str
    english: str


@dataclass(frozen=True)
class Round:
    id: int
    kind: Kind
    word: str  # what has to be in the answer: แล้ว, or ไม่...แล้ว with something between
    use: str  # which use of it, in English: "not anymore, as in ไม่ไปแล้ว"
    ask: Sentence
    answer: Sentence
    also: tuple[str, ...] = ()  # other ways to say it
    glosses: tuple[tuple[str, str], ...] = ()


@dataclass(frozen=True)
class Drill:
    title: str  # what's being drilled: แล้ว, or Counting things
    now: Round | None  # None before anything has been asked
    then: Round | None  # None when `now` is the last one
    help: int = NONE
    tries: int = 0  # at saying it back, once told
    fixed: Sentence | None = (
        None  # the learner's own sentence put right, which they say back instead
    )
    turn: int = 0  # how many rounds are done, for what she says when one is right
    heard: Heard | None = None  # what the learner's last line did, once it's known


def parts_of(word: str) -> list[str]:
    """What has to be there, in order: ไม่...แล้ว is two things with something between them."""
    return [p for part in word.replace("…", "...").split("...") if (p := "".join(part.split()))]


def has_word(line: str, word: str) -> bool:
    joined, at = "".join(line.split()), 0
    for part in parts_of(word):
        found = joined.find(part, at)
        if found < 0:
            return False
        at = found + len(part)
    return True
