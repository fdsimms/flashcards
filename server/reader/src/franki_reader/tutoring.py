"""A lesson (docs/read-and-listen/architecture.md, Situations, "A lesson"): a tutor teaches the learner to count things,
speaking only Thai, with a notepad between them that has the pictures and the help.

What was said right is worked out in code (counting.py), and what comes next by the phone, which sends the step each
answer leads to. So Claude never decides whether a line was right, unless it can't be told from the line at all. Most of
what the tutor says is one of a few set lines too: help has to give away exactly as much as it should and no more, and
in practice a quick answer matters more than a new wording. Claude writes what has to follow from what the learner said.
"""

from collections.abc import Iterable
from dataclasses import replace
from itertools import pairwise
from typing import Any

from franki_reader import counting
from franki_reader.describing import Picture, Rules
from franki_reader.grammar_thai import CLASSIFIERS
from franki_reader.tutor_lesson import (
    ALMOST,
    CHOICE,
    GAP,
    NONE,
    TOLD,
    Counted,
    Lesson,
    Moment,
    Verdict,
)

MAX_LINES = 80  # lines in one: a hard lesson has more short ones than a conversation
SAID = 5  # of the learner's words shown around what's off
QUESTION = "ในรูปมีอะไรบ้างคะ"
NUMBERS = ["หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า", "สิบ"]
_ASKED = ("try", "meet", "again", "pick", "memory", "buy")  # something on the pad is asked about
# Besides the things, the numbers and the classifiers, what a line can have and still say nothing to answer.
_PLAIN = counting.POLITE | frozenset(
    [
        "กับ",
        "และ",
        "แล้วก็",
        "ก็",
        "มี",
        "ใน",
        "รูป",
        "ในรูป",
        "ผม",
        "ฉัน",
        "ดิฉัน",
        "เอา",
        "ขอ",
        "อีก",
        "หน่อย",
        "ด้วย",
    ]
)


def lesson_of(picture: Picture) -> Lesson:
    """The lesson a game with one always has (routes/situations.py refuses one without)."""
    if picture.lesson is None:
        raise ValueError("a lesson with nothing in it")
    return picture.lesson


# ==== what was said ====


def _fits(thing: Counted) -> frozenset[str]:
    return counting.NOUNS.get(thing.thing, frozenset()) | {thing.word}


def _about(g: counting.Group, now: Moment) -> tuple[int, counting.Group] | None:
    """Which of the things asked about something counted is, and how well it was said."""
    left = [i for i in range(len(now.things)) if i not in now.done]
    if now.target in left:
        left.sort(key=lambda i: i != now.target)
    if g.noun:
        i = next((i for i in left if now.things[i].thing == g.noun), None)
        return None if i is None else (i, g)
    if g.how == "right":
        fit = [i for i in left if g.word in _fits(now.things[i])]
        fit.sort(key=lambda i: now.things[i].count != g.number)
        if fit:
            return fit[0], g
        # Three of something, with a word for none of what's drawn: it can only be about the one being asked for.
        if len(left) == 1 or now.target in left:
            return left[0], replace(g, how="wrong")
        return None
    return (left[0], g) if left else None


def _bare(words: list[str], now: Moment) -> counting.Group | None:
    """The counting word by itself, which is the whole answer to "Coffee, two what?"."""
    said = [w for w in words if w not in counting.POLITE]
    left = [i for i in range(len(now.things)) if i not in now.done]
    if now.help < GAP or len(said) != 1 or not left:
        return None
    thing = now.things[now.target if now.target in left else left[0]]
    word, at = said[0], words.index(said[0])
    how: counting.How
    if word in _fits(thing):
        how = "right"
    elif word == counting.ANYTHING:
        how = "an"
    elif counting.HEARD_AS.get(word) in _fits(thing):
        how = "unsure"
    elif word in CLASSIFIERS:
        how = "wrong"
    else:
        return None
    return counting.Group(thing.thing, thing.count, word, how, at)


