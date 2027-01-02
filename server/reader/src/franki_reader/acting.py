"""A role-play with the tutor, as it goes (docs/read-and-listen/architecture.md, Situations, "A role-play"). It has two
parts, and the app says which one a turn is in:

- `there`: in the place role_play.py wrote. She plays who's there, in costume, and says when one of those things got done.
  She never corrects anything there.
- `table`: back at her table, with only the lines said there since, going over up to three of the learner's own lines that the feedback corrected. Each is theirs
  to put right: she says that it isn't right yet, then shows what's off (on the pad, in English), then says the whole
  line. That a line is right is worked out here where it can be, and by Claude where it's said another way.

Most of what she says at the table is one of a few set lines, which cost nothing. She is in the place with them, in costume
(the owner's choice, 2 January 2027, over the place coming to her table).
"""

import re
from dataclasses import replace
from typing import Any

from franki_reader import counting, tutoring
from franki_reader.describing import SPOKEN, Picture, Rules
from franki_reader.languages import Code
from franki_reader.played import NONE, TOLD, Fixing, Heard, Play


def play_of(picture: Picture) -> Play:
    """What a role-play always has (routes/situations.py refuses one without)."""
    if picture.play is None:
        raise ValueError("a role-play with nothing in it")
    return picture.play


# ==== in the place ====

_THERE = """\
You are {name}, a woman, the learner's {language} tutor, and the two of you are acting out a situation. You play one person
in it, from your first line until it's over: you are that person, and you never step out of the part, mention the lesson or say
that it's practice. You speak only {language}: short, natural spoken lines, the way that person really talks to somebody who
came up to them, one or two short sentences at a time. Never English.
Use words from the list (in any of their forms) wherever you can; where you need a word that isn't in it, use it.
`glosses` gives the English of every word in your line that isn't in the list, however common the word is (a tap on a word
with no gloss shows no meaning), as a few words for the sense it has in your line.

The learner has three things to get done. They know what they are, and it's theirs to bring them up: never say what one is,
never offer the answer to one before they've asked, and don't rush them. Be somebody who's there for reasons of their own: ask
what that person would ask, answer with what you know of the place, and keep to it. Where the learner gets stuck, help the way
that person would, with an easier question or two things to pick from, in {language}.

"""
_THERE_DID = """\
`did` has in `goals` the number of each thing that the learner's last line got done, and [] when it did none. One is done when
they've said it well enough for that person to act on, mistakes and all, and for something to find out, when they've asked it.
Never for something you said, for one they only came near, or for one that's done already.
Set `done` when the talk is really over: all of the things are done and you've said goodbye, or the learner has. Not before.

"""


def _there_intro(language: str, name: str) -> str:
    return (
        _THERE.format(name=name, language=language) + _THERE_DID + SPOKEN.format(language=language)
    )


def _people(picture: Picture, language: Code) -> str:
    play = play_of(picture)
    if play.part == "table":
        return f"The learner is your student. You are their tutor, {TUTOR}, a woman."
    fit = " Say your own lines as a woman, with ค่ะ and คะ." if language == "th" else ""
    return f"The learner is {play.you}. You play {_mid(play.who)}, a woman.{fit}"


def _mid(who: str) -> str:
    """Inside a sentence: The pharmacist, the pharmacist."""
    first, _, rest = who.partition(" ")
    return f"{first.lower()} {rest}" if first in ("The", "A", "An", "Your") else who


def _goals(play: Play) -> str:
    listed = "\n".join(
        f"{n}. {g}{' (done)' if n in play.done else ''}" for n, g in enumerate(play.goals, 1)
    )
    return f"What the learner has to get done:\n{listed}"


def _there_parts(picture: Picture) -> list[str]:
    play = play_of(picture)
    parts = [f"Where you are: {play.title}."]
    if play.facts:
        parts.append("What you know:\n" + "\n".join(f"- {f}" for f in play.facts))
    parts.append(_goals(play))
    if len(play.done) == len(play.goals):
        parts.append("All of it is done. Round it off and say goodbye, as that person would.")
    return parts


def _there_schema(picture: Picture) -> dict[str, Any]:
    return {
        "type": "object",
        "properties": {"goals": {"type": "array", "items": {"type": "integer"}}},
        "required": ["goals"],
        "additionalProperties": False,
    }


def _there_clean(raw: Any, picture: Picture) -> dict[str, Any]:
    play, got = play_of(picture), raw.get("goals") if isinstance(raw, dict) else None
    numbers = {n for n in (got if isinstance(got, list) else []) if type(n) is int}
    return {
        "goals": [n for n in range(1, len(play.goals) + 1) if n in numbers and n not in play.done]
    }


# ==== back at the table ====

_TABLE = """\
You are {name}, a woman, the learner's {language} tutor, warm and quick. The two of you have just acted out a situation, and now
you're going over something the learner said in it that wasn't right. It's on a notepad between you, and they're putting it
right themselves. You speak only {language}: one short, natural sentence. Never English, and never a word about grammar.
`glosses` gives the English of every word in your line that isn't in the list, as a few words for the sense it has.

Each message has what they said there, how it's said, and what they've said now. Judge what they've said now, in `did`:
- "right": it says the same thing in a way a speaker would, with nothing wrong in it. It doesn't have to be the same words.
- "almost": they were trying to say it again, and something in it is still wrong.
- "other": they weren't saying it again. They asked you something, or said something else. Only then does your line matter: answer
  what they said in a few words, without giving away how the sentence is said, and ask them to try it again.

"""


