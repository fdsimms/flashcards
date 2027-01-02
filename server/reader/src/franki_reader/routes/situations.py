"""Situations: a conversation with Claude in a scene (situations.py)."""

from dataclasses import replace
from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, StringConstraints, model_validator

from franki_reader import (
    acting,
    bar_menu,
    character_voices,
    corrections,
    describing,
    drilled,
    drilling,
    last_night,
    meeting,
    picture_games,
    played,
    situations,
    stall,
    store,
    strangers,
    trying,
    tutor_lesson,
    tutoring,
)
from franki_reader import clips as clips_module
from franki_reader.generator import Usage
from franki_reader.languages import Code
from franki_reader.reader import render_sentence
from franki_reader.register import Register
from franki_reader.routes.context import NO_CLAUDE, AppContext
from franki_reader.routes.views import instant
from franki_reader.speaker import Speaker, learner_of
from franki_reader.study_day import study_day_start
from franki_reader.suggestions import suggest


class SituationRoles(BaseModel):
    you: str = Field(min_length=1, max_length=80)
    them: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=80)
    gender: Literal["male", "female"]
    # The other person's age beside the learner's; empty when the scene doesn't say.
    age: Literal["", "older", "same", "younger"] = ""


class SituationLine(BaseModel):
    speaker: situations.Speaker
    text: str = Field(min_length=1, max_length=situations.MAX_LINE)
    # One of theirs that asked the learner to say the line before it again.
    repeat: bool = False
    # The thing in a picture the learner showed them or pointed at with it. One this server doesn't know
    # is left out.
    about: str = Field(default="", max_length=40)
    # At the bar, whose glass it was that they pointed at; `about` is the drink in it.
    glass: Literal["", "learner", "stranger", "friend"] = ""
    # One of theirs that the learner's friend said, at the bar, or the waiter.
    friend: bool = False
    waiter: bool = False
    # One of theirs that was typed, not said.
    typed: bool = False


