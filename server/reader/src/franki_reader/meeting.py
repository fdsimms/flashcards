"""At the bar (docs/read-and-listen/architecture.md, Situations, "Meeting someone"): the learner gets
to know someone they've never met, over a drink, for as long as they like.

The conversation is open, so the phone fixes the five facts there are to find out before it starts and
sends them with every turn: that keeps the person the same from line to line, and lets the phone show
what has come up. Each line says what it told the learner and what it took them to have said of themselves.
What the person understood is shown to the learner, so a word taken for another is theirs to notice and put
right. Someone the learner has met here before is regulars.py's, which shares most of this.

An app from before 2 January 2027 also sends the language's friend, who walks in partway and is told about
the person from memory (`Meeting.friend`, `FRIEND` and everything that goes by them). That can go once no
phone has such a build: now the learner calls the friend afterwards (last_night.py).
"""

import random
import re
from collections.abc import Callable
from dataclasses import replace
from typing import Any, cast

from franki_speech.icons import drawing_names, drawing_of

from franki_reader import ordering
from franki_reader.describing import FOLLOW_UP, SPOKEN, Picture, Rules
from franki_reader.languages import LANGUAGES, VOICE_SLOTS, Code, VoiceSlot
from franki_reader.strangers import FACTS, Fact, Meeting

MAX_LINES = 80  # lines in a conversation here: it goes on longer than the others (situations.py)
MAX_WHAT = 40  # characters in what somebody is or has
MAX_ABOUT = 20
MAX_SAID = 90  # and in the sentence that says what was understood of the learner
MAX_HEARD = 3  # things one line of the learner's tells of them
MAX_AT_ONCE = 2  # facts one line may tell
MOODS = ("talking", "laughing", "surprised", "sorry")

INTRO = """\
You play the people a learner of {language} meets on a night out, as practice. {meets}

Talk the way people do at a bar: relaxed and warm, in short, natural spoken lines of one or two short
sentences, never a lesson, never English. React to what the learner just said before anything else. Ask
at most one question in a line, and never stack questions.
{follow_up} Use words from the list (in any of their
forms) wherever you can; where you need a word that isn't in it, use it. `glosses` gives the English of
every word in your line that isn't in the list, however common the word is (a tap on a word with no
gloss shows no meaning), as a few words for the sense it has in your line.

It's an open conversation, so go wherever the learner takes it. Each message says what {name} is like:
let that show in every line {name} says, in what they say and how, without making a line longer or
harder to follow. It says how everyone looks, what they wear, and what there is on the table to drink and
to eat, all of which the learner sees in a picture. Answer a question or a kind word about it as it is
there, and never have anyone wear, drink or eat anything that isn't. The food is for everyone: {name} may
offer some or say how it is, and the learner may ask for some or what it's called. {finding}{with_friend}

`did` is what the learner's last line and your answer to it did. Leave every list in it empty when there
was nothing of its kind.
{telling}
- `heard`: what the learner has just told of themselves, as you understood it. Go by the words they said
and not by what they may have meant: when they say a horse, you understood a horse, and you react to it
as anyone would. `about` is one English word for what it's about (name, from, work, pet, family, food),
the same one as before when it changes something you had understood. `what` is the thing itself in English,
in one to four words, as a picture would show it ("a horse", "Boston", "two sisters"). `said` is the same
as one short English sentence to the learner ("You have a horse.", "You're from Boston."). `picture` is the
drawing from the list below that shows just that, and "" when none does. `fixed` is true when they are
putting right something you had understood wrong.
{introduced}- `mood`: how the one speaking looks.
Never end the conversation yourself. Only when the learner says goodbye, say goodbye and set `done`.

{ordering}

The learner may write an English word in [brackets] for a word they don't know: carry on as a helpful
person would, and where it's natural, use the {language} word for it in your reply. They may also ask how
to say something, with the word in English: in [brackets], or spelled the way it sounds in {language},
since a phone may be writing down what they say. That is a good line, never an unclear one. Say the
{language} word in one short, natural sentence, then carry on so that they need it.

The drawings there are: {drawings}.
{spoken}"""