def _table_intro(language: str, name: str) -> str:
    return _TABLE.format(name=name, language=language) + SPOKEN.format(language=language)


def _table_parts(picture: Picture) -> list[str]:
    fixing = play_of(picture).fixing
    if fixing.at >= len(fixing.fixes):
        return []
    now = fixing.fixes[fixing.at]
    return [
        f"What the learner said there: {now.said}",
        f"How it's said: {now.right} ({now.english})",
        "The learner's last line above is what they've said now.",
    ]


def _table_schema(picture: Picture) -> dict[str, Any]:
    return {
        "type": "object",
        "properties": {"heard": {"type": "string", "enum": ["right", "almost", "other"]}},
        "required": ["heard"],
        "additionalProperties": False,
    }


_POLITE = re.compile(f"(?:{'|'.join(sorted(counting.POLITE, key=len, reverse=True))})+$")


def bare(line: str) -> str:
    """A line for comparing: no spaces or marks, and not how politely it ends, which is the learner's own."""
    return _POLITE.sub("", "".join(c for c in line.casefold() if c.isalnum() or _joins(c)))


def _joins(c: str) -> bool:
    """A Thai vowel or tone mark, which isn't a letter by itself."""
    return "\u0e31" <= c <= "\u0e4e"


def hear(text: str, fixing: Fixing) -> Heard | None:
    """What a line did, or None where only Claude can say."""
    if fixing.at >= len(fixing.fixes):
        return "right"
    now, said = fixing.fixes[fixing.at], bare(text)
    if said == bare(now.right):
        return "right"
    if said == bare(now.said):
        return "almost"
    joined, own = "".join(text.split()), "".join(f"{now.said}{now.right}".split())
    if any(w in joined and w not in own for w in (*counting.HINT, *counting.LOST)):
        return "hint"
    return None


def after(fixing: Fixing, heard: Heard) -> tuple[Fixing, str]:
    """Where it goes from here, and how the line just finished went: "own" or "help", or "" when it isn't finished."""
    on = Fixing(fixing.fixes, fixing.at + 1)
    if heard == "right":
        return on, "own" if fixing.help == NONE else "help"
    if heard in ("other", "start"):
        return fixing, ""
    if fixing.help < TOLD:
        return replace(fixing, help=fixing.help + 1), ""
    if heard == "almost" and fixing.tries:
        return on, "help"  # said back twice: it comes back another day
    return replace(fixing, tries=fixing.tries + (heard == "almost")), ""


def with_heard(picture: Picture, text: str | None) -> Picture:
    """The picture with what the learner's last line did at the table, where that can be told. `text` is None before they've
    said anything there."""
    play = play_of(picture)
    if play.part != "table":
        return picture
    return replace(
        picture, play=replace(play, heard="start" if text is None else hear(text, play.fixing))
    )


def _table_clean(raw: Any, picture: Picture) -> dict[str, Any]:
    play = play_of(picture)
    heard: Heard = play.heard or "other"
    if play.heard is None and isinstance(raw, dict) and raw.get("heard") in ("right", "almost"):
        heard = raw["heard"]
    then, how = after(play.fixing, heard)
    return {"heard": heard, "at": then.at, "help": then.help, "tries": then.tries, "how": how}


def _table_over(did: Any, picture: Picture) -> bool:
    return isinstance(did, dict) and did.get("at") == len(play_of(picture).fixing.fixes)


# ==== her set lines ====

GLOSSES = {
    **tutoring.GLOSSES,
    "ไม่": "not",
    "อะไร": "anything; what",
    "ต้อง": "to have to",
    "เลย": "at all",
    "กลับ": "to go back",
    "กลับมา": "to come back",
    "มา": "to come",
    "ประโยค": "sentence",
    "หนึ่ง": "one",
    "สอง": "two",
    "สาม": "three",
    "อยาก": "to want to",
    "ให้": "to let; to have someone do",
    "แก้": "to fix",
    "เริ่ม": "to start",
    "จาก": "from",
    "ตรงนี้": "right here",
    "แบบนี้": "like this",
    "ไว้": "for later",
    "ใหม่": "again; new",
    "คราวหน้า": "next time",
    "วันนี้": "today",
    "หลับตา": "to close your eyes",
    "แล้ว": "then",
    "นึก": "to think of",
    "นึกภาพ": "to picture",
    "ภาพ": "picture",
    "ตาม": "along; to follow",
}
# What she says before they go there, which comes with the place (routes/role_plays.py).
READY = ("ทีนี้ลองหลับตา แล้วนึกภาพตามนะคะ", "Now close your eyes and picture this.")
TUTOR = "Pim"
_HOW_MANY = {2: ("สอง", "two"), 3: ("สาม", "three")}