class SituationFocus(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    lead: str = Field(default="", max_length=160)


Changed = Annotated[str, StringConstraints(max_length=situations.MAX_CHANGED)]


class SituationAgain(BaseModel):
    """A scene done again with the same person (its `roles`, sent from the first turn)."""

    # How it went last time, read on the first turn only.
    last: list[SituationLine] = Field(default_factory=list, max_length=situations.MAX_LINES)
    # What was different the times before, so it isn't used again.
    before: list[Changed] = Field(default_factory=list, max_length=situations.MAX_BEFORE)
    # What is different this time: the first turn's answer says, and every turn after sends it back.
    changed: Changed = ""

    def model(self) -> situations.Again:
        return situations.Again(
            tuple(situations.Line(ln.speaker, " ".join(ln.text.split())) for ln in self.last),
            tuple(b for b in (" ".join(b.split()) for b in self.before) if b),
            " ".join(self.changed.split()),
        )


class DrawnThing(BaseModel):
    """A thing in a picture, as the app drew it. One this server doesn't know is left out."""

    thing: str = Field(max_length=40)
    place: describing.Place = ""
    of: str = Field(default="", max_length=40)
    state: str = Field(default="", max_length=40)
    color: str = Field(default="", max_length=40)
    # Beside the friend's drawing until they're told where it goes.
    waiting: bool | None = None
    # What somebody has on, each with its color, or "" for one nobody has said.
    wear: (
        dict[
            Annotated[str, StringConstraints(max_length=40)],
            Annotated[str, StringConstraints(max_length=40)],
        ]
        | None
    ) = Field(default=None, max_length=len(describing.GARMENTS))


Fact = Annotated[str, StringConstraints(min_length=1, max_length=describing.MAX_FACT)]


class PictureSpot(BaseModel):
    """A place in a picture: on, under or in a thing."""

    place: describing.Place
    of: str = Field(max_length=40)


# What the app has drawn it can draw.
EVERYTHING = max(t.since for t in describing.THINGS.values())


def things_in(drawn: list[DrawnThing]) -> tuple[describing.Placed, ...]:
    things: tuple[describing.Placed, ...] = ()
    for d in drawn:
        wear = [{"thing": d.thing, "garment": g, "color": c} for g, c in (d.wear or {}).items()]
        for change in describing.clean_draw([d.model_dump(), *wear], things, EVERYTHING):
            things = describing.changed(things, change)
    waiting = {d.thing for d in drawn if d.waiting}
    return tuple(replace(p, waiting=p.thing in waiting and not p.place) for p in things)


Word = Annotated[str, StringConstraints(min_length=1, max_length=40)]


class StallWare(BaseModel):
    """Something on a stall (stall.py), all of it from the app."""

    id: Word
    name: Word
    many: bool = False
    sold: Word
    word: Word
    price: int = Field(default=0, ge=0, le=1_000_000)
    low: int = Field(default=0, ge=0, le=1_000_000)
    per: stall.Per = ""
    option: str = Field(default="", max_length=40)
    handed: bool = False
    facts: list[Fact] = Field(default_factory=list, max_length=10)


class StallOrder(BaseModel):
    thing: Word
    # How much of it, for what is sold by the kilo, the bunch or the piece; 0 until they say.
    count: float = Field(default=0, ge=0, le=1000)
    option: stall.Choice = ""


class StallHanded(BaseModel):
    id: Word
    thing: Word
    option: stall.Choice = ""


class SituationStall(BaseModel):
    """A stall and where things stand at it, before the seller's next line."""

    place: str = Field(min_length=1, max_length=80)
    first: Fact
    courses: list[Fact] = Field(default_factory=list, max_length=10)
    rules: list[Fact] = Field(default_factory=list, max_length=10)
    money: Word
    most: int = Field(ge=1, le=1000)
    wares: list[StallWare] = Field(min_length=1, max_length=describing.MAX_DRAWN)
    order: list[StallOrder] = Field(default_factory=list, max_length=describing.MAX_DRAWN)
    counter: list[StallHanded] = Field(default_factory=list, max_length=describing.MAX_DRAWN)

    def model(self) -> stall.Stall:
        return stall.Stall(
            self.place,
            self.first,
            tuple(self.courses),
            tuple(self.rules),
            self.money,
            self.most,
            tuple(
                stall.Ware(**{**w.model_dump(exclude={"facts"}), "facts": tuple(w.facts)})
                for w in self.wares
            ),
            tuple(stall.Ordered(**o.model_dump()) for o in self.order),
            tuple(stall.Handed(**h.model_dump()) for h in self.counter),
        )


class SituationHeard(BaseModel):
    about: str = Field(min_length=1, max_length=meeting.MAX_ABOUT)
    what: Word


class SituationTold(BaseModel):
    fact: strangers.Fact
    what: Word
    right: bool


class SituationWas(BaseModel):
    """How one of them was the last time the learner talked with this person."""

    fact: Literal["work", "loves", "hates"]
    what: Word


class SituationBack(BaseModel):
    """What's different about someone the learner has met before (regulars.py)."""

    was: list[SituationWas] = Field(min_length=1, max_length=3)
    remembered: list[strangers.Fact] = Field(default_factory=list, max_length=len(strangers.FACTS))

    def model(self) -> strangers.Back:
        return strangers.Back({w.fact: w.what for w in self.was}, tuple(self.remembered))


class SituationMenuItem(BaseModel):
    id: str = Field(min_length=1, max_length=40)
    name: Word
    price: int = Field(ge=1)
    drink: bool
    hated: bool = False
    loved: bool = False


class SituationMenuCount(BaseModel):
    thing: str = Field(max_length=40)
    count: int = Field(ge=1)


class SituationMenuSlip(BaseModel):
    asked: str = Field(max_length=40)
    brought: str = Field(max_length=40)


class SituationMenu(BaseModel):
    """What there is to order at the bar (bar_menu.py), and how the table stands before the next line."""

    money: Word
    items: list[SituationMenuItem] = Field(min_length=1, max_length=describing.MAX_DRAWN)
    room: int = Field(ge=0)
    ordered: list[SituationMenuCount] = Field(default_factory=list, max_length=describing.MAX_DRAWN)
    dishes: list[Annotated[str, StringConstraints(max_length=40)]] = Field(
        default_factory=list, max_length=describing.MAX_DRAWN
    )
    billed: bool = False
    # Only from an app from before 2 January 2027 (meeting.FRIEND).
    treated: bool | None = None
    slip: SituationMenuSlip | None = None

    @model_validator(mode="after")
    def is_of_the_menu(self) -> "SituationMenu":
        things = [*(o.thing for o in self.ordered), *self.dishes]
        if self.slip:
            things.extend((self.slip.asked, self.slip.brought))
        if missing := set(things) - {i.id for i in self.items}:
            raise ValueError(f"not on the menu: {', '.join(sorted(missing))}")
        return self

    def model(self) -> bar_menu.Menu:
        return bar_menu.Menu(
            self.money,
            tuple(bar_menu.Item(**i.model_dump()) for i in self.items),
            self.room,
            tuple(bar_menu.Count(**o.model_dump()) for o in self.ordered),
            tuple(self.dishes),
            self.billed,
            bool(self.treated),
            bar_menu.Slip(**self.slip.model_dump()) if self.slip else None,
        )


class SituationMeeting(BaseModel):
    """Someone at the bar (strangers.py), all of it from the app, and where things stand before the next
    line."""

    name: Word
    spelled: Word
    gender: Literal["male", "female"]
    age: str = Field(min_length=1, max_length=40)
    manner: Fact
    looks: Fact
    home: Word
    work: Word
    loves: Word
    hates: Word
    # The language's friend's, whose voice is then taken.
    friend_gender: Literal["male", "female"]
    table: Fact
    known: list[strangers.Fact] = Field(default_factory=list, max_length=len(strangers.FACTS))
    heard: list[SituationHeard] = Field(default_factory=list, max_length=describing.MAX_FACTS)
    # Left out by an app older than the menu, and then nobody orders.
    menu: SituationMenu | None = None
    # Left out for somebody new.
    back: SituationBack | None = None
    # The friend, who walks in with an app from before 2 January 2027 (meeting.FRIEND). Left out, nobody comes.
    friend: Word | None = None
    friend_looks: Fact | None = None
    shared: Literal["loves", "hates"] | None = None
    here: strangers.Here | None = None
    told: list[SituationTold] = Field(default_factory=list, max_length=len(strangers.FACTS))
    soon: bool | None = None

    @model_validator(mode="after")
    def has_who_is_there(self) -> "SituationMeeting":
        if self.here not in (None, "no") and not self.friend:
            raise ValueError("a friend who is there needs a name")
        return self

    def model(self) -> strangers.Meeting:
        return strangers.Meeting(
            self.name,
            self.spelled,
            self.gender,
            self.age,
            self.manner,
            self.looks,
            {"from": self.home, "work": self.work, "loves": self.loves, "hates": self.hates},
            self.friend or "",
            self.friend_gender,
            self.friend_looks or "",
            self.table,
            self.shared or "loves",
            tuple(self.known),
            tuple(strangers.Heard(**h.model_dump()) for h in self.heard),
            self.here or "no",
            tuple(strangers.Told(**t.model_dump()) for t in self.told),
            bool(self.soon),
            self.menu.model() if self.menu else None,
            self.back.model() if self.back else None,
        )


class SituationCounted(BaseModel):
    """Some of one thing on a lesson's notepad (tutor_lesson.Counted)."""

    thing: Word
    name: Word
    english: str = Field(min_length=1, max_length=80)
    count: int = Field(ge=1, le=10)
    word: Word

    def model(self) -> tutor_lesson.Counted:
        return tutor_lesson.Counted(**self.model_dump())


class SituationMoment(BaseModel):
    """A step of a lesson: what the tutor asks about, and how much she helps with it (tutor_lesson.Moment)."""

    kind: tutor_lesson.Kind
    things: list[SituationCounted] = Field(default_factory=list, max_length=4)
    done: list[int] = Field(default_factory=list, max_length=4)
    target: int = Field(default=-1, ge=-1, le=3)
    help: int = Field(default=0, ge=0, le=tutor_lesson.TOLD)
    other: str = Field(default="", max_length=40)

    @model_validator(mode="after")
    def is_about_its_things(self) -> "SituationMoment":
        if any(not 0 <= i < len(self.things) for i in self.done) or self.target >= len(self.things):
            raise ValueError("a step is about the things in it")
        if self.help and self.target < 0:
            raise ValueError("help is with one of the things")
        if self.help == tutor_lesson.CHOICE and not self.other:
            raise ValueError("a choice needs another word")
        return self

    def model(self) -> tutor_lesson.Moment:
        return tutor_lesson.Moment(
            self.kind,
            tuple(t.model() for t in self.things),
            tuple(self.done),
            self.target,
            self.help,
            self.other,
        )


class SituationLesson(BaseModel):
    """A lesson with a tutor (tutoring.py): the step the learner is answering, and what each answer leads to."""

    topic: Fact
    words: list[Word] = Field(min_length=1, max_length=4)
    now: SituationMoment
    after: dict[Annotated[str, StringConstraints(max_length=20)], SituationMoment] = Field(
        default_factory=dict, max_length=16
    )
    stuck: bool = False
    met: bool = False
    # With the feedback: the lines of the learner's that were put right in the lesson.
    settled: list[int] = Field(default_factory=list, max_length=tutoring.MAX_LINES)

    def model(self) -> tutor_lesson.Lesson:
        return tutor_lesson.Lesson(
            self.topic,
            tuple(self.words),
            self.now.model(),
            {k: m.model() for k, m in self.after.items()},
            self.stuck,
            self.met,
            tuple(self.settled),
        )


PlayLine = Annotated[str, StringConstraints(min_length=1, max_length=situations.MAX_LINE)]
Goal = Annotated[str, StringConstraints(min_length=1, max_length=80)]


class SituationFix(BaseModel):
    """One of the learner's lines the tutor has them put right (played.Fix)."""

    said: PlayLine
    right: PlayLine
    english: str = Field(default="", max_length=situations.MAX_LINE)

    def model(self) -> played.Fix:
        return played.Fix(**{k: " ".join(v.split()) for k, v in self.model_dump().items()})


class SituationPlay(BaseModel):
    """A role-play with the tutor (acting.py), all of it from the app, as role_play.py wrote it: the place, what there is to
    get done and has been, and back at her table, the lines being put right."""

    title: Word
    you: str = Field(min_length=1, max_length=80)
    who: str = Field(min_length=1, max_length=80)
    goals: list[Goal] = Field(min_length=1, max_length=5)
    facts: list[Fact] = Field(default_factory=list, max_length=10)
    part: played.Part
    # The goals that got done, counted from 1.
    done: list[int] = Field(default_factory=list, max_length=5)
    fixes: list[SituationFix] = Field(default_factory=list, max_length=played.MAX_FIXES)
    # Which of `fixes` is being put right, how much help it has had, and how often it's been said back once told.
    at: int = Field(default=0, ge=0, le=played.MAX_FIXES)
    help: int = Field(default=played.NONE, ge=0, le=played.TOLD)
    tries: int = Field(default=0, ge=0, le=10)

    def model(self) -> played.Play:
        return played.Play(
            self.title,
            self.you,
            self.who,
            tuple(self.goals),
            tuple(self.facts),
            self.part,
            tuple(self.done),
            played.Fixing(
                tuple(f.model() for f in self.fixes),
                min(self.at, len(self.fixes)),
                self.help,
                self.tries,
            ),
        )


class DrillSentence(BaseModel):
    thai: PlayLine
    english: str = Field(max_length=situations.MAX_LINE)

    def model(self) -> drilled.Sentence:
        return drilled.Sentence(" ".join(self.thai.split()), " ".join(self.english.split()))


class DrillTurnRound(BaseModel):
    """One round of a drill, as tutor_drill.py wrote it, with the use it's for in `word` and `use`."""

    id: int = Field(ge=0, le=5000)
    kind: drilled.Kind
    word: Word
    use: str = Field(min_length=1, max_length=400)
    ask: DrillSentence
    answer: DrillSentence
    also: list[PlayLine] = Field(default_factory=list, max_length=10)
    # As long as the writer allows (`clean_round`).
    glosses: dict[Word, Annotated[str, StringConstraints(min_length=1, max_length=60)]] = Field(
        default_factory=dict, max_length=40
    )

    def model(self) -> drilled.Round:
        return drilled.Round(
            self.id,
            self.kind,
            self.word,
            self.use,
            self.ask.model(),
            self.answer.model(),
            tuple(self.also),
            tuple(self.glosses.items()),
        )


class SituationDrill(BaseModel):
    """A drill with the tutor (drilling.py): the round being answered (none before the first), the one after it (none after
    the last), and how much help this one has had."""

    title: Word
    now: DrillTurnRound | None = None
    then: DrillTurnRound | None = None
    help: int = Field(default=played.NONE, ge=0, le=played.TOLD)
    tries: int = Field(default=0, ge=0, le=10)
    # The learner's own sentence put right, which they're saying back.
    fixed: DrillSentence | None = None
    turn: int = Field(default=0, ge=0, le=5000)

    @model_validator(mode="after")
    def has_a_round(self) -> "SituationDrill":
        if self.now is None and self.then is None:
            raise ValueError("a drill needs a round")
        return self

    def model(self) -> drilled.Drill:
        return drilled.Drill(
            self.title,
            self.now.model() if self.now else None,
            self.then.model() if self.then else None,
            self.help,
            self.tries,
            self.fixed.model() if self.fixed else None,
            self.turn,
        )


class SituationPicture(BaseModel):
    """A game with a picture (picture_games.py). A turn says only what the friend may know: of a picture
    being described, how many things it has to tell about and how many have been (`told`), what the
    friend has drawn, and which of that has a color still to tell (`uncolored`); of a room being
    moved into, all of it, and what is still to be carried in; to spot the difference, the friend's
    own picture and what has been found; at a stall, all of it (`stall`), as at the bar (`meeting`);
    in a lesson, the step it's at (`lesson`); in a role-play, the place and where it has got to (`play`); in a drill, the round being answered (`drill`). The feedback adds `shows`, what the picture shows, and
    `off`, what the learner could have said."""

    game: describing.Game = "tell"
    things: int = Field(ge=1, le=describing.MAX_DRAWN)
    # The same picture told again from the start, after its feedback.
    again: bool = False
    drawing: list[DrawnThing] = Field(default_factory=list, max_length=describing.MAX_DRAWN)
    shows: list[Fact] = Field(default_factory=list, max_length=describing.MAX_FACTS)
    off: list[Fact] = Field(default_factory=list, max_length=describing.MAX_FACTS)
    # Moving day: what isn't in the room yet; the places with no room for some of that; and whether
    # the cat is asleep somewhere it hasn't been seen.
    carrying: list[DrawnThing] = Field(default_factory=list, max_length=describing.MAX_DRAWN)
    full: list[PictureSpot] = Field(default_factory=list, max_length=describing.MAX_DRAWN)
    cat: bool = False
    # Spot the difference: what the learner has found.
    found: list[Annotated[str, StringConstraints(max_length=40)]] = Field(
        default_factory=list, max_length=describing.MAX_DRAWN
    )
    stall: SituationStall | None = None
    meeting: SituationMeeting | None = None
    # Describing one; an app from before these leaves them out.
    told: int | None = Field(default=None, ge=0, le=describing.MAX_DRAWN)
    uncolored: list[Annotated[str, StringConstraints(max_length=40)]] | None = Field(
        default=None, max_length=describing.MAX_DRAWN
    )
    # Which drawings the app has (things.ts, `DRAWS`), and who in the friend's has something on still to tell.
    draws: int | None = Field(default=None, ge=1, le=1000)
    undressed: list[Annotated[str, StringConstraints(max_length=40)]] = Field(
        default_factory=list, max_length=describing.MAX_DRAWN
    )
    # It's somewhere outside, and the friend hasn't been told where, or what the weather's like.
    unplaced: bool = False
    weather: bool = False
    lesson: SituationLesson | None = None
    play: SituationPlay | None = None
    drill: SituationDrill | None = None

    @model_validator(mode="after")
    def has_its_own(self) -> "SituationPicture":
        if (self.game == "shop") != (self.stall is not None):
            raise ValueError("a stall goes with the game at one, and with no other")
        if (self.game == "meet") != (self.meeting is not None):
            raise ValueError("someone to meet goes with the game at the bar, and with no other")
        if (self.game == "lesson") != (self.lesson is not None):
            raise ValueError("a lesson goes with a tutor, and with no other game")
        if (self.game == "play") != (self.play is not None):
            raise ValueError("a role-play goes with its own game, and with no other")
        if (self.game == "drill") != (self.drill is not None):
            raise ValueError("a drill goes with its own game, and with no other")
        return self

    def model(self) -> describing.Picture:
        return describing.Picture(
            self.things,
            things_in(self.drawing),
            tuple(self.shows),
            tuple(self.off),
            self.again,
            self.game,
            things_in(self.carrying),
            tuple((s.place, s.of) for s in self.full if s.place and s.of in describing.THINGS),
            self.cat,
            tuple(t for t in self.found if t in describing.THINGS),
            self.stall.model() if self.stall else None,
            self.meeting.model() if self.meeting else None,
            self.told,
            None
            if self.uncolored is None
            else tuple(t for t in self.uncolored if t in describing.THINGS),
            self.lesson.model() if self.lesson else None,
            self.play.model() if self.play else None,
            self.draws or 1,
            tuple(t for t in self.undressed if t in describing.THINGS),
            self.drill.model() if self.drill else None,
            self.unplaced,
            self.weather,
        )


class SituationLastNight(BaseModel):
    """The evening at the bar a Just talk call is about, or the lesson or role-play (last_night.py), in English."""

    # They had met the person before that night.
    again: bool
    facts: list[Fact] = Field(min_length=1, max_length=len(strangers.FACTS) + 1)
    missing: list[Fact] = Field(default_factory=list, max_length=len(strangers.FACTS))
    shared: Fact | None = None
    lesson: bool | None = None
    acted: bool | None = None

    def model(self) -> last_night.LastNight:
        return last_night.LastNight(
            self.again,
            tuple(self.facts),
            tuple(self.missing),
            self.shared or "",
            bool(self.lesson),
            bool(self.acted),
        )


class SituationMissing(BaseModel):
    word: str = Field(min_length=1, max_length=situations.MAX_REHEARSAL_WORD)
    english: str = Field(min_length=1, max_length=situations.MAX_REHEARSAL_WORD)

    def model(self) -> trying.Missing:
        return trying.Missing(" ".join(self.word.split()), " ".join(self.english.split()))


class SituationIn(BaseModel):
    language: Code
    scene: str = Field(min_length=1, max_length=200)
    focus: SituationFocus | None = None
    # Words from a cram being rehearsed, each "word (meaning)", for the other person to work in.
    words: list[str] = Field(default_factory=list, max_length=situations.MAX_REHEARSAL_WORDS)
    # What the learner prepared for a cram's lesson (its talking points), each a short labeled line
    # ("You ask: ...", "They may ask you: ...", "Your story: ..."), for the other person to steer by.
    prepared: list[str] = Field(default_factory=list, max_length=situations.MAX_PREPARED)
    roles: SituationRoles | None = None
    # `situations.MAX_LINES` at most, except at the bar and in a lesson.
    lines: list[SituationLine] = Field(default_factory=list, max_length=meeting.MAX_LINES)
    # Whether to record their next line with Azure. The app turns it off when it reads their lines
    # with the phone's own voices (Settings, Reading and listening), so nothing is recorded or billed.
    speak: bool = True
    # How casual or formal the other person's lines are; the Settings default when left out.
    # Named `register_level` because a pydantic model has a `register` of its own (ABCMeta's).
    register_level: Register | None = Field(default=None, alias="register")
    # "tutor": the other person is the one the learner is talking with about the scene (the name is the API's,
    # from when a cram was for a tutor lesson); "friend": Just talk, a friend catching up with the
    # learner, no scene, its `roles` set by the app from the first turn; left out, whoever the scene calls for.
    partner: Literal["tutor", "friend"] | None = None
    # Just talk: what the friend remembers about the learner from earlier conversations, kept on the
    # phone and sent with every turn. Ignored for any other partner.
    memory: list[
        Annotated[str, StringConstraints(min_length=1, max_length=situations.MAX_MEMORY_LINE)]
    ] = Field(default_factory=list, max_length=situations.MAX_MEMORY)
    # Just talk: whether the feedback also says what to remember from this conversation.
    remember: bool = False
    # Just talk: the evening the learner is calling to tell their friend about. Ignored for any other partner.
    last_night: SituationLastNight | None = None
    # What was corrected before and is brought back in this conversation: ids from /api/corrections,
    # as the app showed them before it. One that isn't there any more is left out.
    earlier: list[int] = Field(default_factory=list, max_length=corrections.MAX_EARLIER)
    # A word the learner didn't know how to say last time, to use in this one. Each turn says which of these
    # the learner's line has just said right (`used`, `used_word`).
    missing: SituationMissing | None = None
    # With the feedback: which of `earlier` the learner looked up during the conversation, and which the
    # app has checked off as said.
    looked_up: list[int] = Field(default_factory=list, max_length=corrections.MAX_EARLIER)
    checked_off: list[int] = Field(default_factory=list, max_length=corrections.MAX_EARLIER)
    # With the feedback: it was asked for partway, and the conversation goes on from the same place after it.
    partway: bool = False
    # Thai only: the learner's polite ending, khrap (a man's) or kha (a woman's), the same choice
    # audio lessons use. The learner's own lines are judged and corrected as that speaker's.
    particle: Literal["khrap", "kha"] | None = None
    # Speaking about yourself (speaker.py): the learner's own forms, in every language. Left out,
    # not chosen yet, and an older app sends only `particle`.
    speaker: Speaker | None = None
    # The scene is one done before, with the same person and one thing different. Ignored for a
    # friend or a rehearsal with the person the learner is talking with, which have no scene to change.
    again: SituationAgain | None = None
    # What `/api/situations/setup` told a learner who speaks first, sent back with every turn.
    opening: str = Field(default="", max_length=situations.MAX_OPENING)
    # The learner went on with a conversation after feedback on it, from where they were or from a point
    # they went back to: their lines before this one were checked then, so the feedback leaves them out.
    check_from: int = Field(default=0, ge=0, le=meeting.MAX_LINES)
    # A game with a picture and the language's friend, or a stall's seller, whose `roles` the app sets from
    # the first turn. Each turn's answer says what their line changes or tells of the picture (`draw`, or at
    # a stall, the bar or a lesson `did`), and which game it was (`game`), which a server that doesn't know the game leaves out.
    picture: SituationPicture | None = None

    @model_validator(mode="after")
    def is_not_too_long(self) -> "SituationIn":
        long = self.picture is not None and (
            self.picture.meeting is not None or self.picture.lesson is not None
        )
        if len(self.lines) > situations.MAX_LINES and not long:
            raise ValueError(f"at most {situations.MAX_LINES} lines")
        return self

    def conversation(self, default: Register) -> situations.Conversation:
        roles = situations.Roles(**self.roles.model_dump()) if self.roles else None
        picture = self.picture.model() if self.picture else None
        lines = tuple(
            situations.Line(
                ln.speaker,
                " ".join(ln.text.split()),
                ln.repeat and ln.speaker == "them",
                ln.about
                if (
                    picked := ln.speaker == "you"
                    and picture is not None
                    and picture_games.can_pick(ln.about, picture)
                )
                else "",
                ln.friend and ln.speaker == "them",
                ln.waiter and ln.speaker == "them" and picture is not None,
                ln.glass if picked else "",
                ln.typed and ln.speaker == "you",
            )
            for ln in self.lines
        )
        focus = (
            situations.Focus(" ".join(self.focus.title.split()), " ".join(self.focus.lead.split()))
            if self.focus and self.focus.title.strip()
            else None
        )
        words = tuple(
            w
            for w in (" ".join(w.split())[: situations.MAX_REHEARSAL_WORD] for w in self.words)
            if w
        )
        prepared = tuple(
            p
            for p in (" ".join(p.split())[: situations.MAX_PREPARED_LINE] for p in self.prepared)
            if p
        )
        friend = self.partner == "friend"
        memory = tuple(" ".join(m.split()) for m in self.memory) if friend else ()
        return situations.Conversation(
            self.language,
            self.scene.strip(),
            roles,
            lines,
            focus,
            words,
            self.register_level or default,
            learner_of(self.language, self.speaker, self.particle),
            self.partner == "tutor",
            prepared,
            friend,
            tuple(m for m in memory if m),
            friend and self.remember,
            self.last_night.model() if friend and self.last_night else None,
            missing=self.missing.model() if self.missing else None,
            again=self.again.model()
            if self.again and self.partner is None and not self.picture
            else None,
            opening=" ".join(self.opening.split()),
            check_from=self.check_from,
            picture=picture if self.partner is None else None,
        )


class SceneOut(BaseModel):
    name: str
    # Comes up on a trip there, rather than in everyday life at home.
    trip: bool


class ScenesOut(BaseModel):
    scenes: list[SceneOut]


class SetupOut(BaseModel):
    roles: SituationRoles
    # Where the learner is and why, in English: what they are told before saying the first line.
    opening: str


class CorrectionOut(BaseModel):
    id: int
    source: corrections.Source
    # The kind of mistake it was, as the Mistakes page names it.
    name: str
    written: str
    corrected: str
    note: str
    at: str
    # How many of its kind were made in the last 60 days, itself included.
    times: int = 1
    # On how many days it's been said right since. One that has been is to be said from memory, so the
    # app doesn't show it before the conversation.
    right: int = 0
    # The case its ending should have had, for the miss it was in Which case; None for any other kind.
    case: str | None = None
    # What `corrected` says, shown by itself while the learner tries to say it.
    english: str = ""


class CorrectionsOut(BaseModel):
    corrections: list[CorrectionOut]


class WentOut(BaseModel):
    """How one brought back went, and where it is now (corrections.Went)."""

    id: int
    outcome: corrections.Outcome
    # On how many days it's been said right, of the `of` that fix it.
    right: int
    of: int = corrections.TIMES_RIGHT
    # In how many days it comes back: 0 for the next conversation; None when it's fixed, or when
    # others go first.
    days: int | None
    # For one missed again, the correction of the line that shows it.
    by: int | None = None
    # Said right after looking up how it's said, which doesn't count as a day.
    looked_up: bool = False


class NotMistakeIn(BaseModel):
    # False takes it back.
    dismissed: bool


class NotMistakeOut(BaseModel):
    # The ones it had started over, which were said right after all (or start over again).
    earlier: list[WentOut]


class ToTeachOut(BaseModel):
    language: Code
    # A grammar point's id, or "case" for an ending, named in `case`.
    kind: str
    case: str
    written: str
    corrected: str
    at: str


class ToTeachListOut(BaseModel):
    points: list[ToTeachOut]


class SlowClipIn(BaseModel):
    language: Code
    # The turn's `voice`, or from an older app, or for a line from one, the speaker's gender.
    gender: str = Field(min_length=1, max_length=80)
    line: str = Field(min_length=1, max_length=situations.MAX_LINE)


def went_out(went: corrections.Went) -> WentOut:
    return WentOut(
        id=went.id,
        outcome=went.outcome,
        right=went.right,
        days=went.days,
        by=went.by,
        looked_up=went.looked_up,
    )


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine
    play = ctx.play
    give_feedback = ctx.give_feedback
    set_up = ctx.set_up
    clips = ctx.clips
    keep_failed_cost = ctx.keep_failed_cost

    @routes.get("/api/situations/scenes", dependencies=authed)
    async def situation_scenes(language: Code) -> list[str]:
        """The scenes by name, for an app older than `scene-list`."""
        _, lexicon = engine.snapshot(language)
        return [s.name for s in suggest(lexicon, set(), language)]

    @routes.get("/api/situations/scene-list", dependencies=authed, response_model=ScenesOut)
    async def situation_scene_list(language: Code) -> ScenesOut:
        """Every scene to pick from, best fit to the deck first (Thai), each marked if it's a trip's."""
        _, lexicon = engine.snapshot(language)
        return ScenesOut(
            scenes=[SceneOut(name=s.name, trip=s.trip) for s in suggest(lexicon, set(), language)]
        )

    async def speak_clip(
        language: Code, slot: str, line: str, slow: bool = False, voice: str | None = None
    ) -> tuple[str | None, int]:
        return await clips_module.speak_clip(engine, clips, language, slot, line, slow, voice)

    def conversation_of(body: SituationIn) -> situations.Conversation:
        conversation = body.conversation(store.load_settings(engine.conn).register)
        earlier = corrections.by_ids(engine.conn, body.language, body.earlier)
        return replace(conversation, earlier=earlier)

    async def sort_mistakes(language: Code) -> None:
        def cost(used: Usage) -> None:
            store.save_call_cost(
                engine.conn, "situations", language, engine.clock(), used.cost_usd()
            )

        await ctx.sorter.sort(engine.conn, language, cost)

    @routes.get("/api/corrections", dependencies=authed, response_model=CorrectionsOut)
    async def corrections_to_say(language: Code, background: BackgroundTasks) -> CorrectionsOut:
        """What the next conversation brings back, in the order to take it: lines corrected in Situations,
        Sentences, One-minute talk and Replying cards and not said right since, then those said right
        that are to be said again (corrections.to_bring_back). One that Claude hasn't yet been asked
        about, or whose English isn't known (worth.py), waits for the next time, and is asked about after this answer."""
        background.add_task(sort_mistakes, language)
        return CorrectionsOut(
            corrections=[
                CorrectionOut(
                    id=c.id,
                    source=c.source,
                    name=c.name,
                    written=c.written,
                    corrected=c.corrected,
                    note=c.note,
                    at=instant(c.at),
                    times=c.times,
                    right=c.right,
                    case=c.case,
                    english=c.english,
                )
                for c in corrections.to_bring_back(
                    engine.conn, language, engine.clock(), sorted_only=ctx.sorter.on
                )
            ]
        )

    def day_start(at: datetime) -> datetime:
        return study_day_start(at, engine.rollover(), engine.zone)

    @routes.post(
        "/api/corrections/{correction_id}/dismissed",
        dependencies=authed,
        response_model=NotMistakeOut,
    )
    async def not_a_mistake(correction_id: int, body: NotMistakeIn) -> NotMistakeOut:
        """Marks a correction as no mistake, or takes that back: a dismissed one is never counted or
        brought back. Asking twice is the same as once. Never grades a card."""
        went = (
            corrections.dismiss(engine.conn, correction_id, engine.clock(), day_start)
            if body.dismissed
            else corrections.undismiss(engine.conn, correction_id)
        )
        if went is None:
            raise HTTPException(404, "That correction isn't on your server anymore.")
        return NotMistakeOut(earlier=[went_out(w) for w in went])

    @routes.get("/api/corrections/points", dependencies=authed, response_model=ToTeachListOut)
    async def corrections_to_teach() -> ToTeachListOut:
        """The newest mistake on each grammar point and case ending in the last 60 days, in every language, newest
        first: the app starts the lesson of one whose card hasn't started next. Reads only."""
        return ToTeachListOut(
            points=[
                ToTeachOut(
                    language=t.language,
                    kind=t.kind,
                    case=t.case,
                    written=t.written,
                    corrected=t.corrected,
                    at=instant(t.at),
                )
                for t in corrections.to_teach(engine.conn, engine.clock())
            ]
        )

    @routes.post("/api/situations/setup", dependencies=authed, response_model=SetupOut)
    async def situation_setup(body: SituationIn) -> dict[str, Any]:
        """Who is who and why the learner is there, before a scene the learner starts. Just talk and a
        scene done again have their `roles` already, so the app doesn't ask."""
        if set_up is None:
            raise HTTPException(503, NO_CLAUDE.replace("check your writing", "play a situation"))
        try:
            setup, used = await situations.set_up(set_up, conversation_of(body))
        except situations.SituationFailed as e:
            keep_failed_cost("situations", body.language, e.usage)
            raise HTTPException(503, str(e)) from e
        store.save_call_cost(
            engine.conn, "situations", body.language, engine.clock(), used.cost_usd()
        )
        return setup

    @routes.post("/api/situations/turn", dependencies=authed)
    async def situation_turn(body: SituationIn) -> dict[str, Any]:
        """Never writes to Anki or grades a card: it only reads the snapshot of the deck."""
        if play is None:
            raise HTTPException(503, NO_CLAUDE.replace("check your writing", "play a situation"))
        conversation = conversation_of(body)
        if conversation.lines and conversation.roles is None:
            raise HTTPException(422, "A conversation under way needs its `roles`.")
        if conversation.friend and conversation.roles is None:
            raise HTTPException(422, "Just talk needs its `roles`: the friend's name and gender.")
        if conversation.again is not None and conversation.roles is None:
            raise HTTPException(422, "A scene done again needs its `roles`: the same person.")
        if conversation.picture is not None and conversation.roles is None:
            raise HTTPException(422, "A picture needs its `roles`: the friend's name and gender.")
        there = conversation.picture.meeting if conversation.picture else None
        walks_in = there is not None and there.here == "now"  # and speaks first
        if conversation.lines and conversation.lines[-1].speaker != "you" and not walks_in:
            raise HTTPException(422, "It's the learner's turn: the last line should be theirs.")
        language = body.language
        # Words due today and not yet reviewed count as unknown, as when a text is written.
        entries, writing = engine.writing_lexicon(language)
        try:
            line, unknown, used = await situations.next_line(play, entries, conversation, writing)
        except situations.SituationFailed as e:
            keep_failed_cost("situations", language, e.usage)
            raise HTTPException(503, str(e)) from e
        roles = line.get("roles") or (body.roles.model_dump() if body.roles else None)
        slot = situations.voice_in(conversation, line.get("did"))
        voice = character_voices.voice_of_line(
            conversation, roles, line.get("did"), engine.voices_for(language)
        )
        audio, chars = (
            await speak_clip(
                language,
                slot or (roles["gender"] if roles else "male"),
                line["line"],
                voice=voice,
            )
            if body.speak
            else (None, 0)
        )
        store.save_call_cost(
            engine.conn, "situations", language, engine.clock(), used.cost_usd(), chars
        )
        snapshot, lexicon = engine.snapshot(language)
        translits = {e.text: e.translit for e in snapshot if e.translit}
        meanings = {**engine.meanings(language), **line["glosses"]}
        out: dict[str, Any] = {
            "line": line["line"],
            "english": line["english"],
            "words": render_sentence(
                line["line"],
                lexicon,
                meanings,
                translits,
                engine.ai_ipa(language),
                people=line["names"],
            ),
            "unknown": unknown,
            "done": line["done"],
            "repeat": line["repeat"],
            "audio": audio,
        }
        if "roles" in line:
            out["roles"] = line["roles"]
        if "your_line" in line:
            out["your_line"] = line["your_line"]
        if situations.chooses_change(conversation) and "changed" in line:
            out["changed"] = line["changed"]
        if conversation.picture is not None:
            did = picture_games.rules_of(conversation.picture).did
            out |= {did: line[did], "game": conversation.picture.game}
            if pad := acting.on_pad(conversation.picture, line[did]) or drilling.on_pad(
                conversation.picture, line[did]
            ):
                out["pad"] = render_sentence(
                    pad, lexicon, meanings, translits, engine.ai_ipa(language)
                )
        out["voice"] = voice  # for hearing it slowly
        if situations.is_trying(conversation):
            out["used"], out["used_word"] = line["used"]
        return out

    @routes.post("/api/situations/feedback", dependencies=authed)
    async def situation_feedback(body: SituationIn, background: BackgroundTasks) -> dict[str, Any]:
        """The learner's lines checked, and the ones that needed a fix kept (corrections.py): `kept`
        is how many, and a line's `correction` is its id, to mark it as no mistake with. Never grades
        a card."""
        if give_feedback is None:
            raise HTTPException(503, NO_CLAUDE)
        conversation = conversation_of(body)
        if not situations.to_check(conversation):
            raise HTTPException(422, "There are no lines of yours to check yet.")
        try:
            answer, used = await give_feedback(conversation)
        except situations.SituationFailed as e:
            keep_failed_cost("situations", body.language, e.usage)
            raise HTTPException(503, str(e)) from e
        store.save_call_cost(
            engine.conn, "situations", body.language, engine.clock(), used.cost_usd()
        )
        _, lexicon = engine.snapshot(body.language)
        out = situations.clean_feedback(answer, conversation, lexicon)
        now = engine.clock()
        found = situations.corrections_of(out, conversation)
        made = corrections.keep(engine.conn, body.language, "situations", found.values(), now)
        kept = {index: k for index, k in zip(found, made, strict=True) if k is not None}
        for ln in out["lines"]:
            if k := kept.get(ln["index"]):
                ln["correction"] = k.id
                ln["dismissed"] = k.dismissed
        if conversation.earlier:
            judged = situations.judged_of(answer.get("earlier"), conversation.earlier)
            went = corrections.settle(
                engine.conn,
                conversation.earlier,
                judged,
                kept,
                now,
                day_start,
                looked_up=body.looked_up,
                checked_off=body.checked_off,
                partway=body.partway,
            )
            out["earlier"] = [went_out(w).model_dump() for w in went]
        background.add_task(sort_mistakes, body.language)
        return {**out, "kept": sum(not k.dismissed for k in kept.values())}

    @routes.post("/api/situations/slow", dependencies=authed)
    async def situation_slow(body: SlowClipIn) -> dict[str, str | None]:
        """One of their lines again, spoken slowly by Azure: the clip's key for
        `/api/situations/audio/{key}`, or None when it couldn't be recorded. Made the first time it's
        asked for and kept like any clip."""
        chosen = engine.voices_for(body.language)
        own = character_voices.gender_of(body.language, body.gender, chosen)
        key, chars = await speak_clip(
            body.language, own or body.gender, body.line, slow=True, voice=own and body.gender
        )
        if chars:
            store.save_call_cost(
                engine.conn, "situations", body.language, engine.clock(), 0.0, chars
            )
        return {"audio": key}

    @routes.get("/api/situations/audio/{key}", dependencies=authed)
    async def situation_audio(key: str) -> FileResponse:
        path = clips.path(key) if clips is not None else None
        if path is None:
            raise HTTPException(404, "No such clip.")
        return FileResponse(path, media_type="audio/mpeg")

    return routes
