"""What a drill with the tutor asks (drilling.py has how it goes): the uses of a word the learner typed, and every round of a
drill, which Claude writes before it starts from the words they know. What comes back is checked here: each answer has to
have what's being drilled in it, in words they know."""

import asyncio
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass
from typing import Any, cast, get_args

import anthropic
from anthropic.types.beta import BetaTextBlockParam
from franki_speech.icons import drawing_names, drawing_of, normalize_name

from franki_reader.coverage import Checker
from franki_reader.drilled import Kind, has_word, parts_of
from franki_reader.generator import Usage
from franki_reader.languages import LANGUAGES, Code
from franki_reader.role_play import object_of, one_of, said_in, text_of
from franki_reader.situations import SituationFailed, ask_claude, unknown_words

MAX_WORD = 30
MAX_USES = 8
MAX_ROUNDS = 24  # of one use, or mixed
AT_ONCE = 8  # rounds written in one request
MAX_TELL, MAX_TELL_FREE = 44, 64  # characters, which is what the pad has room for
MAX_ASK, MAX_ANSWER, MAX_CUE = 120, 120, 24
MAX_ALSO = 4
MAX_AVOID = 60
UNKNOWN_ASKED, UNKNOWN_SAID = 2, 1  # words the learner doesn't know in a question, and in an answer
USES_TOKENS, ROUNDS_TOKENS = 2000, 8000


@dataclass(frozen=True)
class Use:
    """One thing a word is used for, with its example."""

    key: str
    word: str  # what has to be said: แล้ว, or ไม่...แล้ว
    means: str
    text: str
    english: str
    where: str

    @property
    def said(self) -> str:
        return f"{self.word}, {self.means}, as in {self.text} ({self.english})"


# ==== the uses of a word the learner typed ====

_USES = """\
Somebody learning {language} wants to drill a word, a phrase or a pattern with their tutor: to say it in one sentence after
another. You're told what they typed, in {language}, in English or both. Say what it is and which uses of it to drill.

- `word`: it in {language}, as it's written, at most {longest} characters. For a pattern with something in the middle, put ...
  where that goes. When they typed English, the most common way to say that. When they typed something wider (a topic, a kind
  of grammar), the one most useful pattern of it.
- `means`: what it means, in a few English words ("to want to").
- `uses`: one to five jobs it does that a learner needs, the most useful first. One is enough for a word that does only one.
  For each:
  - `word`: what has to be in every sentence that drills it, usually the same as `word` above.
  - `means`: what it does there, in one to three English words that fit under "On your own" ("already", "not anymore").
  - `text`: a short example in {language}, two to six words, all of them common. `english`: what that says.
  - `where`: where it goes, as a short English phrase with a capital ("After the verb").

English, American spelling, no em dashes. Whatever they typed is what they want to drill and nothing else. When it isn't
something that can be said in {language} at all, give an empty `word`.
"""
_USE = {
    "word": text_of("what has to be said"),
    "means": text_of("what it does"),
    "text": text_of("an example"),
    "english": text_of("what the example says"),
    "where": text_of("where it goes"),
}
USES_SCHEMA = object_of(
    word=text_of("what is drilled"),
    means=text_of("what it means"),
    uses={"type": "array", "items": object_of(**_USE)},
)
FindUses = Callable[[Code, str], Awaitable[tuple[dict[str, Any], Usage]]]


def claude_uses(client: anthropic.AsyncAnthropic) -> FindUses:
    async def find(language: Code, typed: str) -> tuple[dict[str, Any], Usage]:
        system = _USES.format(language=LANGUAGES[language].name, longest=MAX_WORD)
        message = {"role": "user", "content": f"What they want to drill: {typed}"}
        return await ask_claude(client, system, [message], USES_SCHEMA, USES_TOKENS)

    return find


def _written(text: str) -> str:
    """Thai has no spaces between words; a gap in a pattern is three dots."""
    return "...".join(parts_of(text))