def hear(text: str, now: Moment) -> Verdict:
    """What the learner's line did with what the tutor asked."""
    if now.kind not in _ASKED:
        return Verdict("right")
    words = counting.words_of(text)
    found = counting.groups(words)
    if not found and (bare := _bare(words, now)):
        found = [bare]
    done, off, miscounted = set(now.done), [], False
    for group in found:
        about = _about(group, replace(now, done=tuple(done)))
        if about is None:
            continue
        i, g = about
        if g.how == "right":
            done.add(i)
            miscounted = miscounted or (g.number != 0 and g.number != now.things[i].count)
        else:
            off.append((i, g))
    so_far = tuple(sorted(done))
    # A mistake made and then put right in the same line is no mistake.
    if off := [(i, g) for i, g in off if i not in done]:
        i, g = off[0]
        said, at = _around(words, g)
        if g.how == "unsure":
            return Verdict("unsure", i, done=so_far, said=said, at=at)
        return Verdict("an" if g.how == "an" else "almost", i, g.how, so_far, said)
    if len(done) == len(now.things):
        nouns = {t.thing for t in now.things}
        plain = all(_is_plain(w, nouns) for w in words)
        return Verdict("right", done=so_far, miscounted=miscounted, plain=plain)
    if len(done) > len(now.done):
        return Verdict("part", done=so_far)
    joined = "".join(text.split())
    if any(w in joined for w in counting.LOST):
        return Verdict("lost", done=so_far)
    if any(w in joined for w in counting.HINT):
        return Verdict("hint", done=so_far)
    named = {counting.noun_of(w) for w in words}
    for i, thing in enumerate(now.things):
        if i not in done and thing.thing in named:
            return Verdict("uncounted", i, done=so_far)
    return Verdict("other", done=so_far)


def _is_plain(word: str, nouns: set[str]) -> bool:
    return (
        word in _PLAIN
        or word in CLASSIFIERS
        or counting.is_number(word)
        or counting.noun_of(word) in nouns
    )


def _around(words: list[str], g: counting.Group) -> tuple[tuple[str, ...], int]:
    """Their words up to what's off, and which of them it is."""
    end = min(g.at + 1, len(words))
    start = max(0, end - SAID)
    shown = [(i, w) for i, w in enumerate(words) if start <= i < end and w not in counting.POLITE]
    at = next((k for k, (i, _) in enumerate(shown) if i == g.at), -1)
    return tuple(w for _, w in shown), at


def next_moment(lesson: Lesson, heard: Verdict) -> Moment:
    """What the tutor does now."""
    now = lesson.now
    if heard.heard in ("part", "unsure", "uncounted", "other"):
        return replace(now, done=heard.done)
    key: str = heard.heard
    if heard.thing >= 0:
        key += f":{heard.thing}/{','.join(map(str, heard.done))}"
    return lesson.after.get(key, now)


def with_heard(picture: Picture, text: str) -> Picture:
    """The picture with what the learner's last line did in it."""
    lesson = lesson_of(picture)
    heard = hear(text, lesson.now)
    if lesson.stuck and heard.heard in ("unsure", "uncounted"):
        heard = Verdict("lost", done=heard.done)
    return replace(picture, lesson=replace(lesson, heard=heard))


# ==== the lines she always says the same way ====

GLOSSES = {
    "เกือบ": "almost",
    "ถูก": "right",
    "ถูกต้อง": "right; correct",
    "แล้ว": "already; and then",
    "ลอง": "to try",
    "อีกที": "once more",
    "อีก": "more; again",
    "อะไร": "what",
    "อะไรนะ": "what did you say?",
    "หรือ": "or",
    "พูด": "to say",
    "ดู": "to look; to try doing",
    "ได้": "can",
    "ไหม": "question word",
    "มี": "to have; there is",
    "เท่าไหร่": "how much",
    "ไม่เป็นไร": "it's all right",
    "เข้าใจ": "to understand",
    "ปกติ": "usually",
    "ใช่": "yes; that's right",
    "เก่ง": "good at something",
    "มาก": "very",
    "ดี": "good",
    "ใน": "in",
    "รูป": "picture",
    "นี้": "this",
    "บ้าง": "some; and so on",
    "ตลาด": "market",
    "ไป": "to go",
    "กัน": "together",
    "ฉัน": "I",
    "เป็น": "to be",
    "คนขาย": "seller",
    "รับ": "to take; to have",
    "เอา": "to take; to want",
    "กับ": "and; with",
    "ค่ะ": "polite word",
    "คะ": "polite word",
    "นะคะ": "polite word, softer",
    "นะ": "softens a sentence",
    "ที": "time; turn",
    "ทีนี้": "now; next",
}
_PRAISE = (
    ("ใช่ค่ะ", "That's right."),
    ("ถูกต้องค่ะ", "Correct."),
    ("ดีมากค่ะ", "Very good."),
    ("เก่งมากค่ะ", "Well done."),
)
Said = tuple[str, str]  # Thai, English


def _counted(thing: Counted) -> str:
    return f"{thing.thing}{NUMBERS[thing.count - 1]}{thing.word}"


