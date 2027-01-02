"""Situations (docs/read-and-listen/architecture.md, Situations): a scene talked through with Claude,
who plays the other person using words from the owner's deck. The owner's lines are theirs to write
(an English word in [brackets] where they don't know one), and at the end Claude says what to fix
in each and which words are worth adding.

The app holds the conversation and sends it with each turn, and Claude is asked only when the owner
sends a line (one call a turn, never ahead of time). The only thing kept on the server is each line
that needed a fix, with its correction (corrections.py), so the next scene can give the learner a
chance to say it right (`earlier`) and its feedback can say whether they did. Nothing here grades a card or writes a note; a word to add goes to the note queue only on the owner's tap,
and into the deck only when they save it in the note editor.

Just talk (`friend`) is the same conversation with no scene: the app's friend for the language,
who is sent what they remember about the learner (kept on the phone) and whose feedback says what to
remember next.

The games with a picture (`picture`, picture_games.py) are others, with the same friend: the learner
tells them what's in a picture only they can see, says where the things they carry go, or finds what is
different in the friend's own. In one more they buy something from a stall's seller, and in another they
get to know someone at a bar, and may call the friend afterwards to tell them about it (last_night.py).
Each of the other person's lines says what it changes, or tells, of the picture.

Generate, then verify: each line of the other person's is re-segmented with the texts' writing
lexicon (words due today and not yet reviewed count as unknown, so a line before their review
doesn't prime them) and sent back once, naming the words, if it uses more than `MAX_UNKNOWN`
outside the known ones. The second try is kept either way, with its unknown words marked and
glossed, since a conversation can't wait for a third.
"""

import json
import random
from collections.abc import Awaitable, Callable, Iterable
from dataclasses import dataclass, replace
from typing import Any, Literal, cast

import anthropic
from anthropic.types.beta import BetaMessageParam, BetaOutputConfigParam, BetaTextBlockParam

from franki_reader import (
    acting,
    describing,
    drilling,
    last_night,
    meeting,
    selling,
    speaker,
    trying,
    tutoring,
)
from franki_reader.claude_errors import CUT_OFF, CutOff, NoAnswer, answer_text, didnt_answer
from franki_reader.corrections import (
    KIND_PROPERTIES,
    OUTCOMES,
    Correction,
    Judged,
    NewCorrection,
    kind_ask,
    mistake_of,
)
from franki_reader.coverage import Checker, is_word, segment_names
from franki_reader.describing import FOLLOW_UP
from franki_reader.gender import wrong_gender_words
from franki_reader.generator import MODEL, Usage, usage_of
from franki_reader.languages import LANGUAGES, Code, VoiceSlot
from franki_reader.last_night import LastNight
from franki_reader.lesson import Learner
from franki_reader.lexicon import Entry
from franki_reader.mishearing import (
    BY_SOUND,
    PHONE_SPELLS,
    only_misheard,
    only_spelled,
    only_stumbled,
)
from franki_reader.picture_games import rules_of, shown_as, turn_schema
from franki_reader.production import MAX_CHARS, VERDICTS
from franki_reader.register import DEFAULT, Register, instruction
from franki_reader.speaker import voice_of

MAX_UNKNOWN = 2  # words in one of their lines outside the known ones
MAX_LINES = 40  # lines in a conversation
MAX_LINE = 400  # characters in one line
MAX_WORDS = 6  # words to add
MAX_LINE_WORDS = 2  # words to add from one corrected line
MAX_ADDRESS = 400  # characters on how the learner addressed the other person
MAX_REHEARSAL_WORDS = (
    15  # words a cram's rehearsal asks the other person to work in (an audio lesson's limit)
)
MAX_REHEARSAL_WORD = 200  # characters in one of them, with its meaning
MAX_PREPARED = 16  # lines of a cram's talking points a rehearsal is given
MAX_PREPARED_LINE = 240  # characters in one of them, with its label
MAX_REPEATS = 3  # times in one conversation the other person may ask the learner to say it again
MAX_MEMORY = 20  # things Just talk's partner remembers about the learner, sent with each turn
MAX_MEMORY_LINE = 200  # characters in one of them
MAX_NEW_MEMORY = 5  # things worth remembering that one conversation's feedback may add
MAX_CHANGED = 200  # characters in what is different when a scene is done again
MAX_BEFORE = 8  # earlier differences a repeat is told not to use again
MAX_OPENING = 300  # characters in what a learner who speaks first is told of the scene
MAX_TOKENS = 3000
FEEDBACK_TOKENS = 6000
SETUP_TOKENS = 1500

Speaker = Literal["them", "you"]
GENDERS = ("male", "female")
# The other person's age beside the learner's, which decides how the two address each other.
AGES = {"older": "older than", "same": "about the same age as", "younger": "younger than"}

# Written after a partner line in the feedback's conversation when it asked the learner to repeat.
REPEAT_MARK = "[asked to repeat]"
TYPED = "[typed]"

_PLAY = """\
You are playing one side of a spoken conversation with a learner of {language}, as practice. The
situation: {scene}. Stay in role as a real person in that situation would: short, natural spoken
lines, one or two sentences, never a lesson, never English. Ask at most one question in a line,
and react to what the learner just said before asking another; never stack questions. Use words from the list (in any of their
forms) wherever you can; where the situation needs a word that isn't in it, use it. `glosses` gives
the English of every word in your line that isn't in the list, however common the word is (a tap on
a word with no gloss shows no meaning), as a few words for the sense it has in your line.
The learner may write an English word in [brackets] for a word they don't know: carry on as a
helpful native speaker would, and where it's natural, use the {language} word for it in your reply.
The learner may ask you how to say something, with the word in English: in [brackets], or spelled the
way it sounds in {language}, since a phone may be writing down what they say. That is a good line,
never an unclear one. Say the {language} word in one short, natural sentence, as a helpful
native speaker would, then carry on so that they need it, such as asking again what it was for.
The learner may be speaking, so a line can hold the sounds they made while thinking (um, อ่า, เอ่อ,
えっと), sometimes run into the word beside them, and a word they started over. Read past those to what
they mean: never answer the sound itself, and never call a line unclear because of it.
If the learner's last line is so unclear that you can't tell what they meant (garbled, unrelated to
what you asked, or not {language} at all), do what a real person would: ask them to say it again,
in one short line in {language}, and set `repeat`. Only then. A line that is wrong or clumsy but
that you understand is answered as usual, and `repeat` stays false.
Don't correct the learner during the conversation. When the situation has naturally come to an end
(the order is taken, the ride is over), say a natural closing line and set `done`. Plain text only:
no `|`, asterisks, tildes or em dashes.

The word list (word | meaning | M mature, Y young):
"""

# Just talk: no scene, just a friend catching up with the learner. The friend's name and gender are
# the app's (one partner per language), so a chat starts with its roles set.
_CHAT = """\
You are {name}, a friend of the learner's, catching up with them in {language} as practice: a
relaxed, open conversation about whatever comes up, like a phone call with a friend. Short,
natural spoken lines, one or two sentences, never a lesson, never English. React to what the
learner just said before asking anything, ask at most one question in a line, never stack
questions, and follow wherever the learner takes the conversation.
{follow_up}
When it stalls, bring up
something easy and everyday (their day, their week, food, plans, the weather) or something they
told you before. The learner's life is theirs to tell: ask about it and react to it. When you talk
about yourself, keep it short and ordinary. Use words from the list (in any of their forms)
wherever you can; where the conversation needs a word that isn't in it, use it. `glosses` gives
the English of every word in your line that isn't in the list, however common the word is (a tap on
a word with no gloss shows no meaning), as a few words for the sense it has in your line.
The learner may write an English word in [brackets] for a word they don't know: carry on as a
helpful friend would, and where it's natural, use the {language} word for it in your reply.
The learner may ask you how to say something, with the word in English: in [brackets], or spelled the
way it sounds in {language}, since a phone may be writing down what they say. That is a good line,
never an unclear one. Say the {language} word in one short, natural sentence, as a helpful
friend would, then carry on so that they need it, such as asking again what it was for.
The learner may be speaking, so a line can hold the sounds they made while thinking (um, อ่า, เอ่อ,
えっと), sometimes run into the word beside them, and a word they started over. Read past those to what
they mean: never answer the sound itself, and never call a line unclear because of it.
If the learner's last line is so unclear that you can't tell what they meant (garbled, unrelated to
what you asked, or not {language} at all), do what a friend on the phone would: ask them to say it
again, in one short line in {language}, and set `repeat`. Only then. A line that is wrong or
clumsy but that you understand is answered as usual, and `repeat` stays false.
Don't correct the learner during the conversation. Never end the conversation yourself: only when
the learner says goodbye, say a natural goodbye and set `done`. Plain text only: no `|`,
asterisks, tildes or em dashes.

The word list (word | meaning | M mature, Y young):
"""

