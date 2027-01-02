"""What a lesson is, as the phone sends it with each turn (tutoring.py). The phone decides what comes next in one
(src/reader/picture/lesson.ts): here are only the step the learner has just answered, and the ones it can lead to."""

from dataclasses import dataclass, field
from typing import Literal

# What the tutor is doing: greeting them; asking about something new; saying a word they don't know yet, for them to say
# back; that word again with something else; picking between the words, which they can see; from memory; buying things;
# their own life; and saying goodbye.
Kind = Literal["hello", "try", "meet", "again", "pick", "memory", "buy", "yours", "bye"]
# How much help with the one being asked about: none; that something is off; where; two to pick from; the answer.
NONE, ALMOST, GAP, CHOICE, TOLD = range(5)

Heard = Literal[
    "right",  # every thing asked about
    "part",  # some of them, and nothing wrong
    "almost",  # one was counted, and not the way Thai does
    "an",  # one was counted with อัน, which works for any object
    "unsure",  # a word the phone may have misheard
    "uncounted",  # a thing was named and not counted
    "lost",  # they said that they don't know
    "hint",  # they asked for help
    "other",  # anything else
]


@dataclass(frozen=True)
class Counted:
    """Some of one thing, drawn on the pad."""

    thing: str
    name: str  # "mango"
    english: str  # "three mangoes"
    count: int
    word: str  # the classifier that goes with it


@dataclass(frozen=True)
class Moment:
    kind: Kind
    things: tuple[Counted, ...] = ()
    done: tuple[int, ...] = ()  # the ones already counted right
    target: int = -1  # the one the help is about
    help: int = NONE
    other: str = ""  # the other word to pick from, at CHOICE


@dataclass(frozen=True)
class Verdict:
    """What the learner's last line did with what was asked."""

    heard: Heard
    thing: int = -1  # the one that's off
    how: str = ""  # counting.How, for one that's off
    done: tuple[int, ...] = ()  # the ones counted right, in this line or before
    said: tuple[str, ...] = ()  # their own words, around what's off
    at: int = -1  # the one of those that may have been misheard
    miscounted: bool = False  # the right word with another number than is drawn
    plain: bool = False  # the line said nothing else


@dataclass(frozen=True)
class Lesson:
    topic: str  # in English: "counting things at the market"
    words: tuple[str, ...]  # what it teaches
    now: Moment
    # What comes next, by what was heard: "right", "lost", "hint", and for a thing that's off, which one and the ones counted
    # right by then: "almost:1/0", "an:0/".
    after: dict[str, Moment] = field(default_factory=dict)
    # The last lines couldn't be made out, or didn't say how many: another one like that is helped like "I don't know".
    stuck: bool = False
    met: bool = False  # the learner has had a lesson with this tutor before
    # With the feedback: the learner's lines the lesson itself put right, which aren't judged again.
    settled: tuple[int, ...] = ()
    heard: Verdict | None = None  # worked out on the server, for the line being answered