def _all(things: Iterable[Counted]) -> Said:
    listed = list(things)
    return "กับ".join(_counted(t) for t in listed), " and ".join(t.english for t in listed)


def _capital(text: str) -> str:
    return text[:1].upper() + text[1:]


def _help(heard: Verdict, now: Moment, then: Moment) -> Said | None:
    """What she says to somebody who hasn't got it yet: each says as much as its step gives away, and no more."""
    thing = then.things[then.target] if 0 <= then.target < len(then.things) else None
    if heard.heard == "unsure":
        # Only when she isn't sure what was said. She never pretends not to understand, as a hint.
        return "อะไรนะคะ พูดอีกทีได้ไหมคะ", "Sorry, can you say that again?"
    if heard.heard == "uncounted":
        named = now.things[heard.thing]
        return f"{named.thing}มีเท่าไหร่คะ", f"{_capital(named.name)}: how many are there?"
    if thing is None:
        return None
    if then.kind == "meet" or then.help == TOLD:
        told = f"{_counted(thing)}ค่ะ ลองพูดดูค่ะ", f"{_capital(thing.english)}. Try saying it."
        if heard.heard == "an":
            return f"เข้าใจค่ะ ปกติพูดว่า{told[0]}", f"I understand. We usually say: {told[1]}"
        return told
    if then.help == ALMOST:
        return "เกือบถูกแล้วค่ะ ลองอีกทีนะคะ", "Almost right. Try once more."
    if then.help == GAP:
        number = NUMBERS[thing.count - 1]
        return f"{thing.thing}{number}อะไรคะ", f"{_capital(thing.name)}, {_number(thing)} what?"
    if then.help == CHOICE:
        # In the order of the lesson's words, so where the right one comes says nothing.
        first, second = sorted((thing.word, then.other))
        return f"{first}หรือ{second}คะ", f"{first} or {second}?"
    return None


def _number(thing: Counted) -> str:
    return ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][
        thing.count - 1
    ]


def _ask(now: Moment, then: Moment) -> Said | None:
    """What she asks next, which never has the word it's asking for."""
    if then.kind == "buy":
        if now.kind == "buy":
            return "เอาอะไรอีกคะ", "What else would you like?"
        return (
            "ทีนี้ไปตลาดกันค่ะ ฉันเป็นคนขายนะคะ รับอะไรดีคะ",
            "Now let's go to the market. I'm the seller. What would you like?",
        )
    if then.kind in ("try", "again", "pick", "memory"):
        return "แล้วในรูปนี้มีอะไรบ้างคะ", "And what's in this picture?"
    return None


def set_line(picture: Picture, turn: int) -> dict[str, Any] | None:
    """Her line, where it's one of the set ones; None where Claude writes it. `turn` only varies the praise."""
    lesson = lesson_of(picture)
    heard, now = lesson.heard, lesson.now
    if heard is None or heard.heard == "other":
        return None
    then = next_moment(lesson, heard)
    said: list[Said | None]
    if heard.heard == "part":
        more = ("เอาอะไรอีกคะ", "What else would you like?")
        and_then = ("แล้วอะไรอีกคะ", "And what else?")
        said = [("ได้ค่ะ", "Sure."), more] if now.kind == "buy" else [("ใช่ค่ะ", "Yes."), and_then]
    elif heard.heard == "right":
        if not heard.plain or now.kind not in _ASKED:
            return None
        said = [*_reaction(now, heard, turn), _ask(now, then)]
    elif then.help == NONE and then.kind != "meet" and heard.heard not in ("unsure", "uncounted"):
        # Told twice already: she says it once more and goes on, and it comes back later.
        was = now.things[now.target]
        said = [("ไม่เป็นไรค่ะ", "That's all right."), _plainly(was)]
        same = then.things == now.things
        said.append(("แล้วอะไรอีกคะ", "And what else?") if same else _ask(now, then))
    else:
        said = [_help(heard, now, then)]
    if any(s is None for s in said):
        return None
    whole = [s for s in said if s is not None]
    words = {t.thing: t.name for t in (*now.things, *then.things)}
    return {
        "line": " ".join(th for th, _ in whole),
        "english": " ".join(en for _, en in whole),
        "glosses": {**GLOSSES, **words},
        "names": [],
        "done": False,
        "repeat": False,
        "did": {},
    }


def _plainly(thing: Counted) -> Said:
    return f"{_counted(thing)}ค่ะ", f"{_capital(thing.english)}."