START_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "you": {"type": "string"},
        "them": {"type": "string"},
        "name": {"type": "string"},
        "gender": {"type": "string", "enum": list(GENDERS)},
        "age": {"type": "string", "enum": list(AGES)},
        "line": {"type": "string"},
        "english": {"type": "string"},
        "glosses": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"word": {"type": "string"}, "english": {"type": "string"}},
                "required": ["word", "english"],
                "additionalProperties": False,
            },
        },
        "names": {"type": "array", "items": {"type": "string"}},
        "done": {"type": "boolean"},
        # Their line asks the learner to say the last one again (it wasn't understood).
        "repeat": {"type": "boolean"},
    },
    "required": [
        "you",
        "them",
        "name",
        "gender",
        "age",
        "line",
        "english",
        "glosses",
        "names",
        "done",
    ],
    "additionalProperties": False,
}
# What a learner who speaks first is told: who is who, and why they are there.
SETUP_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        **{k: START_SCHEMA["properties"][k] for k in ("you", "them", "name", "gender", "age")},
        "opening": {"type": "string"},
    },
    "required": ["you", "them", "name", "gender", "age", "opening"],
    "additionalProperties": False,
}
TURN_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        k: START_SCHEMA["properties"][k]
        for k in ("line", "english", "glosses", "names", "done", "repeat")
    },
    "required": ["line", "english", "glosses", "names", "done", "repeat"],
    "additionalProperties": False,
}

# The learner's line given back with its stray capitals lowered. Their phone writes what it hears and
# capitalizes the first word after each pause ("en medio Del cuarto"); it knows names, and we don't.
_YOUR_LINE = {
    "type": "string",
    "description": (
        "The learner's last line, character for character, except that a capital letter the language "
        "wouldn't write there is lowercased: their phone capitalizes the word after each pause. Keep "
        "the capitals of names, places and whatever else the language capitalizes. Change nothing "
        "else: no punctuation, accents, spelling or words."
    ),
}


def with_own_line(schema: dict[str, Any], conversation: "Conversation") -> dict[str, Any]:
    """The schema asking for the learner's line too, when it's theirs that's being answered."""
    if not conversation.lines or conversation.lines[-1].speaker != "you":
        return schema
    return {
        **schema,
        "properties": {**schema["properties"], "your_line": _YOUR_LINE},
        "required": [*schema["required"], "your_line"],
    }


def lowered(said: str, written: object) -> str | None:
    """`written` when it's `said` with only capitals lowered, past its first letter; None when it's the
    same or anything else changed, so nothing but a capital is ever taken from Claude."""
    if not isinstance(written, str) or written == said or len(written) != len(said):
        return None
    for i, (was, now) in enumerate(zip(said, written, strict=True)):
        if was != now and not (i and was.isupper() and was.lower() == now):
            return None
    return written


# Their first line in a scene done again: its roles are set, and Claude chooses what is different.
AGAIN_SCHEMA: dict[str, Any] = {
    **TURN_SCHEMA,
    "properties": {"changed": {"type": "string"}, **TURN_SCHEMA["properties"]},
    "required": ["changed", *TURN_SCHEMA["required"]],
}

# What `new_words` is, for a corrected line here and a fix of a One-minute talk (talk.py).
NEW_WORDS_ASK = (
    f"up to {MAX_LINE_WORDS} words that `corrected` needed and the learner didn't have: they left it "
    "out, said it in English, asked for it, or used a word that doesn't exist or means something "
    "else; never one they only put in the wrong form, each as the dictionary form (`word`) and its "
    "English (`english`), and an empty list when it needed no new word"
)
NEW_WORDS_SCHEMA: dict[str, Any] = {
    "type": "array",
    "items": {
        "type": "object",
        "properties": {"word": {"type": "string"}, "english": {"type": "string"}},
        "required": ["word", "english"],
        "additionalProperties": False,
    },
}

FEEDBACK_SYSTEM = (
    "You are a native-speaker tutor. The learner just talked through a situation in the language "
    "with a partner who played the other person. Judge each of the learner's lines (numbered) in "
    'its place in the conversation. For each, give `index`, `verdict` ("right": correct and '
    'natural there; "almost": one or two small slips; "wrong": doesn\'t make sense, says something '
    "else, or has more than two mistakes), `corrected` (the learner's line with only the mistakes "
    "fixed, and any English in [brackets] put in the language, except a word the line asks how to "
    "say; exactly their line when it is right) "
    "`note` (one short plain English sentence on the main thing that changed; when the line is right, on "
    "one thing in it that they said well, naming the word or the pattern in the language, never what the "
    "line means over again and never another way to say it, which would read as a correction, or an empty "
    f"string when there is nothing to name; under {MAX_CHARS} characters), `heard` (what you took the learner to have "
    "said: their line written out in the language's own script when they wrote it in Latin letters "
    "(romanization, however they spell it), and an empty string when they already wrote it in the "
    "language's script) and `meant` (what the line says in English, as you understood it, even when "
    f"it is wrong; under {MAX_CHARS} characters) and `corrected_english` (what `corrected` says in "
    "English, all of it, so the learner can tell whether it is what they were trying to say; an "
    f"empty string when the line is right; under {MAX_CHARS} characters) and `misheard` (each word of the "
    "line that you took the phone to have written down wrong, as `wrote`, exactly as it is in their line, "
    "and `said`, the word you took it for, exactly as it is in `corrected`, or an empty string when you "
    "couldn't tell and left it out; never a mistake of the learner's own, and an empty list when there "
    f"is none) and `new_words` ({NEW_WORDS_ASK}). Then give `words`: up to "
    f"{MAX_WORDS} words "
    "worth adding to their deck, most useful first: each word the learner asked for, in [brackets] "
    "or by asking how to say it (as the language says it), then words their partner used that they "
    "likely didn't know. Each is "
    'the dictionary form (`word`), its English (`english`) and `why`: "asked" or "heard". Do not '
    "use em dashes."
    f" {REPEAT_MARK} after a partner line means the partner could not understand the learner line"
    ' before it and asked for it again: that line was not understood, so it can\'t be "right", and'
    " its `note` says what made it unclear."
    " Asking how to say something is a good thing to do, so a line that asks it is judged as a question"
    ' like any other: well put, it is "right", with the English word it asks about left in it.'
    " A line may have been spoken, so it can hold the sounds the learner made while thinking (um, อ่า,"
    " เอ่อ, えっと), sometimes run into the word beside them, a word they started over, and now and then the"
    " same sentence written out twice, nearly the same both times, which they said once. Those are not"
    " mistakes: judge the line without them, never lower a verdict or write a `note` about them, and"
    " leave them out of `corrected` when something else in the line needed fixing. A line where มี was said"
    " twice and nothing else is off is right, and its `corrected` is their line as it is. It was also written"
    f" out by a phone, which mishears. {BY_SOUND} Say in the `note` that it is a guess, and when the two"
    " words differ only in a tone or a vowel, what each one has (อยาก has a low tone, ยาก a falling one), so"
    " that they can listen to how they said it."
    " When you can't tell which word it was, leave that part out of `corrected`: never add something"
    " they didn't say."
    f" A line marked {TYPED} was typed instead, so its spelling is theirs and none of that about the"
    f" phone applies to it. Every other line was spoken. {PHONE_SPELLS}"
)

FEEDBACK_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "lines": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "index": {"type": "integer"},
                    "verdict": {"type": "string", "enum": list(VERDICTS)},
                    "corrected": {"type": "string"},
                    "note": {"type": "string"},
                    "heard": {"type": "string"},
                    "meant": {"type": "string"},
                    "corrected_english": {"type": "string"},
                    "misheard": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "wrote": {"type": "string"},
                                "said": {"type": "string"},
                            },
                            "required": ["wrote", "said"],
                            "additionalProperties": False,
                        },
                    },
                    "new_words": NEW_WORDS_SCHEMA,
                    **KIND_PROPERTIES,
                },
                "required": [
                    *("index", "verdict", "corrected", "note", "heard", "meant"),
                    "new_words",
                    "corrected_english",
                    "misheard",
                    *KIND_PROPERTIES,
                ],
                "additionalProperties": False,
            },
        },
        "address": {"type": "string"},
        "words": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "word": {"type": "string"},
                    "english": {"type": "string"},
                    "why": {"type": "string", "enum": ["asked", "heard"]},
                },
                "required": ["word", "english", "why"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["lines", "address", "words"],
    "additionalProperties": False,
}