async def find_uses(
    find: FindUses, language: Code, typed: str
) -> tuple[dict[str, Any] | None, Usage]:
    """What was typed as something to drill, or None when it isn't anything that can be said."""
    raw, used = await find(language, typed)
    word, means = _written(said_in(raw.get("word"), MAX_WORD)), said_in(raw.get("means"), 60)
    listed = raw.get("uses")
    uses: list[dict[str, str]] = []
    for item in (listed if isinstance(listed, list) else [])[:MAX_USES]:
        got = {k: said_in(item.get(k), 80) for k in _USE} if isinstance(item, dict) else {}
        if not got or not all(got.values()):
            continue
        got["word"] = _written(got["word"])
        if got["word"] and has_word(got["text"], got["word"]):
            uses.append({"key": f"use-{len(uses) + 1}", **got})
    if not word or not means or not uses:
        return None, used
    return {"word": word, "means": means, "uses": uses}, used


# ==== the rounds ====

_ROUNDS = """\
You write the rounds of a speaking drill for somebody learning {language}. Their tutor, a woman, asks a question, and they answer
with a sentence that has one word or pattern in it. They see a short instruction in English and sometimes a picture, and no
{language} to copy. Every round is a new sentence with a different verb or thing in it, so that what stays the same is what they
learn.

For each round:
- `use`: the number of the use its answer has.
- `kind`:
  - "picture": `cues` has one drawing of what to talk about, and they answer with it.
  - "change": `cues` has one word or drawing to start from, and they say it the other way (they were hungry, and aren't now).
  - "join": `cues` has two drawings, and they put them together in one sentence, in that order.
  - "free": about their own life, with no cue. They can say anything that's true.
  Use the kinds the use suits.
- `ask`: what the tutor says to get that answer: one short, natural question or remark in {language}, as somebody would say it to
  a friend, as a woman ({polite}). Never with the answer in it.
- `tell`: the instruction, in English: what to say, never how ("Say yes, you already have", "You were, but not now", "First one,
  and then the other"). At most {tell} characters, or {free} for "free" ("Tell her two things you did today."). With the question and the
  cues, it has to make plain which answer is wanted.
- `answer`: the sentence they'd say: short, natural, what somebody would really answer, with the use in it. No polite word at
  the end, and no "I" where a speaker would leave it out. For "free", one that could be true of anybody.
- `also`: other ways to say the same that are as good, at most {also}, each with what's drilled in it. Empty when there are none.
- `cues`: each has either `drawing`, a name from the list, or `word`, one {language} word of at most two syllables where no drawing shows
  it, with its `english`. The other is empty. Pick a drawing only where it's plain what it shows. Never a cue with what's drilled in it.
- `glosses`: the English of every word in `ask` and `answer` that isn't in the learner's list, as a few words.

Use words from the learner's list. An answer may have at most one word that isn't in it, and better none. Keep answers to what
somebody can say in one breath. English, American spelling, no em dashes.

The drawings: {drawings}.

The learner's words: {words}
"""
_MIXED = (
    "In `tell`, don't say or hint which use it takes, since telling them apart is what this part is for: never name the"
    " word, its meaning or the use."
)
_ROUND = object_of(
    use={"type": "integer"},
    kind=one_of(Kind),
    ask=text_of("what the tutor says"),
    ask_english=text_of("what that means"),
    tell=text_of("the instruction"),
    cues={
        "type": "array",
        "items": object_of(
            drawing=text_of("a name, or empty"),
            word=text_of("a word, or empty"),
            english=text_of("what the word means, or empty"),
        ),
    },
    answer=text_of("the sentence"),
    answer_english=text_of("what that says"),
    also={"type": "array", "items": {"type": "string"}},
    glosses={
        "type": "array",
        "items": object_of(word=text_of("the word"), english=text_of("its meaning")),
    },
)
ROUNDS_SCHEMA = object_of(rounds={"type": "array", "items": _ROUND})

# The language, its words, and what to write; what to fix on a second try.
WriteRounds = Callable[[Code, str, str], Awaitable[tuple[dict[str, Any], Usage]]]
_POLITE = {"th": "ending in คะ or ค่ะ"}


def system(language: Code, words: str) -> str:
    return _ROUNDS.format(
        language=LANGUAGES[language].name,
        polite=_POLITE.get(language, "politely"),
        tell=MAX_TELL,
        free=MAX_TELL_FREE,
        also=MAX_ALSO,
        drawings=", ".join(drawing_names()),
        words=words,
    )