# What's said of somebody new, in the places of INTRO. regulars.py has its own for someone met before.
NEW = {
    "meets": """\
You are {name},
sitting near them at a bar. The two of you have never met, and you get talking. Each message says where
things stand.""",
    "finding": """\
It also gives five
facts about {name}: they never change, and nothing you say may go against them. Anything else about
{name} (a brother, a trip, where they live now) you make up when it comes up. Keep it ordinary, and keep
to what you said before.
The learner is there to find the five facts out, so leave them to be asked about. Tell one when the
learner asks for it, in whatever words, or when it's the natural answer to what they said, and only that
one. When the talk stalls (nothing asked, and nothing left to say about what they told you), say something
about your day or your evening that makes one of them easy to ask about, such as "What a long shift" for
what you do.
Be as curious about the learner, about what they've told you first. Their name, where they're from, what
they do, pets, family, food and plans come up as the talk gets to them, never as a list to get through, and
never ask for something you already know.""",
    "with_friend": "",
    "telling": "- `told`: which of the five facts your line tells the learner, when {name} is the one speaking.",
    "introduced": "",
}


def introduced(now: str = "") -> str:
    """The bullets for what the friend is told, and who says a line, once the friend is there."""
    return f"""\
- `introduced`, once the friend is there: what the learner has just told the friend about {{name}}. `fact` is
which of the five, `what` is what they said it is, in English, and `right` is whether that's so{now}. Another
word for the same thing, or a less exact one, is right. `picture` is as above.
- `who`, once the friend is there: who says your line, "stranger" for {{name}} or "friend".
"""


# The same with the friend walking in, for an app from before 2 January 2027.
FRIEND = {
    **NEW,
    "meets": """\
First you are {name},
sitting near them at a bar. The two of you have never met, and you get talking. Later a friend of the
learner's walks in, and the learner introduces {name} to that friend from memory. Then you play both of
them. Each message says who is there and where things stand.""",
    "with_friend": """

When the friend is there, they know the learner well and have never met {name}. They want to hear about
{name} from the learner: the friend reacts to each thing, and asks the learner for one that is missing
("And what does she do?") without saying what it is. The bar is loud, so the friend doesn't catch what
{name} says to the learner. The friend speaks, unless the learner got something about {name} wrong or asked
{name} something: then {name} does, and puts it right kindly ("Not a doctor. A nurse!") or says it again.
One of the five is true of the friend too. Nobody knows that yet, so when the learner tells the friend
that one, the friend is delighted: "Me too!\"""",
    "introduced": introduced(),
}


def intro(language: str, name: str, parts: dict[str, str] = NEW) -> str:
    return INTRO.format(
        language=language,
        name=name,
        ordering=ordering.intro(name, friend=bool(parts["with_friend"])),
        drawings=", ".join(sorted(drawing_names())),
        follow_up=FOLLOW_UP,
        spoken=SPOKEN.format(language=language),
        **{place: text.format(name=name) for place, text in parts.items()},
    )


def meeting_of(picture: Picture) -> Meeting:
    """Who a game at the bar always has (routes/situations.py refuses one without)."""
    if picture.meeting is None:
        raise ValueError("a bar with nobody in it")
    return picture.meeting


FACT_SCHEMA: dict[str, Any] = {"type": "string", "enum": list(FACTS)}


def each(properties: dict[str, Any]) -> dict[str, Any]:
    """A list of things with these properties, all of them there."""
    return {
        "type": "array",
        "items": {
            "type": "object",
            "properties": properties,
            "required": list(properties),
            "additionalProperties": False,
        },
    }


def did_schema(picture: Picture) -> dict[str, Any]:
    said = {"what": {"type": "string"}, "picture": {"type": "string"}}
    properties: dict[str, Any] = {
        "told": {"type": "array", "items": FACT_SCHEMA},
        "heard": each(
            {
                "about": {"type": "string"},
                "what": {"type": "string"},
                "said": {"type": "string"},
                "picture": {"type": "string"},
                "fixed": {"type": "boolean"},
            }
        ),
        "mood": {"type": "string", "enum": list(MOODS)},
    }
    m = meeting_of(picture)
    who = ["stranger", *(["friend"] if m.here != "no" else []), *(["waiter"] if m.menu else [])]
    if m.here != "no":
        properties["introduced"] = each({"fact": FACT_SCHEMA, **said, "right": {"type": "boolean"}})
    if len(who) > 1:
        properties["who"] = {"type": "string", "enum": who}
    if m.menu:
        properties.update(ordering.schema(m.menu, friend=bool(m.friend)))
    return {
        "type": "object",
        "properties": properties,
        "required": list(properties),
        "additionalProperties": False,
    }