def feedback_schema(conversation: "Conversation") -> dict[str, Any]:
    """The feedback's shape: also what to remember (Just talk with its memory on), and how each
    earlier mistake went when there are any."""
    extra: dict[str, Any] = {}
    if conversation.friend and conversation.remember:
        extra["remember"] = {"type": "array", "items": {"type": "string"}}
    if conversation.picture is not None:
        extra["said"] = describing.SAID_SCHEMA
        if shown_things(conversation):
            extra["called"] = describing.CALLED_SCHEMA
            if conversation.picture.stall:
                extra["named"] = selling.NAMED_SCHEMA
        if conversation.picture.meeting and conversation.picture.shows:
            extra["mixed"] = meeting.MIXED_SCHEMA
    if conversation.earlier:
        extra["earlier"] = {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "number": {"type": "integer"},
                    "outcome": {"type": "string", "enum": list(OUTCOMES)},
                    "line": {"type": "integer"},
                },
                "required": ["number", "outcome", "line"],
                "additionalProperties": False,
            },
        }
    return {
        **FEEDBACK_SCHEMA,
        "properties": {**FEEDBACK_SCHEMA["properties"], **extra},
        "required": [*FEEDBACK_SCHEMA["required"], *extra],
    }


_ADDRESS = (
    " Also give `address`: one to three short plain English sentences to the learner on whether the"
    " way they spoke to this person would be fine in real life, given that person's age, who they"
    ' are to each other and the place: the familiar or polite "you" (name the forms, like tú and'
    " usted), titles, polite endings and how blunt the wording was. Say what they used, whether it"
    " would sound odd or rude and what to use instead, and when it would change (a much older"
    " person, say). An empty string when the language and these lines give nothing to say. A form"
    ' that would be odd or rude to this person makes a line "almost", fixed in `corrected`.'
)
_REMEMBER = (
    f" Then give `remember`: up to {MAX_NEW_MEMORY} things the learner told their friend about"
    " themselves or their life in this conversation that a friend would remember and might ask"
    " about next time (plans, trips, people, work, what they like), each one short plain English"
    ' sentence written to the learner, starting with You or Your ("You spent last weekend in'
    ' Kraków with friends."). Only what the learner actually said, never what the friend said,'
    " nothing already in what the friend remembered, and an empty list when nothing is worth"
    " keeping."
)


class SituationFailed(Exception):
    """Written to be shown as it is. `usage` is what the failed call was billed for, when Claude
    answered at all: the caller keeps it (store.save_call_cost)."""

    def __init__(self, message: str, usage: Usage | None = None) -> None:
        super().__init__(message)
        self.usage = usage or Usage()


@dataclass(frozen=True)
class Roles:
    you: str  # the learner's part ("a customer")
    them: str  # the other person's ("the vendor")
    name: str  # the other person's first name
    gender: str  # theirs, for the voice: "male" or "female"
    age: str = ""  # theirs beside the learner's, one of `AGES`; empty when the scene doesn't say


@dataclass(frozen=True)
class Line:
    speaker: Speaker
    text: str
    # One of theirs that asked the learner to say the line before it again.
    repeat: bool = False
    # The one thing in the picture (describing.THINGS) the learner showed them with it.
    about: str = ""
    # Said by the learner's friend, or by a waiter, where there's someone else as well (meeting.py).
    friend: bool = False
    waiter: bool = False
    # Whose glass it was that the learner pointed at, where `about` is the drink in it (ordering.GUESTS).
    glass: str = ""
    # One of theirs that they typed, so its spelling is their own. From an app before this, none are.
    typed: bool = False


@dataclass(frozen=True)
class Focus:
    """A grammar structure the owner is practicing in this scene (one of Your topics): its title
    and its one-line lead."""

    title: str
    lead: str = ""


@dataclass(frozen=True)
class Again:
    """A scene the learner has done before, done again with the same person: one thing is different
    this time, which Claude chooses on the first turn and the app sends back on every turn after."""

    last: tuple[Line, ...] = ()  # how it went last time, read on the first turn only
    before: tuple[str, ...] = ()  # what was different the times before, so it isn't used again
    changed: str = ""  # what is different this time; empty until the first turn chooses it


@dataclass(frozen=True)
class Conversation:
    language: Code
    scene: str
    roles: Roles | None  # None until the first turn sets them
    lines: tuple[Line, ...]
    focus: Focus | None = None
    # Words the learner wants to use, from a cram they're rehearsing (each "word (meaning)"). The
    # other person is only asked to work them in where the scene allows; none is required.
    words: tuple[str, ...] = ()
    # How casual or formal the other person's lines are, and what the feedback judges them against.
    register: Register = DEFAULT
    # Whether the learner is a man or a woman (speaker.py), which their own forms follow and Thai's
    # "I" and polite ending; None until they choose, and then a Thai learner is judged as a man.
    learner: Learner | None = None
    # The other person is the one the learner is talking with about the scene (a cram's rehearsal),
    # not someone the scene calls for. Named for the tutor it was first built around.
    tutor: bool = False
    # What the learner prepared for the day (a cram's talking points), as labeled lines.
    prepared: tuple[str, ...] = ()
    # Just talk: the other person is the learner's friend, catching up, with no scene. Its roles
    # come from the app, so they're set from the first turn.
    friend: bool = False
    # What the friend remembers about the learner from earlier conversations (Just talk's memory).
    memory: tuple[str, ...] = ()
    # Whether the feedback also says what to remember from this conversation.
    remember: bool = False
    # Just talk: the evening at the bar the learner is calling to tell them about.
    last_night: LastNight | None = None
    # What was corrected in earlier practice and not said right since, shown to the learner before
    # this conversation: the other person gives them a chance to say each again.
    earlier: tuple[Correction, ...] = ()
    # A word they didn't know how to say last time, to use in this one.
    missing: trying.Missing | None = None
    # Set when the learner is doing this scene again with the same person, whose roles the app sends
    # from the first turn.
    again: Again | None = None
    # What the learner was told before speaking first (`set_up`), so the other person is in the same
    # situation; empty when the other person starts, or the app wrote it itself.
    opening: str = ""
    # The learner's lines before this one were checked in an earlier try at the conversation, which
    # was picked up again from here: they are read, never judged again.
    check_from: int = 0
    # Set in a game with a picture. Its roles come from the app, as Just talk's do.
    picture: describing.Picture | None = None
    # The age to give the other person when the parts aren't set yet, drawn so that scenes differ.
    age_hint: str = ""


def _variety(language: Code) -> str:
    """Which of the language's kinds to use (Mexican Spanish), empty where there's only one."""
    return LANGUAGES[language].variety


def _age_ask(conversation: "Conversation") -> str:
    """What the first turn is told of the age to choose; `age` says it back."""
    if not conversation.age_hint:
        return ""
    return (
        f" Be {AGES[conversation.age_hint]} the learner, unless the situation itself calls for"
        " another age, and give which in `age`."
    )


def _aged(roles: dict[str, str]) -> dict[str, str]:
    """The parts with their `age`, left out when Claude gave none the app knows."""
    return {k: v for k, v in roles.items() if k != "age" or v in AGES}


def _with_age(conversation: "Conversation") -> "Conversation":
    """With an age drawn for the other person, unless one was given."""
    if conversation.age_hint:
        return conversation
    return replace(conversation, age_hint=random.choice(tuple(AGES)))


# One of their lines as Claude wrote it: {line, english, glosses, done}, plus the roles on the
# first turn. `feedback` names the words to avoid on a second try.
Play = Callable[[list[Entry], Conversation, str], Awaitable[tuple[dict[str, Any], Usage]]]
GiveFeedback = Callable[[Conversation], Awaitable[tuple[dict[str, Any], Usage]]]
# Who is who and what the learner is told, before a scene the learner starts.
SetUp = Callable[[Conversation], Awaitable[tuple[dict[str, Any], Usage]]]


def _focus_text(focus: Focus) -> str:
    return f"{focus.title} ({focus.lead})" if focus.lead else focus.title


# For every kind of conversation: a name is never a word the learner doesn't know.
_NAMES = (
    "`names` lists the name of every person, pet and place in your line, the learner's own included, "
    "each exactly as it's written there and without the word before it (Khun, Mr.); an empty list when "
    "there is none. A name gets no gloss."
)


