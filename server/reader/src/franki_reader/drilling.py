"""A drill with the tutor, as it goes (docs/read-and-listen/architecture.md, Situations, "A drill"): one word or pattern in
sentence after sentence. Claude wrote every round before it started (tutor_drill.py), so most of what she says is a set line and
the next question, and costs nothing. Claude hears only what isn't one of the answers that were written down: whether it's
right anyway, and how it's said when it nearly is.

Help comes a step at a time: how this use is said, on the pad; then the sentence, which the learner says back. One that was
about the learner's own day has no step between: she says their sentence the right way."""

from dataclasses import replace
from typing import Any

from franki_reader import acting, counting, tutoring
from franki_reader.acting import TUTOR, bare, set_words
from franki_reader.describing import SPOKEN, Picture, Rules
from franki_reader.drilled import Drill, Heard, Round, Sentence, has_word
from franki_reader.languages import Code
from franki_reader.played import NONE, TOLD

MAX_FIXED = 200


def drill_of(picture: Picture) -> Drill:
    """What a drill always has (routes/situations.py refuses one without)."""
    if picture.drill is None:
        raise ValueError("a drill with nothing in it")
    return picture.drill


_INTRO = """\
You are {name}, a woman, the learner's {language} tutor, warm and quick. You're drilling one word or pattern with them: you ask
something, and they answer with a sentence that has it in it, one after another. You speak only {language}. Never English, and
never a word about grammar.
`glosses` gives the English of every word in your line that isn't in the list, as a few words for the sense it has.

Each message has what's being drilled, which use of it this one asks for, what you asked, an answer that would be right, and
what the learner said. Judge that in `did`, as `heard`:
- "right": it answers you, a speaker would say it that way, and nothing in it is wrong. It doesn't have to be the answer you were given,
  and it can be shorter. Leave out how politely it ends, and who it's about where that's plain without it.
- "almost": they were answering, and something in it is wrong: a word out of place or missing, the wrong word, or what's being
  drilled used in a way that doesn't say what they mean. In `right`, give their own sentence put right, changed as little as
  it can be and with what's being drilled in it, without a polite word at the end, and what it says in `english`.
- "other": they weren't answering. They asked you something, or said they don't understand.
`right` and `english` are empty for the others.

Your line:
- When it's "right", react to what they told you in a few words, as somebody who's interested would. Never a question, never
  praise for their {language}, and never their sentence again: the next question comes by itself.
- When it's "almost", anything short will do: it isn't used.
- When it's "other", answer what they said in one short sentence, without giving away how the answer is said, and ask them to
  try it.

"""


def _intro(language: str, name: str) -> str:
    return _INTRO.format(name=name, language=language) + SPOKEN.format(language=language)


def _parts(picture: Picture) -> list[str]:
    drill = drill_of(picture)
    if (now := drill.now) is None:
        return [f"What's being drilled: {drill.title}."]
    about = (
        "It asks about the learner's own life, so their answer can be anything that's true."
        if now.kind == "free"
        else ""
    )
    return [
        f"What's being drilled: {now.word}. This one asks for: {now.use}.",
        f"What you asked: {now.ask.thai} ({now.ask.english})" + (f" {about}" if about else ""),
        f"An answer that would be right: {now.answer.thai} ({now.answer.english})",
        *(
            [
                f"You've told them how it's said, and they're saying it back: {_right(drill, now).thai}"
            ]
            if drill.help == TOLD
            else []
        ),
        "The learner's last line above is their answer.",
    ]


def _schema(picture: Picture) -> dict[str, Any]:
    return {
        "type": "object",
        "properties": {
            "heard": {"type": "string", "enum": ["right", "almost", "other"]},
            "right": {"type": "string"},
            "english": {"type": "string"},
        },
        "required": ["heard", "right", "english"],
        "additionalProperties": False,
    }


_BEFORE = ("ผม", "ดิฉัน", "ฉัน", "หนู", "เรา")
_HINTS = frozenset(bare(h) for h in (*counting.HINT, *counting.LOST))


def _without_me(said: str) -> str:
    """An answer about yourself says so or doesn't: ผมกินแล้ว, กินแล้ว."""
    return next((said.removeprefix(me) for me in _BEFORE if said.startswith(me)), said)