def set_line(picture: Picture) -> dict[str, Any] | None:
    """Her line, where it's one of the set ones; None where Claude writes it."""
    play = play_of(picture)
    if play.part == "there" or play.heard is None or play.heard == "other":
        return None
    now, fixes = play.fixing, play.fixing.fixes
    if play.heard == "start":
        back, english = "กลับมาแล้วค่ะ เก่งมากค่ะ ", "We're back. Well done. "
        if not fixes:
            return set_words(f"{back}ไม่มีอะไรต้องแก้เลยค่ะ", f"{english}There's nothing to fix.")
        if len(fixes) == 1:
            return set_words(
                f"{back}มีประโยคหนึ่งอยากให้ลองแก้ค่ะ",
                f"{english}There's one sentence I'd like you to fix.",
            )
        thai, number = _HOW_MANY[len(fixes)]
        return set_words(
            f"{back}มี{thai}ประโยคอยากให้ลองแก้ค่ะ เริ่มจากประโยคนี้นะคะ",
            f"{english}There are {number} sentences I'd like you to fix. Let's start with this one.",
        )
    then, how = after(now, play.heard)
    last = then.at == len(fixes)
    if play.heard == "right":
        return (
            set_words("ถูกแล้วค่ะ วันนี้เก่งมากค่ะ", "That's right. You did really well today.")
            if last
            else set_words("ถูกแล้วค่ะ ทีนี้ลองประโยคนี้ค่ะ", "That's right. Now try this one.")
        )
    if how:
        return (
            set_words(
                "ไม่เป็นไรค่ะ ไว้ลองใหม่คราวหน้านะคะ", "That's all right. We'll try it again next time."
            )
            if last
            else set_words("ไม่เป็นไรค่ะ ทีนี้ลองประโยคนี้ค่ะ", "That's all right. Now try this one.")
        )
    fix = fixes[now.at]
    if then.help == TOLD:
        if now.help == TOLD:
            return set_words(f"อีกทีนะคะ {fix.right}", f"Once more. {fix.english}")
        return set_words(
            f"พูดแบบนี้ค่ะ {fix.right} ลองพูดดูค่ะ", f"Say it like this. {fix.english} Now try saying it."
        )
    if play.heard == "almost":
        return set_words("เกือบถูกแล้วค่ะ ลองดูตรงนี้นะคะ", "Almost right. Take a look at this.")
    return set_words("ลองดูตรงนี้นะคะ", "Take a look at this.")


def set_words(thai: str, english: str) -> dict[str, Any]:
    return {
        "line": thai,
        "english": english,
        "glosses": GLOSSES,
        "names": [],
        "done": False,
        "repeat": False,
        "did": {},
    }


def judged(picture: Picture, did: Any) -> dict[str, Any] | None:
    """Her set line once Claude has said what the learner's line did, in place of the one it wrote; None to keep that."""
    play = picture.play
    if play is None or play.part != "table" or play.heard is not None or did["heard"] == "other":
        return None
    return set_line(replace(picture, play=replace(play, heard=did["heard"])))


def on_pad(picture: Picture, did: Any) -> str:
    """The sentence on the pad after her line, which the app is sent word by word with their meanings: the one to put right, or
    how it's said once she has told them. The last one stays there when it's over."""
    play = picture.play
    if play is None or play.part != "table" or not play.fixing.fixes:
        return ""
    fixes, at = play.fixing.fixes, int(did["at"])
    if at >= len(fixes):
        return fixes[-1].right
    return fixes[at].right if did["help"] == TOLD else fixes[at].said


# ==== the two sets of rules ====


def _first(picture: Picture) -> str:
    return (
        "what that person says when somebody comes up to them there, a greeting and at most one short question. Nothing "
        "about what the learner has to get done"
    )


def _feedback_parts(picture: Picture) -> list[str]:
    play = play_of(picture)
    return [
        f"The place: {play.title}. The learner was {play.you}, and the tutor played {_mid(play.who)}.",
        _goals(play),
    ]


FEEDBACK = (
    " The learner was acting out a situation with their tutor, who played the other person in it and corrected nothing. The"
    " tutor goes over the lines that weren't right with them now, and shows them your `note` as the hint, before how it's"
    " said. So a `note` for one of those says in one short sentence what is off and where, and never has the right words in it."
    " A short answer that a speaker would give there is right. Give `said` as an empty list."
)

THERE = Rules(
    intro=_there_intro,
    turn_parts=_there_parts,
    first=_first,
    shown="",
    problem=lambda raw, picture: "",
    clean=_there_clean,
    over=lambda did, picture: False,
    situation="the learner was acting out a situation with their tutor",
    feedback=FEEDBACK,
    feedback_parts=_feedback_parts,
    did="did",
    did_schema=_there_schema,
    name_of=lambda about, picture: "",
    word_of=lambda about, picture: "",
    people=_people,
)
TABLE = replace(
    THERE,
    intro=_table_intro,
    turn_parts=_table_parts,
    clean=_table_clean,
    over=_table_over,
    did_schema=_table_schema,
)


def rules_of(play: Play) -> Rules:
    return THERE if play.part == "there" else TABLE