def play_intro(conversation: Conversation) -> str:
    """The cached start of a turn's system prompt: the role, the scene and, when the owner is
    practicing a structure or rehearsing words, a sentence asking the other person to work them in."""
    language = LANGUAGES[conversation.language].name
    if conversation.picture is not None and conversation.roles is not None:
        intro = rules_of(conversation.picture).intro(language, conversation.roles.name)
    elif conversation.friend and conversation.roles is not None:
        intro = _CHAT.format(language=language, name=conversation.roles.name, follow_up=FOLLOW_UP)
    else:
        intro = _PLAY.format(language=language, scene=conversation.scene)
    notes = [_NAMES]
    if conversation.friend and conversation.memory:
        listed = "\n".join(f"- {m}" for m in conversation.memory)
        notes.append(
            "What you remember about the learner from earlier conversations (written to them, "
            f"as you):\n{listed}\n"
            "Bring one of these up when it fits, as a friend would (asking how something went), "
            "one at a time and not in every line. Never list them, and never say you were told "
            "to remember them."
        )
    if conversation.friend and conversation.last_night:
        notes.append(last_night.note(conversation.last_night))
    if conversation.again is not None:
        # The same words on every turn, so they stay in the cached start: what is different is in the message.
        notes.append(
            "The learner has done this situation with you before, and you are the same person in the "
            "same place. One small thing is different this time, given with the conversation. Let the "
            "learner find it out while you talk, at the moment it would really come up, and handle it "
            "as you would in real life. Never announce that something is different, and never say you "
            "have done this before as practice. Everything else is as it was."
        )
    if conversation.focus is not None:
        notes.append(
            f"The learner is practicing this structure: {_focus_text(conversation.focus)}. Use it "
            "naturally in your own lines where the scene allows, and phrase your questions so the "
            "learner has a natural chance to use it too. Never name it or explain it during the scene."
        )
    if tries := trying.note(conversation.earlier, conversation.missing):
        notes.append(tries)
    if conversation.words:
        listed = "; ".join(conversation.words)
        notes.append(
            f"The learner is rehearsing a conversation and wants to use these words: {listed}. Use "
            "them naturally in your own lines where the scene allows, and phrase your questions so the "
            "learner has a natural chance to use them too. Never list them, name them or explain them "
            "during the scene, and do not force one in where it doesn't fit."
        )
    if conversation.tutor and not conversation.friend:
        notes.append(
            "You are someone the learner is talking with in the language, and the situation is the "
            "topic you are talking through with them. The topic is the learner's: it is about their "
            "life, not yours. Never tell your own story about it, and never claim the learner's "
            "circumstances (a new boss, a trip, a problem) as yours. Ask about it and react to "
            "their answers as a friendly conversation partner would, staying on the topic, and "
            "leave the telling to them."
        )
    if conversation.prepared and not conversation.friend:
        listed = "\n".join(f"- {p}" for p in conversation.prepared)
        notes.append(
            "The learner has prepared for this conversation:\n"
            f"{listed}\n"
            "This is background for you, not a script to get through. Have the conversation a "
            "real person would: follow what the learner actually says, and answer or ask about "
            "that before anything else. If they bring up something new, stay with it for as "
            "long as it is natural. Only when the conversation has reached one of these topics "
            "on its own, ask the question they expect about it, in your own words, and leave "
            "room for them to ask theirs and tell their story. Never steer back to the list, "
            "never change the subject to reach an item, and don't try to cover all of it: it is "
            "fine if some of it never comes up. Never read this list out or mention that they "
            "prepared."
        )
    if _variety(conversation.language):
        notes.append(_variety(conversation.language))
    if not conversation.friend:
        notes.append(
            "Address the learner as someone of your age and place here really would, and expect "
            'the same back: the familiar or polite "you", titles and polite endings, as the '
            "language has them. Never explain it."
        )
    if conversation.register != DEFAULT:
        notes.append(f"Register for your lines: {instruction(conversation.register)}")
    if conversation.learner is not None and (
        said := speaker.rule(conversation.language, conversation.learner)
    ):
        # Fixed for a conversation, so it stays in the cached start.
        notes.append(said)
    head, _, words = intro.rpartition("The word list")
    return f"{head}{chr(10).join(notes)}\n\nThe word list{words}"


# Many learners type Thai in Latin letters, in whatever system they know, usually without tone
# marks. Reading it by sound and judging the Thai it stands for keeps a line about the Thai, not
# about how it was spelled.
_THAI_ROMANIZATION = (
    " The learner may write their lines in romanization, in any system or spelling (khrap, krap and"
    " kap are the same word) and usually without tone marks or vowel length. Read each such line by"
    " its sound, and judge the Thai it stands for: never mark a line down, or mention it in `note`,"
    " for how it is romanized. Only a different word or wrong grammar is a mistake. Write"
    " `corrected` in Thai script."
)

# The learner's lines are said as themselves, so they are judged and corrected as a man's or a
# woman's Thai (lesson_writer.thai_problems has the same rule for a lesson's phrases).
_THAI_LEARNER: dict[Learner, str] = {
    "male": (
        " The learner is a man: ผม and ครับ are right for him, and ฉัน, ดิฉัน, ค่ะ and คะ are not."
        " In `corrected`, change those to ผม and ครับ, and never add them to a line that is right."
    ),
    "female": (
        " The learner is a woman: ดิฉัน or ฉัน, ค่ะ (statements) and คะ (questions) are right for"
        " her, and ผม and ครับ are not. In `corrected`, change those, and never add them to a line"
        " that is right."
    ),
}


def feedback_system(conversation: Conversation) -> str:
    """The feedback prompt, with a sentence about the structure being practiced when there is one,
    and one about the register when it isn't the default."""
    text = FEEDBACK_SYSTEM
    if conversation.focus is not None:
        text += (
            f" The learner was practicing this structure: {_focus_text(conversation.focus)}. In "
            "each `note`, say how that line used it, or where it could have, whenever that is the "
            "most useful thing to say about the line."
        )
    if _variety(conversation.language):
        text += f" {_variety(conversation.language)} Judge and correct by that."
    text += _ADDRESS
    if conversation.register != DEFAULT:
        text += (
            f" The learner chose a {conversation.register} register for this scene, so judge"
            " how natural each line is for that register, not for everyday speech."
        )
    if conversation.language == "th":
        text += _THAI_ROMANIZATION + _THAI_LEARNER[voice_of(conversation.learner)]
    elif judged := speaker.judge_note(conversation.language, conversation.learner):
        text += f" {judged}"
    if conversation.friend and conversation.remember:
        text += _REMEMBER
    if conversation.picture is not None:
        text += rules_of(conversation.picture).feedback
        if shown_things(conversation):
            text += describing.CALLED
    if sum(ln.speaker == "you" for ln in conversation.lines) > len(to_check(conversation)):
        if any(ln.speaker == "you" for ln in conversation.lines[: conversation.check_from]):
            text += " The learner has had feedback on this conversation before, and carried on with it since."
        if conversation.picture is not None and conversation.picture.lesson:
            text += " The learner's tutor put some of their lines right as they were said."
        text += (
            f' A line marked "{CHECKED}" was judged then: read it for what comes after, and give nothing'
            " for it, no line, no word to add and nothing to remember."
        )
    if conversation.earlier:
        text += (
            " The learner got these wrong in earlier practice, and their partner tried to give them"
            " a chance to say each one right (what they said then, and how it is said):\n"
            f"{trying.listed(conversation.earlier)}\n"
            "Give `earlier`: for each, its `number` and its `outcome` in this conversation:"
            ' "right" when a line of the learner\'s used the same structure or word correctly,'
            ' "missed" when one got the same thing wrong again (even if another line had it right),'
            ' and "unused" when none of their lines needed it. `line` is the index of the line of'
            " theirs that shows it, and -1 when it's unused."
        )
    return text + kind_ask(conversation.language, "each of the learner's lines")


def word_list(entries: list[Entry]) -> str:
    """The deck's studied words as the texts' prompt lists them, without the texts' own writing
    rules (`|` between words, asterisks), which a conversation doesn't use. Sorted by note id so it's
    byte-identical between turns on the same snapshot, for the cache."""
    known = sorted((e for e in entries if e.tier != "unreviewed"), key=lambda e: e.note_id)
    return "\n".join(
        f"{e.text} | {e.meaning} | {'M' if e.tier == 'mature' else 'Y'}" for e in known
    )


_THAI_FIT = {
    "male": " In Thai, say ผม and ครับ, never ดิฉัน, ค่ะ or คะ.",
    "female": " In Thai, say ดิฉัน or ฉัน, ค่ะ and คะ, never ผม or ครับ.",
}
_THAI_SPEAKER = {
    "th": (
        " Your gender decides your Thai: a man says ผม and ครับ, a woman ดิฉัน, ค่ะ and คะ."
        " Pick a name that fits it, and write every line to match."
    )
}


def may_ask_to_repeat(conversation: Conversation) -> bool:
    """Whether the other person's next line may ask the learner to say it again: not twice in a
    row, so a second unclear try is answered as well as it can be, and not past `MAX_REPEATS` in
    one conversation, so a rough patch doesn't turn into a string of "say that again".
    """
    if not conversation.lines:
        return False  # their first line: the learner has said nothing yet
    theirs = [ln for ln in conversation.lines if ln.speaker == "them"]
    if theirs and theirs[-1].repeat:
        return False
    return sum(ln.repeat for ln in theirs) < MAX_REPEATS