def _reaction(now: Moment, heard: Verdict, turn: int) -> list[Said]:
    """That it was right, with what they said in a whole phrase, so they hear it again. Not after saying it back to her."""
    thai, english = _all(now.things)
    whole = (f"{thai}นะคะ", f"{_capital(english)}.")
    if heard.miscounted:
        return [whole]
    if now.kind == "buy":
        return [("ได้ค่ะ", "Sure."), (f"{thai}ค่ะ", f"{_capital(english)}.")]
    praise = _PRAISE[turn % len(_PRAISE)]
    return (
        [praise]
        if now.kind == "meet" or now.help
        else [praise, (f"{thai}ค่ะ", f"{_capital(english)}.")]
    )


# ==== what Claude is told ====

INTRO = """\
You are {name}, the learner's {language} tutor, a woman, warm and quick, and the two of you are having a lesson. There is
a notepad on the table between you, with a picture on it that you both see. You speak only {language}: short, natural
spoken lines, the way a good tutor talks to somebody who doesn't know much yet, one or two short sentences. Never English,
never a word about grammar: the explanations are on the pad, in English, and the learner can open them there.
Use words from the list (in any of their forms) wherever you can; where you need a word that isn't in it, use it.
`glosses` gives the English of every word in your line that isn't in the list, however common the word is (a tap on a word
with no gloss shows no meaning), as a few words for the sense it has in your line.

Each message says what to do in this line. Do that and nothing more. First answer what the learner said, in a few words
and as somebody who is interested, when they told you something or asked something. Then go on.
The lesson is about the words that count things ({language} puts one after the number). The learner has to come up with
the right one, so never give it away: don't say one of those words in a question, never ask "how many" with one in it
(ask with เท่าไหร่ instead), and don't name what's in the picture before they have.
When they ask how to say something, with the word in English in [brackets] or spelled the way it sounds, tell them: say the
{language} word in one short, natural sentence. Only the counting word being asked for isn't told.

The learner may be speaking, so a line can hold the sounds they made while thinking (um, อ่า, เอ่อ), sometimes run into the
word beside them, and a word they started over. Read past those to what they mean, and never answer the sound itself.
If the learner's last line is so unclear that you can't tell what they meant (garbled, unrelated to what you asked, or not
{language} at all), ask them to say it again, in one short line, and set `repeat`. Only then: don't say that you didn't
understand when you did. When something they said was wrong, don't say so here. Say it back the right way in your answer.

`did` is only for a line that the message asks you to judge, and "other" every other time.
Plain text only: no `|`, asterisks, tildes or em dashes.

The word list (word | meaning | M mature, Y young):
"""


def intro(language: str, name: str) -> str:
    return INTRO.format(language=language, name=name)


def did_schema(picture: Picture) -> dict[str, Any]:
    return {
        "type": "object",
        "properties": {"heard": {"type": "string", "enum": ["right", "other"]}},
        "required": ["heard"],
        "additionalProperties": False,
    }


def _shown(things: Iterable[Counted]) -> str:
    return " and ".join(f"{t.english} ({_counted(t)})" for t in things)


def _to_do(lesson: Lesson, then: Moment, reacted: bool) -> str:
    """What her line does, once she has answered what they said."""
    first = "Answer what they said in a few words. " if reacted else ""
    if then.kind == "buy":
        new = lesson.now.kind != "buy"
        scene = (
            "Say that you're going to the market now and that you're the seller. " if new else ""
        )
        return (
            f"{first}{scene}Then ask, as the seller, what {'' if new else 'else '}they would like."
        )
    if then.kind == "yours":
        if lesson.now.kind == "yours":
            return (
                f"{first}If they counted something, say it back the right way in your answer. Then ask one more "
                "question about what they told you, which they would answer by counting something: fruit, drinks, "
                "bags or hats."
            )
        return (
            f"{first}The picture is put away. Ask about their own life, one question they would answer by counting "
            "things: what fruit there is at their place, what they drank today, or what bags or hats they have."
        )
    if then.kind == "bye":
        return (
            f"{first}If they counted something, say it back the right way in your answer. Then end the lesson: say one "
            "thing they did well today, thank them and say goodbye. Ask nothing."
        )
    return f'{first}Then ask exactly this, and nothing else: "{QUESTION}"'