# ==== where things stand, in words ====


def facts_said(facts: list[Fact], name: str) -> str:
    """Which of the five, without saying what they are."""
    said: dict[Fact, str] = {
        "name": f"{name}'s name",
        "from": f"where {name} is from",
        "work": f"what {name} does",
        "loves": f"something {name} loves",
        "hates": f"something {name} can't stand",
    }
    return ", ".join(said[f] for f in facts)


def people(picture: Picture, language: Code) -> str:
    """Who is who, in place of one partner's part."""
    m = meeting_of(picture)

    thai = {"male": "ผม and ครับ", "female": "ค่ะ and คะ"}

    def one(name: str, gender: str, more: str = "") -> str:
        says = f", who says {thai[gender]}" if language == "th" else ""
        return f"{name} is a {'woman' if gender == 'female' else 'man'}{more}{says}."

    parts = [
        one(f"{m.name} ({m.spelled})" if m.spelled != m.name else m.name, m.gender, f" {m.age}"),
        f"What {m.name} is like: {m.manner}.",
        f"How {m.name} looks: {m.looks}.",
    ]
    if m.here != "no":
        parts.append(one(f"The learner's friend {m.friend}", m.friend_gender))
        parts.append(f"How {m.friend} looks: {m.friend_looks}.")
    if m.menu:
        gender = waiter_voice(m, language).removesuffix("2")
        parts.append(one("The waiter", gender))
    parts.append(f"On the table: {m.table}.")
    return " ".join(parts)


def turn_parts(
    picture: Picture, evening: Callable[[Meeting], list[str]] | None = None
) -> list[str]:
    m = meeting_of(picture)
    parts = (evening or _evening)(m)
    if m.menu:
        parts.extend(ordering.turn_parts(m.menu, m))
    return parts


def the_facts(m: Meeting) -> list[str]:
    return [
        f"The five facts about {m.name}:",
        f"- name: {m.name}",
        f"- from: {m.facts['from']}",
        f"- work: {m.facts['work']}",
        f"- something {m.name} loves: {m.facts['loves']}",
        f"- something {m.name} can't stand: {m.facts['hates']}",
    ]


def alone(m: Meeting, left: int) -> list[str]:
    """It goes on for as long as the learner likes, and nobody else comes."""
    parts: list[str] = []
    if not left:
        parts.append(
            "The learner knows all five, and that ends nothing. Talk on about the two of you and whatever "
            "comes up, for as long as they like."
        )
    if ordering.still_to_pay(m.menu):
        parts.append(
            f"What they ordered isn't paid for. When the learner says goodbye, {m.name} says kindly, once, "
            "that they should ask for the check first, and `done` stays false. If they say goodbye again, "
            "let them go."
        )
    return parts


def coming_over(m: Meeting, left: int) -> list[str]:
    """What's to come, with so many facts still to be found out. With a friend, that they come over soon."""
    if not m.friend:
        return alone(m, left)
    if not m.soon and left > 1:
        return []
    when = "S" if m.soon or not left else "If your line tells them that, s"
    stop = "omeone is about to come over, so ask nothing in your line: leave it at a good point to stop."
    return [when + stop]


def told_wrong(m: Meeting) -> list[str]:
    return [
        f"They got {facts_said([t.fact], m.name)} wrong, and haven't said it right since: {t.what}."
        for t in m.told
        if not t.right
    ]


def ending(m: Meeting, left: int) -> list[str]:
    """How it comes to an end, with so many facts still to be told."""
    parts: list[str] = []
    if ordering.still_to_pay(m.menu):
        parts.append(
            f"Once {m.friend} knows the last of them, {m.friend} says it's getting late and suggests asking "
            "for the check, which the learner does."
        )
    elif left:
        parts.append(
            "When their last line tells the last of these, say a line that ends it well for the three of "
            "you, such as doing something together that fits what you have in common."
        )
    return parts