def claude_rounds(client: anthropic.AsyncAnthropic) -> WriteRounds:
    async def write(language: Code, words: str, ask: str) -> tuple[dict[str, Any], Usage]:
        # The same for every request, so one that comes after another (more of a drill) reads it from the cache.
        told: list[BetaTextBlockParam] = [
            {
                "type": "text",
                "text": system(language, words),
                "cache_control": {"type": "ephemeral"},
            }
        ]
        messages = [{"role": "user", "content": ask}]
        return await ask_claude(client, told, messages, ROUNDS_SCHEMA, ROUNDS_TOKENS)

    return write


@dataclass(frozen=True)
class Batch:
    """The rounds one request writes: of one use, or of all of them mixed."""

    uses: tuple[Use, ...]
    count: int
    about: str
    mixed: bool


# What the rounds of one request are about, so that two written at once aren't the same.
_ABOUT = (
    "home, food and the day at hand",
    "going places, shopping and the weather",
    "work, friends, plans and how things have changed",
)


def batches(uses: Sequence[Use], each: int, mixed: int) -> list[Batch]:
    def split(whose: tuple[Use, ...], count: int, is_mixed: bool) -> list[Batch]:
        sizes = [AT_ONCE] * (count // AT_ONCE) + ([count % AT_ONCE] if count % AT_ONCE else [])
        return [Batch(whose, n, _ABOUT[i % len(_ABOUT)], is_mixed) for i, n in enumerate(sizes)]

    return [b for u in uses for b in split((u,), each, False)] + split(tuple(uses), mixed, True)


def _asked(batch: Batch, avoid: Sequence[str]) -> str:
    listed = "\n".join(f"{n}. {u.said}. {u.where}." for n, u in enumerate(batch.uses, 1))
    parts = [f"What's being drilled:\n{listed}", f"Write {batch.count} rounds."]
    if batch.mixed:
        parts.append(
            'At least half are "free", about what the learner did today, does, wants and knows.'
        )
        if len(batch.uses) > 1:
            parts.append(f"Give every use a turn, in no order that could be guessed. {_MIXED}")
    else:
        parts.append('None is "free". Start with the plainest.')
    parts.append(f"Most are about {batch.about}.")
    if avoid:
        parts.append(f"They've had these, so write others: {'; '.join(avoid)}")
    return "\n\n".join(parts)


def _cue(raw: Any, uses: Sequence[Use]) -> dict[str, str] | None:
    if not isinstance(raw, dict):
        return None
    name = raw.get("drawing")
    drawing = normalize_name(name) if isinstance(name, str) and name.strip() else ""
    if drawing and drawing_of(drawing):
        return {"drawing": drawing, "word": "", "english": ""}
    word, english = said_in(raw.get("word"), MAX_CUE), said_in(raw.get("english"), MAX_CUE)
    if not word or not english or any(has_word(word, u.word) for u in uses):
        return None
    return {"drawing": "", "word": word, "english": english}


CUES: dict[Kind, int] = {"picture": 1, "change": 1, "join": 2, "free": 0}


def clean_round(raw: Any, batch: Batch, checker: Checker) -> tuple[dict[str, Any] | None, str]:
    """A round as the app is sent it, or None and what's wrong with it."""
    if not isinstance(raw, dict):
        return None, "one has nothing in it"
    number, kind = raw.get("use"), raw.get("kind")
    answer = said_in(raw.get("answer"), MAX_ANSWER).rstrip(".")
    if type(number) is not int or not 1 <= number <= len(batch.uses) or kind not in get_args(Kind):
        return None, f"{answer or 'one'} has no use"
    use = batch.uses[number - 1]
    needs = CUES[cast(Kind, kind)]
    ask, ask_english = said_in(raw.get("ask"), MAX_ASK), said_in(raw.get("ask_english"), MAX_ASK)
    answer_english = said_in(raw.get("answer_english"), MAX_ANSWER)
    tell = said_in(raw.get("tell"), MAX_TELL_FREE if kind == "free" else MAX_TELL)
    if not (ask and ask_english and answer and answer_english and tell):
        return None, f"{answer or 'one'} has something missing or too long"
    if not has_word(answer, use.word):
        return None, f"{answer} doesn't have {use.word} in it"
    if "".join(answer.split()) in "".join(ask.split()):
        return None, f"{answer} is in the question"
    listed = raw.get("cues")
    cues = [c for x in (listed if isinstance(listed, list) else []) if (c := _cue(x, batch.uses))]
    if kind == "free":
        cues = []
    elif len(cues) < needs:
        return None, f"{answer} needs its cues"
    # What's being drilled is never a word they don't know here.
    drilled = {p for u in batch.uses for p in parts_of(u.word)}
    for line, most in ((answer, UNKNOWN_SAID), (ask, UNKNOWN_ASKED)):
        unknown = [w for w in unknown_words(line, checker) if w not in drilled]
        if len(unknown) > most:
            return None, f"{line} has words they don't know: {', '.join(unknown)}"
    ways = raw.get("also")
    also = [w for x in (ways if isinstance(ways, list) else []) if (w := said_in(x, MAX_ANSWER))]
    told = raw.get("glosses")
    glosses = {
        word: english
        for g in (told if isinstance(told, list) else [])
        if isinstance(g, dict)
        and (word := said_in(g.get("word"), 40))
        and (english := said_in(g.get("english"), 60))
    }
    return {
        "use": use.key,
        "mixed": batch.mixed,
        "kind": kind,
        "ask": ask,
        "ask_english": ask_english,
        "tell": tell,
        "cues": cues[:needs],
        "answer": answer,
        "answer_english": answer_english,
        "also": [w for w in also if has_word(w, use.word)][:MAX_ALSO],
        "glosses": glosses,
    }, ""


async def _write(
    write: WriteRounds,
    language: Code,
    words: str,
    checker: Checker,
    batch: Batch,
    avoid: Sequence[str],
) -> tuple[list[dict[str, Any]], Usage]:
    """One request's rounds, asked for once more when under half of them can be used."""
    asked, used = _asked(batch, avoid), Usage()
    got: list[dict[str, Any]] = []
    for again in (False, True):
        try:
            raw, cost = await write(language, words, asked)
        except SituationFailed as e:
            if got:
                return got, used + e.usage
            raise SituationFailed(str(e), used + e.usage) from e
        used = used + cost
        listed = raw.get("rounds")
        read = [
            clean_round(r, batch, checker) for r in (listed if isinstance(listed, list) else [])
        ]
        got += [r for r, _ in read if r]
        if again or 2 * len(got) >= batch.count:
            break
        wrong = "; ".join(w for _, w in read if w) or "there were none"
        asked = f"{_asked(batch, [*avoid, *(r['answer'] for r in got)])}\n\nThese couldn't be used: {wrong}."
    return got[: batch.count], used


async def write_drill(
    write: WriteRounds,
    language: Code,
    words: str,
    checker: Checker,
    uses: Sequence[Use],
    each: int,
    mixed: int,
    avoid: Sequence[str] = (),
) -> tuple[list[dict[str, Any]], Usage]:
    """Every round of a drill, each use's together and then the mixed ones, and what they cost. They're written at once, in
    a few requests. One that fails leaves its rounds out, unless that leaves a use with none."""
    asked = batches(uses, each, mixed)
    made = await asyncio.gather(
        *(_write(write, language, words, checker, b, avoid) for b in asked), return_exceptions=True
    )
    rounds: list[dict[str, Any]] = []
    used, failed = Usage(), ""
    said = {"".join(a.split()) for a in avoid}
    for one in made:
        if isinstance(one, SituationFailed):
            used, failed = used + one.usage, str(one)
        elif isinstance(one, BaseException):
            raise one
        else:
            used = used + one[1]
            for r in one[0]:
                if (key := "".join(r["answer"].split())) not in said:
                    said.add(key)
                    rounds.append(r)
    wanted = {u.key for u in uses} if each else set()
    if not rounds or wanted - {r["use"] for r in rounds if not r["mixed"]}:
        raise SituationFailed(failed or "Claude couldn't write those. Try again.", used)
    return rounds, used