def _named(conversation: Conversation) -> str:
    """The other person as a sentence says them, once the parts are set."""
    roles, picture = conversation.roles, conversation.picture
    stranger = rules_of(picture).partner if picture else ""
    return stranger or (roles.name if roles else "")


def _said_by(line: Line, conversation: Conversation) -> str:
    """Who said a line of theirs, by name."""
    if line.waiter:
        return "Waiter"
    there = conversation.picture.meeting if conversation.picture else None
    if line.friend and there is not None:
        # A conversation from when the friend walked in, tried again with an app that sends no friend.
        return there.friend or "The learner's friend"
    return conversation.roles.name if conversation.roles else "Partner"


def _parts_line(conversation: Conversation, roles: Roles) -> str:
    """Who is who, once the parts are set. Someone whose name nobody gives has none here either."""
    language, picture = conversation.language, conversation.picture
    people = rules_of(picture).people if picture else None
    if picture is not None and people is not None:
        return people(picture, language)
    stranger = _named(conversation) != roles.name
    return (
        f"The learner is {roles.you}. You are {roles.them}, {'' if stranger else roles.name + ', '}"
        f"{'a woman' if roles.gender == 'female' else 'a man'}"
        f"{f', {AGES[roles.age]} the learner' if roles.age in AGES else ''}."
        + (_THAI_FIT[roles.gender] if language == "th" and roles.gender in _THAI_FIT else "")
    )


def is_trying(conversation: Conversation) -> bool:
    """Whether there's anything the learner is trying to say, which each turn says if they just did."""
    return bool(conversation.earlier) or conversation.missing is not None


def chooses_change(conversation: Conversation) -> bool:
    """Whether this turn is the other person's first in a scene done again, when Claude chooses what
    is different: the learner may have spoken first. A try again from the start has it already."""
    return (
        conversation.again is not None
        and not conversation.again.changed
        and not any(ln.speaker == "them" for ln in conversation.lines)
    )


def _told_parts(conversation: Conversation) -> list[str]:
    """What a learner who speaks first was told, so the other person fits it."""
    if not conversation.opening:
        return []
    return [f"What the learner was told of the situation: {conversation.opening}"]


def _again_parts(again: Again, roles: Roles, lines: tuple[Line, ...]) -> list[str]:
    """Their first line in a scene done again: how it went last time, and one thing to change.
    `lines` holds the learner's, when the learner speaks first."""
    parts: list[str] = []
    if again.last:
        parts.append("Last time the conversation went:")
        parts.extend(
            f"{roles.name if ln.speaker == 'them' else 'Learner'}: {ln.text}" for ln in again.last
        )
    parts.append(
        "Choose one thing that is different this time and give it as `changed`: a small, everyday "
        "thing that changes what the learner has to say (what they asked for has run out, it costs "
        "more, the road is closed, you brought the wrong thing), fitting what they said last time. "
        f"One short plain English sentence, under {MAX_CHANGED} characters."
    )
    if again.before:
        parts.append("Earlier times it was one of these, so choose something else:")
        parts.extend(f"- {b}" for b in again.before)
    if lines:
        parts.append("This time the learner speaks first:")
        parts.extend(f"Learner: {ln.text}" for ln in lines)
        parts.append(
            f"Then say {roles.name}'s answer to that. Leave the change out of it unless you would "
            "really say it straight away."
        )
    else:
        parts.append(
            f"Then say {roles.name}'s first line. Leave the change out of it unless you would really "
            "say it straight away."
        )
    return parts


def _shown(line: Line, conversation: Conversation, to: str = "you") -> str:
    """The thing in the picture a line of the learner's was said with, after their name."""
    picture = conversation.picture
    return shown_as(line.about, picture, to, line.glass) if picture else ""


def conversation_message(conversation: Conversation) -> str:
    """The user message of a turn: the parts, then the conversation so far."""
    roles = conversation.roles
    language = conversation.language
    parts = []
    if roles is None and conversation.tutor:
        parts.append(
            'Start the conversation. The learner\'s part (`you`) is "a learner" and yours (`them`) '
            'is "the person you\'re talking with"; give yourself a first name and gender, and say '
            "the first line: a short greeting and one open question that invites the learner to "
            "start telling you about the topic. Do not say anything about yourself on the topic "
            "first." + _age_ask(conversation) + _THAI_SPEAKER.get(language, "")
        )
    elif roles is None:
        parts.append(
            "Start the conversation. Choose the two parts the situation calls for (`you`: the "
            'learner\'s, like "a customer"; `them`: yours, like "the vendor"), a first name and '
            "gender for yourself, and say the first line."
            + _age_ask(conversation)
            + _THAI_SPEAKER.get(language, "")
        )
    elif conversation.friend and not conversation.lines:
        parts.append(
            f"You are {roles.name}, {'a woman' if roles.gender == 'female' else 'a man'}."
            + (_THAI_FIT[roles.gender] if language == "th" and roles.gender in _THAI_FIT else "")
        )
        opening = (
            last_night.first(conversation.last_night)
            if conversation.last_night
            else "a friendly greeting and one question, asking how the learner is or about something you "
            "remember"
        )
        parts.append(f"Start the conversation: say {roles.name}'s first line, {opening}.")
    elif conversation.picture is not None and not conversation.lines:
        rules = rules_of(conversation.picture)
        parts.append(_parts_line(conversation, roles))
        parts.extend(rules.turn_parts(conversation.picture))
        first = rules.first(conversation.picture)
        parts.append(f"Start the conversation: say {_named(conversation)}'s first line, {first}.")
    elif conversation.again is not None and chooses_change(conversation):
        parts.append(_parts_line(conversation, roles))
        parts.extend(_told_parts(conversation))
        parts.extend(_again_parts(conversation.again, roles, conversation.lines))
    else:
        parts.append(_parts_line(conversation, roles))
        parts.extend(_told_parts(conversation))
        if conversation.again is not None and conversation.again.changed:
            parts.append(f"What is different this time: {conversation.again.changed}")
        if not conversation.lines:
            # The learner was going to speak first and asked to be spoken to instead.
            parts.append(f"Start the conversation: say {roles.name}'s first line.")
            return "\n".join(parts)
        parts.append("The conversation so far:")
        for line in conversation.lines:
            learner = f"Learner{_shown(line, conversation)}"
            who = _said_by(line, conversation) if line.speaker == "them" else learner
            parts.append(f"{who}: {line.text}")
        asked = None
        if conversation.picture is not None:
            rules = rules_of(conversation.picture)
            parts.extend(rules.turn_parts(conversation.picture))
            asked = rules.next_line(conversation.picture) if rules.next_line else None
        if not may_ask_to_repeat(conversation):
            parts.append(
                "Don't ask the learner to say it again this time: answer what you made of their "
                "line as well as you can, and keep `repeat` false."
            )
        parts.append(asked or f"Say {_named(conversation)}'s next line.")
    return "\n".join(parts)


def unknown_words(line: str, checker: Checker, names: Iterable[str] = ()) -> list[str]:
    """The words in one of their lines that count as unknown, each once, in order. A name never does."""
    out: list[str] = []
    for token, is_name in segment_names(line, checker, names):
        if is_name or not is_word(token):
            continue
        if checker.status(token) != "known" and token not in out:
            out.append(token)
    return out


def _with_names(conversation: Conversation, line: dict[str, Any]) -> dict[str, Any]:
    """A line with the names in it: the ones Claude listed, and who the learner is talking with, which it
    can leave out."""
    roles, picture = line.get("roles"), conversation.picture
    sure = [
        roles["name"] if roles else conversation.roles.name if conversation.roles else "",
        picture.meeting.spelled if picture and picture.meeting else "",
    ]
    names = [n for n in dict.fromkeys([*line["names"], *sure]) if n and n in line["line"]]
    return {**line, "names": names}