def _evening(m: Meeting) -> list[str]:
    """Who knows what of whom, and what's to come."""
    parts = the_facts(m)
    if m.heard:
        heard = "; ".join(f"`{h.about}`: {h.what}" for h in m.heard)
        parts.append(
            f"What {m.name} has understood about the learner (before their last line): {heard}."
        )
    else:
        parts.append(f"{m.name} knows nothing about the learner yet.")
    if m.here == "no":
        left = [f for f in FACTS if f not in m.known]
        if m.known:
            parts.append(f"The learner knows {facts_said(list(m.known), m.name)}.")
        if left:
            parts.append(f"The learner doesn't know yet: {facts_said(left, m.name)}.")
        return [*parts, *coming_over(m, len(left))]
    friend = f"The learner's friend {m.friend}"
    if m.here == "now":
        parts.append(
            f"{friend} has just walked in and come over, and hasn't said anything yet. It's "
            f"{m.friend}'s line: glad to see the learner (by name, if {m.name} knows it), and asking who "
            "this is."
        )
        return parts
    right = [t.fact for t in m.told if t.right]
    left = [f for f in FACTS if f not in right]
    likes = "loves" if m.shared == "loves" else "can't stand"
    parts.append(
        f"{friend} is there. True of {m.friend} too: {m.friend} {likes} {m.facts[m.shared]}."
    )
    parts.append(
        f"The learner has told {m.friend} (before their last line): {facts_said(right, m.name)}."
        if right
        else f"The learner hasn't told {m.friend} anything about {m.name} yet."
    )
    parts.extend(told_wrong(m))
    if not left:
        parts.append(f"{m.friend} knows all five now, so nothing more has to be asked.")
    else:
        parts.append(f"Still to tell {m.friend}: {facts_said(left, m.name)}.")
    return [*parts, *ending(m, len(left))]


def next_line(picture: Picture) -> str:
    m = meeting_of(picture)
    if m.here == "now":
        return f"Say {m.friend}'s first line."
    if m.menu is None:
        both = f"Say the next line, {m.friend}'s or {m.name}'s."
        return both if m.here == "yes" else f"Say {m.name}'s next line."
    people = f"{m.friend}'s, {m.name}'s" if m.here == "yes" else f"{m.name}'s"
    return f"Say the next line, {people} or the waiter's."


# ==== what a line did ====


def items_of(raw: Any, key: str) -> list[dict[str, Any]]:
    value = raw.get(key) if isinstance(raw, dict) else None
    return [x for x in value if isinstance(x, dict)] if isinstance(value, list) else []


def told_in(raw: Any) -> list[Fact]:
    value = raw.get("told") if isinstance(raw, dict) else None
    return [f for f in FACTS if isinstance(value, list) and f in value]


def what_of(item: dict[str, Any]) -> dict[str, Any]:
    """What was said, and the drawing for it that the app is sent; {} when it says nothing."""
    what = item.get("what")
    text = " ".join(what.split())[:MAX_WHAT] if isinstance(what, str) else ""
    if not text or any(c in text for c in "—|*"):
        return {}
    name = item.get("picture")
    drawing = drawing_of(name) if isinstance(name, str) and name else None
    return {"what": text, **({"picture": drawing} if drawing else {})}