def turn_parts(picture: Picture) -> list[str]:
    lesson = lesson_of(picture)
    now, heard = lesson.now, lesson.heard
    parts = [f"The lesson: {lesson.topic}. The words it teaches: {', '.join(lesson.words)}."]
    if heard is None:
        return parts
    then = next_moment(lesson, heard)
    if now.things:
        left = [t for i, t in enumerate(now.things) if i not in now.done]
        where = "The learner is buying" if now.kind == "buy" else "On the pad"
        parts.append(f"{where}: {_shown(now.things)}.")
        if heard.heard == "other":
            right = next_moment(lesson, Verdict("right"))
            parts.append(
                f"It can't be told whether their last line counted what was asked for: {_shown(left)}. If it did, "
                'in a way a speaker would say it (written in Latin letters is fine), set `heard` to "right" and do '
                f"this: {_to_do(lesson, right, True)}\n"
                'If it didn\'t, set `heard` to "other". Answer what they said in a few words, and then ask again '
                + (
                    "what they would like."
                    if now.kind == "buy"
                    else f'with exactly this: "{QUESTION}"'
                )
            )
            return parts
        parts.append(
            f"They got it right. You can say back what they counted: {_shown(now.things)}."
        )
    parts.append(f"In this line: {_to_do(lesson, then, True)}")
    return parts


def first(picture: Picture) -> str:
    if lesson_of(picture).met:
        return "glad to see them again, and one easy question about how they are or what they did today"
    return "a greeting, your name, and one easy question about how they are or what they did today"


def said_wrong(line: str, picture: Picture) -> str:
    """What a line of hers gives away, for her to say it again."""
    lesson = lesson_of(picture)
    now, heard = lesson.now, lesson.heard
    if heard is None:
        return ""
    # What they have said right already is hers to say back.
    rest = "".join(line.split())
    for t in now.things if heard.heard == "right" else ():
        rest = rest.replace(_counted(t), " ")
    words = counting.words_of(rest)
    if any(a == "กี่" and b in lesson.words for a, b in pairwise(words)):
        return (
            "Your question had the counting word in it. Ask with เท่าไหร่ instead of กี่ and the word."
        )
    then = next_moment(lesson, heard)
    asked = {t.thing for t in then.things} if then.kind in _ASKED else set()
    if heard.heard == "other" and now.kind in _ASKED:
        asked |= {t.thing for t in next_moment(lesson, Verdict("right")).things}
    counted = {g.noun for g in counting.groups(words) if g.how == "right"}
    if asked & ({counting.noun_of(w) for w in words} - ({t.thing for t in now.things} - counted)):
        return (
            "Your line said what's in the picture, which the learner has to say. Leave it out, and ask with "
            f'"{QUESTION}".'
        )
    return ""


def clean(raw: Any, picture: Picture) -> dict[str, Any]:
    """What the learner's line did, as the phone is sent it. Claude has a say only where the line couldn't be told."""
    heard = lesson_of(picture).heard
    if heard is None:
        return {"heard": "other"}
    if not isinstance(raw, dict):
        return {"heard": "other", "done": list(heard.done)}  # she asked for it again
    if heard.heard == "other" and raw.get("heard") == "right":
        return {"heard": "right", "done": list(range(len(lesson_of(picture).now.things)))}
    out: dict[str, Any] = {"heard": heard.heard, "done": list(heard.done)}
    if heard.thing >= 0:
        out["thing"] = heard.thing
    if heard.how:
        out["how"] = heard.how
    if heard.said:
        out["said"] = list(heard.said)
    if heard.at >= 0:
        out["at"] = heard.at
    return out


def over(did: Any, picture: Picture) -> bool:
    lesson = lesson_of(picture)
    return (
        isinstance(did, dict)
        and did.get("heard") == "right"
        and next_moment(lesson, Verdict("right")).kind == "bye"
    )


FEEDBACK = (
    " The learner was having a lesson with their tutor, on counting things, and answered what the tutor asked about a"
    " picture on a notepad. A short answer a speaker would give to what was just asked is right, and so is leaving out"
    " what the language leaves out in everyday speech. When the tutor asked them to say something back, saying it back"
    " is right. Counting with อัน is understood for any object: judge it as right, and name the usual word in the"
    " `note`. Give `said` as an empty list."
)

RULES = Rules(
    intro=intro,
    turn_parts=turn_parts,
    first=first,
    shown="",
    problem=lambda raw, picture: "",
    clean=clean,
    over=over,
    situation="the learner was having a lesson with their tutor",
    feedback=FEEDBACK,
    feedback_parts=lambda picture: [f"The lesson was on {lesson_of(picture).topic}."],
    did="did",
    did_schema=did_schema,
    name_of=lambda about, picture: "",
    word_of=lambda about, picture: "",
    voice=lambda did, picture, language: "female2",
    said_wrong=said_wrong,
)