def clean_line(answer: dict[str, Any]) -> dict[str, Any] | None:
    """Their line, its English, its glosses, its names and whether it ends the scene, trimmed; None without a
    line or with markup left in it. On a first turn, the roles too (None if they're missing)."""
    line, english = answer.get("line"), answer.get("english")
    if not isinstance(line, str) or not isinstance(english, str):
        return None
    line = " ".join(line.split())
    if not line or any(c in line for c in "|*~—"):
        return None
    glosses: dict[str, str] = {}
    for g in answer.get("glosses") or []:
        if not isinstance(g, dict):
            continue
        word, meaning = g.get("word"), g.get("english")
        if isinstance(word, str) and isinstance(meaning, str) and word.strip() and meaning.strip():
            glosses[word.strip()] = meaning.strip()[:MAX_CHARS]
    names = [n.strip() for n in answer.get("names") or [] if isinstance(n, str)]
    out: dict[str, Any] = {
        "line": line[:MAX_LINE],
        "english": english.strip()[:MAX_LINE],
        "glosses": glosses,
        "names": [n for n in names if n and n in line],
        "done": answer.get("done") is True and answer.get("repeat") is not True,
        "repeat": answer.get("repeat") is True and "you" not in answer,
    }
    if "you" in answer:
        roles = {k: answer.get(k) for k in ("you", "them", "name", "gender")}
        age = str(answer.get("age"))
        if not all(isinstance(v, str) and v.strip() for v in roles.values()):
            return None
        if roles["gender"] not in GENDERS:
            return None
        out["roles"] = _aged(
            {k: cast(str, v).strip()[:80] for k, v in roles.items()} | {"age": age}
        )
    changed = answer.get("changed")
    if isinstance(changed, str) and changed.strip():
        out["changed"] = " ".join(changed.split())[:MAX_CHANGED]
    for did in ("draw", "did", "used", "your_line"):
        if did in answer:
            out[did] = answer[did]  # as Claude gave it: `next_line` cleans the one it keeps
    return out