def _introduced(raw: Any) -> list[dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for item in items_of(raw, "introduced"):
        said = what_of(item)
        if item.get("fact") in FACTS and said:
            out[item["fact"]] = {"fact": item["fact"], **said, "right": item.get("right") is True}
    return list(out.values())


SAID = re.compile(r"You(r|'re|'ve|'d|'ll)? [^—|*]+[.!]")


def _as_sentence(said: Any) -> dict[str, Any]:
    """What was understood as a sentence to the learner, or {} for the phone to put together itself."""
    text = " ".join(said.replace("’", "'").split()) if isinstance(said, str) else ""
    return {"said": text} if len(text) <= MAX_SAID and SAID.fullmatch(text) else {}


def _heard(raw: Any) -> list[dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for item in items_of(raw, "heard"):
        about, said = item.get("about"), what_of(item)
        if isinstance(about, str) and about.strip() and said:
            key = about.strip().lower()[:MAX_ABOUT]
            fixed = {"fixed": True} if item.get("fixed") is True else {}
            out[key] = {"about": key, **said, **_as_sentence(item.get("said")), **fixed}
    return list(out.values())[:MAX_HEARD]


def who_speaks(raw: Any, picture: Picture) -> str:
    """Who says a line: the person met until the friend walks in, whose line comes first then, or the
    waiter where there's a menu."""
    m = meeting_of(picture)
    here, said = m.here, raw.get("who") if isinstance(raw, dict) else None
    if said == "waiter" and m.menu and here != "now":
        return "waiter"
    if here == "no":
        return "stranger"
    return "stranger" if here == "yes" and said == "stranger" else "friend"


def problem(raw: Any, picture: Picture) -> str:
    m = meeting_of(picture)
    if len(told_in(raw)) > MAX_AT_ONCE:
        return (
            "That's more about yourself than anyone says at once. Tell them only what they asked, and "
            "leave the rest for them to ask about."
        )
    if m.menu and (bad := ordering.problem(raw, m.menu, m, who_speaks(raw, picture))):
        return bad
    wrong = [i for i in _introduced(raw) if not i["right"]]
    if m.here == "yes" and wrong and who_speaks(raw, picture) != "stranger":
        fact = cast(Fact, wrong[0]["fact"])
        return (
            f"The learner got {facts_said([fact], m.name)} wrong, so {m.name} answers, and not {m.friend}: put it right "
            'kindly, and set `who` to "stranger".'
        )
    return ""


def clean(raw: Any, picture: Picture) -> dict[str, Any]:
    """What a line did, as the phone is sent it."""
    m = meeting_of(picture)
    mood = raw.get("mood") if isinstance(raw, dict) else None
    who = who_speaks(raw, picture)
    table = ordering.clean(raw, m.menu, who) if m.menu else {}
    told = told_in(raw) if who == "stranger" else []
    if "refused" in table and "hates" not in told:
        told = [*told, "hates"]  # that's what saying no to it tells
    return {
        "who": who,
        "told": told,
        "heard": _heard(raw),
        "introduced": _introduced(raw) if m.here == "yes" else [],
        "mood": mood if mood in MOODS else "talking",
        **table,
    }


def over(did: Any, picture: Picture, to_tell: tuple[Fact, ...] = FACTS) -> bool:
    """Once the friend has been told all there is to tell and what was ordered is paid for. The line that
    says what it comes to doesn't end it: the learner still has to catch that."""
    m = meeting_of(picture)
    if m.here != "yes" or ordering.still_to_pay(m.menu, did):
        return False
    now = {t.fact: t.right for t in m.told} | {i["fact"]: i["right"] for i in _introduced(did)}
    return all(now.get(f) for f in to_tell)


def _voices(m: Meeting) -> tuple[VoiceSlot, VoiceSlot]:
    """The friend's, which they have in Just talk too, and the person met's: the second one from the
    start, where they're the same gender."""
    theirs = f"{m.gender}2" if m.gender == m.friend_gender else m.gender
    return cast(VoiceSlot, m.friend_gender), cast(VoiceSlot, theirs)


def waiter_voice(m: Meeting, language: Code) -> VoiceSlot:
    """One that nobody else there has, or the friend's in a language with no third one (Greek)."""
    friend, met = _voices(m)
    there = LANGUAGES[language].voices
    return next((s for s in VOICE_SLOTS if s in there and s not in (friend, met)), friend)


def voice(did: Any, picture: Picture, language: Code) -> VoiceSlot:
    """The voice of whoever says a line."""
    m = meeting_of(picture)
    friend, met = _voices(m)
    who = who_speaks(did, picture)
    if who == "waiter":
        return waiter_voice(m, language)
    return friend if who == "friend" else met


def name_of(about: str, picture: Picture) -> str:
    """Something on the menu or the table that was pointed at; "" when it isn't on the menu."""
    menu = meeting_of(picture).menu
    return menu.name(about) if menu else ""


def glass_shown(drink: str, glass: str, m: Meeting) -> str:
    """What goes after the learner's name on a line said with the drink in somebody's glass picked."""
    whose = {"stranger": f"{m.name}'s", "friend": f"{m.friend}'s"}.get(glass, "their own")
    return f" (pointing at {whose} {drink})"


# ==== the feedback ====

JUDGE = (
    " Judge the language of each line, not whether what it says is true: a line that"
    " gets a fact about the person wrong but is well said is right. A short, relaxed line is right when a"
    " person would say it at a bar, and so is leaving out what the language leaves out in everyday speech."
    ' A question too blunt to ask a stranger is "almost". Pointing at something on the menu and saying'
    ' "this" is what people do, so such a line is right when it\'s said the way a speaker would say it.'
    " Then give `said`: for each numbered thing the learner never said, its `number` and `line`, the way to"
    " say it in the language to whoever it's for, in one or two short, everyday"
    " sentences. An empty list when there are none. And give `mixed`: for"
    " each numbered thing the person understood about the learner that isn't what the learner meant, as"
    " far as the conversation shows it (the learner put it right, or their other lines say so), its"
    " `number`, `heard`, the word in the language that was understood, `heard_english`, `meant`, the word"
    " the learner meant, and `meant_english`. Both words in the dictionary form. Never guess: an empty"
    " list when nothing shows a mix-up."
)
FEEDBACK = " The learner was getting to know someone they had never met at a bar." + JUDGE
FRIEND_FEEDBACK = (
    " The learner was getting to know someone they had never met at a bar, and then told a friend about"
    " them from memory." + JUDGE
)

MIXED_SCHEMA: dict[str, Any] = {
    "type": "array",
    "items": {
        "type": "object",
        "properties": {
            "number": {"type": "integer"},
            "heard": {"type": "string"},
            "heard_english": {"type": "string"},
            "meant": {"type": "string"},
            "meant_english": {"type": "string"},
        },
        "required": ["number", "heard", "heard_english", "meant", "meant_english"],
        "additionalProperties": False,
    },
}


def feedback_parts(picture: Picture) -> list[str]:
    m = meeting_of(picture)
    friend = f", and the friend is {m.friend}" if m.friend else ""
    parts = [f"The person the learner met was {m.name}{friend}."]
    if picture.shows:
        parts.append(f"What {m.name} understood about the learner, as it was understood:")
        parts.extend(f"{i}. {s}" for i, s in enumerate(picture.shows, 1))
    if picture.off:
        waiter = ", or the waiter when it's about an order" if m.menu else ""
        whom = f"{m.friend}{waiter}" if m.friend else "the waiter"
        parts.append(f"What the learner never told {whom}:")
        parts.extend(f"{i}. {s}" for i, s in enumerate(picture.off, 1))
    return parts


def clean_mixed(raw: Any, picture: Picture) -> list[dict[str, Any]]:
    """The mix-ups, by the number of what was understood (`shows`), each with both words."""
    out: dict[int, dict[str, Any]] = {}
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict):
            continue
        number = item.get("number")
        words = {
            k: " ".join(str(item.get(k) or "").split())[:MAX_WHAT]
            for k in ("heard", "heard_english", "meant", "meant_english")
        }
        if (
            isinstance(number, int)
            and 1 <= number <= len(picture.shows)
            and number not in out
            and all(words.values())
            and words["heard"] != words["meant"]
            and not any(c in w for w in words.values() for c in "—|*")
        ):
            out[number] = {"number": number, **words}
    return [out[n] for n in sorted(out)]


# What somebody new starts with. Asked only for a remark about the place, they all said that it was
# crowded (the owner, 2 January 2027). Each is easy to answer, and gives none of the five facts away.
OPENINGS = (
    "asking whether what the learner is drinking is good",
    "asking what's good to eat here",
    "asking whether the learner comes here often",
    "saying that it's their first time here, and asking whether it's the learner's too",
    "asking whether the learner is waiting for someone",
    "asking whether the learner likes the music that's playing",
    "a remark about the weather outside tonight, and whether the learner minds it",
    "saying that they can't decide what to order, and asking what the learner would have",
    "asking how the learner's day was",
    "saying that they like the lights in here, and asking whether the learner does",
    "asking whether the learner lives near here",
    "asking whether it's cold in here or whether that's only them",
)


def opening(m: Meeting) -> str:
    """What this person starts with: the same when the line is asked for again, and another for the next."""
    who = "|".join([m.name, m.manner, *m.facts.values(), m.table])
    return random.Random(who).choice(OPENINGS)


RULES = Rules(
    intro=intro,
    turn_parts=turn_parts,
    first=lambda picture: (
        f"to someone sitting nearby: {opening(meeting_of(picture))}. Say it in their own way, and leave "
        "the name for the learner to ask"
    ),
    shown=" (pointing at the {thing})",
    problem=problem,
    clean=clean,
    over=over,
    situation="the learner was getting to know someone at a bar",
    feedback=FEEDBACK,
    feedback_parts=feedback_parts,
    did="did",
    did_schema=did_schema,
    name_of=name_of,
    word_of=name_of,
    people=people,
    voice=voice,
    next_line=next_line,
    exact=lambda did, picture: "bill" in clean(did, picture),
)

# For an app from before 2 January 2027, whose friend walks in.
FRIEND_RULES = replace(
    RULES,
    intro=lambda language, name: intro(language, name, FRIEND),
    situation="the learner was getting to know someone at a bar, then introduced them to a friend",
    feedback=FRIEND_FEEDBACK,
)