def hear(text: str, drill: Drill) -> Heard | None:
    """What a line did, or None where only Claude can say."""
    if (now := drill.now) is None:
        return "start"
    said = bare(text)
    # What the learner was told is what they say back, whichever sentence that was.
    fine = [now.answer.thai, *now.also, *([drill.fixed.thai] if drill.fixed else [])]
    if said and _without_me(said) in {_without_me(bare(f)) for f in fine}:
        return "right"
    return "hint" if said in _HINTS else None


def with_heard(picture: Picture, text: str | None) -> Picture:
    """The picture with what the learner's last line did, where that can be told. `text` is None before anything was said."""
    drill = drill_of(picture)
    return replace(
        picture,
        drill=replace(drill, heard="start" if text is None else hear(text, drill)),
    )


def _right(drill: Drill, now: Round) -> Sentence:
    return drill.fixed or now.answer


def after(drill: Drill, heard: Heard, fixed: Sentence | None = None) -> tuple[Drill, str]:
    """Where it goes from here, and how the round just finished went: "own", "help", or "missed" for one that was never said
    right; "" when it isn't finished."""
    if heard == "right":
        return drill, "own" if drill.help == NONE else "help"
    if heard in ("other", "start") or drill.now is None:
        return drill, ""
    fixed = fixed if heard == "almost" and fixed else drill.fixed
    if drill.help < TOLD:
        # Nothing about the use is off in what somebody says of their own day: it's the sentence that is.
        straight = drill.now.kind == "free" and heard == "almost" and fixed is not None
        return replace(drill, help=TOLD if straight else drill.help + 1, fixed=fixed), ""
    if heard != "hint" and drill.tries:
        return drill, "missed"  # said back twice: it comes round again later
    return replace(drill, tries=drill.tries + (heard != "hint")), ""


def _clean(raw: Any, picture: Picture) -> dict[str, Any]:
    drill, got = drill_of(picture), raw if isinstance(raw, dict) else {}
    heard: Heard = drill.heard or "other"
    fixed: Sentence | None = None
    if drill.heard is None and got.get("heard") in ("right", "almost"):
        heard = got["heard"]
        fixed = _fixed(got, drill.now) if heard == "almost" else None
    return _did(drill, heard, fixed)


def _did(drill: Drill, heard: Heard, fixed: Sentence | None) -> dict[str, Any]:
    then, how = after(drill, heard, fixed)
    asks = drill.then if how or heard == "start" else drill.now
    told = None if how else then.fixed
    return {
        "heard": heard,
        "asks": asks.id if asks else None,
        "help": NONE if how else then.help,
        "tries": 0 if how else then.tries,
        "how": how,
        "fixed": {"thai": told.thai, "english": told.english} if told else None,
    }


def _fixed(got: dict[str, Any], now: Round | None) -> Sentence | None:
    """The learner's sentence put right, where it can be said back."""
    thai, english = (
        " ".join(v.split()) if isinstance(v := got.get(k), str) else ""
        for k in ("right", "english")
    )
    ok = (
        now
        and thai
        and english
        and len(thai) <= MAX_FIXED
        and not any("a" <= c <= "z" for c in thai.lower())
    )
    return Sentence(thai, english) if ok and now and has_word(thai, now.word) else None


def checked(picture: Picture, did: dict[str, Any], text: str) -> dict[str, Any]:
    """What the line did, once more: one Claude took for right that doesn't have what's being drilled in it."""
    drill = drill_of(picture)
    if did["heard"] != "right" or drill.now is None or has_word(text, drill.now.word):
        return did
    return _did(drill, "without", None)


def _over(did: Any, picture: Picture) -> bool:
    return isinstance(did, dict) and did.get("asks") is None


# ==== what she says ====

GLOSSES = {
    **acting.GLOSSES,
    "ฝึก": "to practice",
    "ฝึกพูด": "to practice speaking",
    "คำ": "word",
    "คำว่า": "the word",
    "ใช้": "to use",
    "ด้วย": "too",
}


def _opening(drill: Drill) -> tuple[str, str]:
    """A pattern with a gap in it, or a title in English, isn't something to say."""
    title = drill.title
    if any(c.isascii() for c in title) or "…" in title:
        return "วันนี้มาฝึกพูดกันค่ะ", "Let's practice speaking today."
    return f"วันนี้มาฝึกคำว่า{title}กันค่ะ", f"Today let's practice the word {title}."