async def next_line(
    play: Play, entries: list[Entry], conversation: Conversation, checker: Checker
) -> tuple[dict[str, Any], list[str], Usage]:
    """Their next line, sent back once naming its unknown words when it has more than
    `MAX_UNKNOWN`. Returns the cleaned line, its unknown words and what both calls cost. A request
    to repeat that `may_ask_to_repeat` doesn't allow is kept as an ordinary line. In a lesson, most of the
    tutor's lines are ones she always says the same way, and cost nothing, as when a role-play is gone over."""
    if conversation.roles is None:
        conversation = _with_age(conversation)
    set_line = None
    if (picture := conversation.picture) is not None and picture.play:
        said = conversation.lines[-1].text if conversation.lines else None
        picture = acting.with_heard(picture, said)
        conversation = replace(conversation, picture=picture)
        set_line = acting.set_line(picture)
    elif picture is not None and picture.lesson and conversation.lines:
        picture = tutoring.with_heard(picture, conversation.lines[-1].text)
        conversation = replace(conversation, picture=picture)
        set_line = tutoring.set_line(picture, len(conversation.lines) // 2)
    elif picture is not None and picture.drill:
        said = conversation.lines[-1].text if conversation.lines else None
        picture = drilling.with_heard(picture, said)
        conversation = replace(conversation, picture=picture)
        set_line = drilling.set_line(picture)
    line, unknown, used = (
        (set_line, [], Usage())
        if set_line is not None
        else await _next_line(play, entries, conversation, checker)
    )
    if line["repeat"] and not may_ask_to_repeat(conversation):
        line = {**line, "repeat": False}
    if conversation.picture is not None:
        # A line that asks for theirs again understood nothing to act on.
        rules = rules_of(conversation.picture)
        did = rules.clean(None if line["repeat"] else line.get(rules.did), conversation.picture)
        hers = acting.judged(conversation.picture, did)
        if conversation.picture.drill:
            if conversation.lines:
                did = drilling.checked(conversation.picture, did, conversation.lines[-1].text)
            hers = drilling.line_of(conversation.picture, did, line) if set_line is None else None
            unknown = unknown if hers is None else []  # those of a line that isn't the one said
        line = {**line, **(hers or {}), rules.did: did}
        # A lesson ends where the phone has it end, or when the learner says goodbye; going over a role-play, with its
        # last line.
        at_table = (
            conversation.picture.play is not None and conversation.picture.play.part == "table"
        )
        done = (
            line["done"]
            and (
                not (conversation.picture.lesson or conversation.picture.drill)
                or did["heard"] == "other"
            )
            and not at_table
        )
        line["done"] = done or rules.over(did, conversation.picture)
    own = line.pop("your_line", None)
    if conversation.lines and (fixed := lowered(conversation.lines[-1].text, own)):
        line["your_line"] = fixed
    # Nobody has said anything right that wasn't understood.
    line["used"] = trying.read_used(
        None if line["repeat"] else line.get("used"), conversation.earlier, conversation.missing
    )
    return line, unknown, used


async def _next_line(
    play: Play, entries: list[Entry], conversation: Conversation, checker: Checker
) -> tuple[dict[str, Any], list[str], Usage]:
    raw, used = await play(entries, conversation, "")
    line = clean_line(raw)
    # A first turn sets the parts; without them the app can't carry on.
    if line is not None and conversation.roles is None and "roles" not in line:
        line = None
    if line is None:
        raise SituationFailed("Claude's line couldn't be used. Try again.", used)
    line, used = await _fit_gender(play, entries, conversation, line, used)
    line, used = await _fit_picture(play, entries, conversation, line, used)
    line = _with_names(conversation, line)
    unknown = unknown_words(line["line"], checker, line["names"])
    if len(unknown) <= MAX_UNKNOWN or _is_exact(conversation, line):
        return line, unknown, used
    feedback = (
        f"Your line used {len(unknown)} words outside the list: {', '.join(unknown)}. Say it again "
        f"with at most {MAX_UNKNOWN}, keeping it natural."
    )
    try:
        raw2, used2 = await play(entries, conversation, feedback)
    except SituationFailed as e:
        # The first line is still usable: keep it rather than lose the turn.
        return line, unknown, used + e.usage
    second = clean_line(raw2)
    total = used + used2
    if second is None or ("roles" in line and "roles" not in second):
        return line, unknown, total
    if _picture_problem(conversation, second) and not _picture_problem(conversation, line):
        return line, unknown, total
    second = _with_names(conversation, second)
    return second, unknown_words(second["line"], checker, second["names"]), total


def voice_in(conversation: Conversation, did: Any) -> VoiceSlot | None:
    """Whose voice a line is in, where Claude plays more than one person; None anywhere else, where
    it's the one in `roles`. `did` is what the line did in the picture."""
    picture = conversation.picture
    voice = rules_of(picture).voice if picture else None
    return voice(did, picture, conversation.language) if voice and picture else None


def _speaker_gender(conversation: Conversation, line: dict[str, Any]) -> str | None:
    if voice := voice_in(conversation, line.get("did")):
        return voice.removesuffix("2")
    roles = line.get("roles") or (conversation.roles and {"gender": conversation.roles.gender})
    return roles["gender"] if roles else None


async def _fit_gender(
    play: Play,
    entries: list[Entry],
    conversation: Conversation,
    line: dict[str, Any],
    used: Usage,
) -> tuple[dict[str, Any], Usage]:
    """A Thai line that uses the other gender's words (a man's ครับ said in a woman's voice) is
    sent back once. When it still doesn't fit on a first turn, the speaker's gender follows the
    line, so the voice at least matches what is said; a later turn keeps the line, since the
    speaker's gender is already set."""
    gender = _speaker_gender(conversation, line)
    wrong = wrong_gender_words(conversation.language, line["line"], gender or "")
    if not wrong:
        return line, used
    who = "a man" if gender == "male" else "a woman"
    feedback = (
        f"Your line used {wrong[0]}, which doesn't fit {who}. You are {who}: say it again "
        + ("with ผม and ครับ." if gender == "male" else "with ดิฉัน, ค่ะ and คะ.")
    )
    try:
        raw2, used2 = await play(entries, conversation, feedback)
    except SituationFailed as e:
        return line, used + e.usage
    second = clean_line(raw2)
    total = used + used2
    if second is not None and ("roles" in line) == ("roles" in second):
        if "roles" in second:
            second["roles"]["gender"] = line["roles"]["gender"]
        # Where there are two people, it can be the other one's line the second time.
        now = _speaker_gender(conversation, second)
        if not wrong_gender_words(conversation.language, second["line"], now or ""):
            return second, total
        line = second
    if "roles" in line:
        line["roles"]["gender"] = "female" if gender == "male" else "male"
    return line, total


def _picture_problem(conversation: Conversation, line: dict[str, Any]) -> str:
    """What a line says of a picture that can't be so, in a game with one; "" when it all can."""
    if conversation.picture is None or line["repeat"]:
        return ""
    rules = rules_of(conversation.picture)
    return rules.problem(line.get(rules.did), conversation.picture) or rules.said_wrong(
        line["line"], conversation.picture
    )


def _is_exact(conversation: Conversation, line: dict[str, Any]) -> bool:
    picture = conversation.picture
    return picture is not None and rules_of(picture).exact(line.get("did"), picture)


async def _fit_picture(
    play: Play,
    entries: list[Entry],
    conversation: Conversation,
    line: dict[str, Any],
    used: Usage,
) -> tuple[dict[str, Any], Usage]:
    """A line that says something of the picture that isn't so, or can't be, is sent back once."""
    feedback = _picture_problem(conversation, line)
    if not feedback:
        return line, used
    try:
        raw2, used2 = await play(entries, conversation, feedback)
    except SituationFailed as e:
        return line, used + e.usage
    second = clean_line(raw2)
    total = used + used2
    fits = second is not None and not wrong_gender_words(
        conversation.language, second["line"], _speaker_gender(conversation, second) or ""
    )
    return (second, total) if second is not None and fits else (line, total)


_SETUP = """\
You are setting up a spoken conversation for a learner of {language} to practice. The situation:
{scene}. The learner will say the first line, and the other person will answer. Choose the two
parts the situation calls for (`you`: the learner's, like "a customer"; `them`: the other person's,
like "a fruit seller"), and a first name and gender for the other person. Then write `opening`: one
or two short plain English sentences to the learner, starting with You or Your, saying where they
are, what they want there, and what to do first ("You're at Nok's stall and want fruit for tonight.
Get her attention and say what you're looking for."). It gives them a reason to speak and leaves the
words to them: never write a line for them to say, in {language} or in English, and use no
{language} words but names. Under {limit} characters. No em dashes.
"""


def setup_system(conversation: Conversation) -> str:
    """The prompt for a scene the learner starts."""
    text = _SETUP.format(
        language=LANGUAGES[conversation.language].name,
        scene=conversation.scene,
        limit=MAX_OPENING,
    )
    text += _age_ask(conversation).replace("Be ", "Make the other person ")
    if _variety(conversation.language):
        text += f" {_variety(conversation.language)}"
    if conversation.tutor:
        text += (
            "The situation is a topic from the learner's own life, which they are talking through with"
            ' someone in the language: `you` is "a learner" and `them` is "the person you\'re talking'
            ' with". The opening says who they are meeting and asks them to say hello and start on the'
            " topic. Never make up anything about their life.\n"
        )
    if conversation.focus is not None:
        text += (
            f"The learner is practicing this structure: {_focus_text(conversation.focus)}. Pick a "
            "reason to speak that gives them a natural chance to use it, and never name it.\n"
        )
    if conversation.words:
        text += (
            f"The learner is rehearsing these words: {'; '.join(conversation.words)}. Pick a reason to "
            "speak where some of them would come up, and never list or quote them.\n"
        )
    return text


def clean_setup(answer: dict[str, Any]) -> dict[str, Any] | None:
    """The parts and what the learner is told, trimmed; None when either is missing."""
    roles = {k: answer.get(k) for k in ("you", "them", "name", "gender")}
    age = str(answer.get("age"))
    opening = answer.get("opening")
    if not all(isinstance(v, str) and v.strip() for v in roles.values()):
        return None
    if roles["gender"] not in GENDERS or not isinstance(opening, str) or not opening.strip():
        return None
    return {
        "roles": _aged({k: cast(str, v).strip()[:80] for k, v in roles.items()} | {"age": age}),
        "opening": " ".join(opening.replace("—", ", ").split())[:MAX_OPENING],
    }


async def set_up(ask: SetUp, conversation: Conversation) -> tuple[dict[str, Any], Usage]:
    """Who is who, and what the learner is told before speaking first: {roles, opening}."""
    conversation = _with_age(conversation)
    raw, used = await ask(conversation)
    setup = clean_setup(raw)
    if setup is None:
        raise SituationFailed("Claude couldn't set the scene. Try again.", used)
    return setup, used


# Before a line the learner said before feedback they've already had on this conversation.
CHECKED = "Learner (checked before)"


def feedback_message(conversation: Conversation) -> str:
    roles = conversation.roles
    parts = [
        f"Language: {LANGUAGES[conversation.language].name}",
        f"Situation: {rules_of(conversation.picture).situation}"
        if conversation.picture is not None
        else f"Situation: {conversation.scene}",
    ]
    if roles is not None:
        name = f", {roles.name}" if _named(conversation) == roles.name else ""
        parts.append(f"The learner was {roles.you}; their partner was {roles.them}{name}.")
        if roles.age in AGES:
            parts.append(f"Their partner was {AGES[roles.age]} the learner.")
    if conversation.opening:
        parts.append(f"What the learner was told before speaking first: {conversation.opening}")
    if conversation.friend and conversation.remember and conversation.memory:
        parts.append("What the friend already remembered about the learner:")
        parts.extend(f"- {m}" for m in conversation.memory)
    if conversation.friend and conversation.last_night:
        parts.extend(last_night.feedback_parts(conversation.last_night))
    parts.append("The conversation:")
    judged = to_check(conversation)
    for i, line in enumerate(conversation.lines):
        if line.speaker == "you":
            who = f"Learner line {i}" if i in judged else CHECKED
            who += _shown(line, conversation, "their partner")
            who += f" {TYPED}" if line.typed else ""
        else:
            who = _said_by(line, conversation)
        parts.append(f"{who}: {line.text}{' ' + REPEAT_MARK if line.repeat else ''}")
    if conversation.picture is not None:
        picture, rules = conversation.picture, rules_of(conversation.picture)
        shown = shown_things(conversation)
        parts.extend(describing.called_parts(tuple(rules.word_of(t, picture) for t in shown)))
        parts.extend(rules.feedback_parts(picture))
    return "\n".join(parts)


def shown_things(conversation: Conversation) -> tuple[str, ...]:
    """What in the picture the learner showed or pointed at in the lines being judged, each once."""
    lines = conversation.lines[conversation.check_from :]
    return tuple(dict.fromkeys(ln.about for ln in lines if ln.about))


def to_check(conversation: Conversation) -> set[int]:
    """The learner's lines to judge, by index: all of them, or in a conversation picked up again
    from a point, the ones from there. Not the ones a lesson put right as they were said."""
    lesson = conversation.picture.lesson if conversation.picture else None
    settled = lesson.settled if lesson else ()
    return {
        i
        for i, ln in enumerate(conversation.lines)
        if ln.speaker == "you" and i >= conversation.check_from and i not in settled
    }


def clean_misheard(raw: object, own: str, fixed: str) -> list[dict[str, str]]:
    """The words the phone probably wrote down wrong in a line, so the app doesn't color them as mistakes:
    those that are in the line, each with the word it was taken for where that's in the correction."""
    out: list[dict[str, str]] = []
    for item in raw if isinstance(raw, list) else []:
        wrote, said = (
            (item.get("wrote"), item.get("said")) if isinstance(item, dict) else (None, None)
        )
        if not isinstance(wrote, str) or not isinstance(said, str):
            continue
        wrote, said = " ".join(wrote.split()), " ".join(said.split())
        if not wrote or wrote == said or wrote not in " ".join(own.split()) or said not in fixed:
            continue
        out.append({"wrote": wrote, "said": said})
    return out


def line_words(raw: Any, own: str, taken: set[str], checker: Checker) -> list[dict[str, str]]:
    """The words a corrected line needed, shown under it: none that's already known, that the learner
    had in the line, or that's under an earlier line. Adds the ones kept to `taken`."""
    had = {token.casefold() for token in checker.segment(own)}
    out: list[dict[str, str]] = []
    for item in raw if isinstance(raw, list) else []:
        if len(out) == MAX_LINE_WORDS or not isinstance(item, dict):
            continue
        word, english = item.get("word"), item.get("english")
        if not isinstance(word, str) or not isinstance(english, str):
            continue
        word, english = word.strip(), " ".join(english.replace("—", ", ").split())
        key = word.casefold()
        if not word or not english or key in taken or key in had or checker.status(word) == "known":
            continue
        taken.add(key)
        out.append({"word": word, "english": english[:MAX_CHARS]})
    return out


def clean_feedback(
    answer: dict[str, Any], conversation: Conversation, checker: Checker
) -> dict[str, Any]:
    """Each of the learner's lines with its verdict, corrected version and note (lines Claude said
    nothing of left out) with the words its correction needed (`new_words`), and the other words
    worth adding: each one kept only if it isn't already known, and, if heard, if it was in one of
    their lines."""
    theirs = " ".join(ln.text for ln in conversation.lines if ln.speaker == "them").casefold()
    yours = to_check(conversation)
    lines: list[dict[str, Any]] = []
    seen: set[int] = set()
    for item in answer.get("lines") or []:
        if not isinstance(item, dict):
            continue
        index, verdict = item.get("index"), item.get("verdict")
        corrected, note = item.get("corrected"), item.get("note")
        if not isinstance(index, int) or index not in yours or index in seen:
            continue
        if verdict not in VERDICTS or not isinstance(corrected, str) or not isinstance(note, str):
            continue
        own = conversation.lines[index].text
        heard, meant = item.get("heard"), item.get("meant")
        english = item.get("corrected_english")
        heard = " ".join(heard.split()) if isinstance(heard, str) else ""
        fixed = " ".join(corrected.split())
        if verdict == "almost" and only_stumbled(conversation.language, heard or own, fixed):
            # Said twice while thinking of the next word: asked for as right, and sometimes isn't given as it.
            verdict, note = "right", ""
        spoken = not conversation.lines[index].typed
        if (
            verdict != "right"
            and spoken
            and only_spelled(conversation.language, heard or own, fixed)
        ):
            verdict, note = "right", ""
        if verdict == "right":
            fixed = own
        if not fixed or "—" in fixed:
            continue
        seen.add(index)
        misheard = [] if verdict == "right" else clean_misheard(item.get("misheard"), own, fixed)
        # Nothing was wrong but what the phone wrote, so it counts as right and there's nothing to practice.
        phones = only_misheard(conversation.language, own, fixed, misheard)
        lines.append(
            {
                "index": index,
                "verdict": verdict,
                "corrected": fixed,
                "note": note.strip()[:MAX_CHARS],
                # Empty when it is only the line again, so the screen shows it only when it adds something.
                "heard": "" if heard == " ".join(own.split()) else heard,
                "meant": meant.strip()[:MAX_CHARS] if isinstance(meant, str) else "",
                # Of the corrected line: a right one is `meant` again, so it has none.
                "corrected_english": english.strip()[:MAX_CHARS]
                if isinstance(english, str) and verdict != "right"
                else "",
                "misheard": misheard,
                "only_misheard": phones,
                "mistake": None
                if verdict == "right" or phones
                else mistake_of(item, heard or own, conversation.language),
            }
        )
    words: list[dict[str, str]] = []
    # A thing the learner asked the name of is given by itself, known or not.
    called = describing.clean_called(answer.get("called"), shown_things(conversation))
    taken = {c["word"].casefold() for c in called}
    # Not left out of `words` below: an app that doesn't know `new_words` still lists them there.
    under = set(taken)
    lines.sort(key=lambda x: x["index"])
    raw_words = {
        item.get("index"): item.get("new_words")
        for item in reversed(answer.get("lines") or [])
        if isinstance(item, dict) and isinstance(item.get("index"), int)
    }
    for judged_line in lines:
        if judged_line["verdict"] == "right" or judged_line["only_misheard"]:
            continue
        own = conversation.lines[judged_line["index"]].text
        if new := line_words(raw_words.get(judged_line["index"]), own, under, checker):
            judged_line["new_words"] = new
    for item in answer.get("words") or []:
        if not isinstance(item, dict):
            continue
        word, english, why = item.get("word"), item.get("english"), item.get("why")
        if (
            not isinstance(word, str)
            or not isinstance(english, str)
            or why not in ("asked", "heard")
        ):
            continue
        word, english = word.strip(), english.strip()
        key = word.casefold()
        if not word or not english or key in taken or checker.status(word) == "known":
            continue
        if why == "heard" and key not in theirs:
            continue
        taken.add(key)
        words.append({"word": word, "english": english[:MAX_CHARS], "why": cast(str, why)})
    out: dict[str, Any] = {
        "lines": lines,
        "words": words[:MAX_WORDS],
    }
    address = answer.get("address")
    if isinstance(address, str) and address.strip():
        out["address"] = " ".join(address.replace("—", ", ").split())[:MAX_ADDRESS]
    if conversation.friend and conversation.remember:
        out["remember"] = clean_remember(answer.get("remember"), conversation.memory)
    if conversation.picture is not None:
        out["said"] = describing.clean_said(answer.get("said"), conversation.picture)
        out["called"] = called
        if conversation.picture.stall:
            pointed = {i: ln.text for i in yours if (ln := conversation.lines[i]).about}
            out["named"] = selling.clean_named(answer.get("named"), pointed)
        if conversation.picture.meeting:
            out["mixed"] = meeting.clean_mixed(answer.get("mixed"), conversation.picture)
    return out


def judged_of(raw: Any, earlier: tuple[Correction, ...]) -> dict[int, Judged]:
    """How each earlier mistake went, by its id. One Claude said nothing usable of never came up."""
    said: dict[int, Judged] = {}
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict):
            continue
        outcome = next((o for o in OUTCOMES if o == item.get("outcome")), None)
        number, line = item.get("number"), item.get("line")
        if outcome and isinstance(number, int) and number not in said:
            said[number] = Judged(outcome, line if isinstance(line, int) else None)
    return {c.id: said.get(i, Judged("unused")) for i, c in enumerate(earlier, 1)}