def line_of(
    picture: Picture, did: dict[str, Any], own: dict[str, Any] | None
) -> dict[str, Any] | None:
    """Her line: what there is to say of the learner's, then the next question. `own` is the line Claude wrote, when it heard
    it: kept whole when the learner wasn't answering (None), and as what comes before the question when they told her
    something about themselves."""
    drill, heard = drill_of(picture), did["heard"]
    if heard == "other":
        return None
    now, then = drill.now, drill.then
    if now is None:
        said = _opening(drill)
    elif did["how"] == "missed":
        said = ("ไม่เป็นไรค่ะ ไว้ลองใหม่นะคะ", "That's all right. We'll try it again later.")
    elif did["how"]:
        praise = tutoring.PRAISE[drill.turn % len(tutoring.PRAISE)]
        said = (own["line"], own["english"]) if own and now.kind == "free" else praise
    else:
        return _joined(_help(drill, now, did), None, _glosses(now, own))
    if then is None:
        return _joined(
            [said, ("วันนี้เก่งมากค่ะ", "You did really well today.")], None, _glosses(now, own)
        )
    return _joined([said], then, {**_glosses(now, own), **dict(then.glosses)})


def _glosses(now: Round | None, own: dict[str, Any] | None) -> dict[str, str]:
    return {**(dict(now.glosses) if now else {}), **(own["glosses"] if own else {})}


def _help(drill: Drill, now: Round, did: dict[str, Any]) -> list[tuple[str, str]]:
    heard = did["heard"]
    almost = ("เกือบถูกแล้วค่ะ", "Almost right.")
    look = ("ลองดูตรงนี้นะคะ", "Take a look at this.")
    if did["help"] == TOLD:
        fixed = did["fixed"]
        right = Sentence(**fixed) if fixed else now.answer
        if drill.help == TOLD:
            return [(f"อีกทีนะคะ {right.thai}", f"Once more. {right.english}")]
        say = (
            f"พูดแบบนี้ค่ะ {right.thai} ลองพูดดูค่ะ",
            f"Say it like this. {right.english} Now try saying it.",
        )
        return [almost, say] if heard == "almost" else [say]
    if heard == "without" and not any(c.isascii() for c in now.word):
        return [(f"ลองใช้คำว่า{now.word}ด้วยนะคะ", f"Try it with {now.word} in it.")]
    return [almost, look] if heard == "almost" else [look]


def _joined(
    said: list[tuple[str, str]], ask: Round | None, glosses: dict[str, str]
) -> dict[str, Any]:
    all_said = [*said, *([(ask.ask.thai, ask.ask.english)] if ask else [])]
    line = set_words(" ".join(t for t, _ in all_said), " ".join(e for _, e in all_said))
    return {**line, "glosses": {**GLOSSES, **glosses}}


def set_line(picture: Picture) -> dict[str, Any] | None:
    """Her line, where what the learner said is one of the answers, or nothing was said yet; None where Claude hears it."""
    drill = drill_of(picture)
    return None if drill.heard is None else line_of(picture, _did(drill, drill.heard, None), None)


def on_pad(picture: Picture, did: Any) -> str:
    """The sentence on the pad once she has told them, which the app is sent word by word with their meanings."""
    drill = picture.drill
    if drill is None or drill.now is None or did["how"] or did["help"] != TOLD:
        return ""
    return str(did["fixed"]["thai"]) if did["fixed"] else drill.now.answer.thai


def _unused(did: Any, picture: Picture) -> bool:
    """Whether Claude's line isn't the one that's said, so it isn't worth asking for again."""
    now = drill_of(picture).now
    what = did.get("heard") if isinstance(did, dict) else None
    return what == "almost" or (what == "right" and now is not None and now.kind != "free")


def _people(picture: Picture, language: Code) -> str:
    return f"The learner is your student. You are their tutor, {TUTOR}, a woman."


RULES = Rules(
    intro=_intro,
    turn_parts=_parts,
    first=lambda picture: "a question whose answer has what's being drilled in it",
    shown="",
    problem=lambda raw, picture: "",
    clean=_clean,
    over=_over,
    situation="the learner was drilling a word with their tutor",
    # Every line was put right as it was said, so the app asks for none.
    feedback=" The learner was drilling a word with their tutor, who put each line right as it was said.",
    feedback_parts=lambda picture: [f"What was drilled: {drill_of(picture).title}."],
    did="did",
    did_schema=_schema,
    name_of=lambda about, picture: "",
    word_of=lambda about, picture: "",
    people=_people,
    exact=_unused,
)