def corrections_of(
    feedback: dict[str, Any], conversation: Conversation
) -> dict[int, NewCorrection]:
    """The lines worth keeping from cleaned feedback, by their place: those with a mistake Claude named. A line
    written in Latin letters is kept as it was heard, in the language's script, since the mistake is
    in what was said and not in how it was spelled."""
    return {
        ln["index"]: NewCorrection(
            ln["heard"] or conversation.lines[ln["index"]].text,
            ln["corrected"],
            ln["corrected_english"],
            ln["note"],
            ln["mistake"],
        )
        for ln in feedback["lines"]
        if ln["mistake"] is not None
    }


def clean_remember(raw: Any, memory: tuple[str, ...]) -> list[str]:
    """What's worth remembering from a conversation: each a sentence, trimmed and under
    `MAX_MEMORY_LINE`, none already remembered or given twice, none with an em dash, at most
    `MAX_NEW_MEMORY`."""
    seen = {" ".join(m.split()).casefold() for m in memory}
    out: list[str] = []
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, str):
            continue
        text = " ".join(item.split())
        key = text.casefold()
        if not text or len(text) > MAX_MEMORY_LINE or "—" in text or key in seen:
            continue
        seen.add(key)
        out.append(text)
    return out[:MAX_NEW_MEMORY]


async def ask_claude(
    client: anthropic.AsyncAnthropic,
    system: list[BetaTextBlockParam] | str,
    messages: list[dict[str, Any]],
    schema: dict[str, Any],
    max_tokens: int,
) -> tuple[dict[str, Any], Usage]:
    output_config: BetaOutputConfigParam = {
        "effort": "medium",
        "format": {"type": "json_schema", "schema": schema},
    }
    try:
        response = await client.beta.messages.create(
            model=MODEL,
            max_tokens=max_tokens,
            system=system,
            messages=cast(list[BetaMessageParam], messages),
            output_config=output_config,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
    except anthropic.APIError as e:
        raise SituationFailed(didnt_answer(e, ". Try again in a moment.")) from e
    used = usage_of(response)
    try:
        text = answer_text(response)
    except CutOff as e:
        raise SituationFailed(CUT_OFF, used) from e
    except NoAnswer as e:
        raise SituationFailed("Claude didn't answer. Try again in a moment.", used) from e
    try:
        answer = json.loads(text)
    except json.JSONDecodeError as e:
        raise SituationFailed("Claude's answer couldn't be read. Try again.", used) from e
    if not isinstance(answer, dict):
        raise SituationFailed("Claude's answer couldn't be read. Try again.", used)
    return answer, used


def claude_play(client: anthropic.AsyncAnthropic) -> Play:
    async def play(
        entries: list[Entry], conversation: Conversation, feedback: str
    ) -> tuple[dict[str, Any], Usage]:
        intro = play_intro(conversation)
        # The scene is fixed for a conversation and the word list for a snapshot, so both are cached
        # from the second turn on; the conversation, which grows, is the message.
        system: list[BetaTextBlockParam] = [
            {
                "type": "text",
                "text": intro + word_list(entries),
                "cache_control": {"type": "ephemeral"},
            }
        ]
        messages: list[dict[str, Any]] = [
            {"role": "user", "content": conversation_message(conversation)}
        ]
        if feedback:
            messages.append({"role": "user", "content": feedback})
        if conversation.roles is None:
            schema = START_SCHEMA
        elif chooses_change(conversation):
            schema = AGAIN_SCHEMA
        elif conversation.picture is not None:
            schema = turn_schema(TURN_SCHEMA, conversation.picture)
        else:
            schema = TURN_SCHEMA
        schema = trying.with_used(schema, is_trying(conversation))
        schema = with_own_line(schema, conversation)
        return await ask_claude(client, system, messages, schema, MAX_TOKENS)

    return play


def claude_feedback(client: anthropic.AsyncAnthropic) -> GiveFeedback:
    async def give(conversation: Conversation) -> tuple[dict[str, Any], Usage]:
        messages = [{"role": "user", "content": feedback_message(conversation)}]
        system = feedback_system(conversation)
        schema = feedback_schema(conversation)
        return await ask_claude(client, system, messages, schema, FEEDBACK_TOKENS)

    return give


def claude_setup(client: anthropic.AsyncAnthropic) -> SetUp:
    async def ask(conversation: Conversation) -> tuple[dict[str, Any], Usage]:
        messages = [{"role": "user", "content": "Set the scene."}]
        return await ask_claude(
            client, setup_system(conversation), messages, SETUP_SCHEMA, SETUP_TOKENS
        )

    return ask
