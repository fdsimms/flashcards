"""One-minute talk (docs/read-and-listen/architecture.md, "One-minute talk"): the learner talks about one
topic for a minute on three different days, and the phone sends the words it heard. Claude picks at most
`MAX_FIXES` things to say right the next day, and the words are split here so the app can count them (Thai
has no spaces). The recordings stay on the phone and the talk itself isn't kept: only a corrected
sentence is, with the other corrections (corrections.py). Nothing here grades a card.

It is Situations' feedback for one long turn, so it shares how that call is made and what a mistake is."""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

import anthropic

from franki_reader import speaker
from franki_reader.corrections import KIND_PROPERTIES, NewCorrection, kind_ask, mistake_of
from franki_reader.coverage import Checker, is_word
from franki_reader.generator import Usage
from franki_reader.languages import LANGUAGES, Code
from franki_reader.lesson import Learner
from franki_reader.mishearing import PHONE_SPELLS, only_spelled, only_stumbled
from franki_reader.production import MAX_CHARS
from franki_reader.situations import (
    NEW_WORDS_ASK,
    NEW_WORDS_SCHEMA,
    ask_claude,
    line_words,
)

# Few enough to say right the next day.
MAX_FIXES = 2
MAX_TOPIC = 80
# A minute of the fastest talk there is, and then some.
MAX_TALK = 4000
TOKENS = 3000

SYSTEM = (
    "You are a native-speaker tutor. The learner talked about one topic for a minute, without stopping, "
    "and will talk about it again tomorrow. Below is what a phone's speech recognition wrote down, all in "
    f"one piece and with no punctuation. Pick the mistakes most worth fixing before tomorrow: at most "
    f"{MAX_FIXES}, fewer when fewer matter, and none when what they said was right. Prefer one that made a "
    "sentence hard to understand, then one they are likely to make again on this topic. For each, give "
    "`said` (the shortest whole sentence or clause that has the mistake, copied from the text below "
    "character for character), `corrected` (the same with only its mistakes fixed), `corrected_english` "
    f"(what `corrected` says in English, all of it, under {MAX_CHARS} characters) and `note` (one short "
    f"plain English sentence on what changed; under {MAX_CHARS} characters) and `new_words` "
    f"({NEW_WORDS_ASK}). Never add something they "
    "didn't say, and never correct style: a plain sentence a speaker would accept is right."
    " The text can hold the sounds they made while thinking (um, อ่า, เอ่อ, えっと), a word they started over"
    " and a sentence they gave up on. Those are not mistakes: leave the sounds and the restarts out of"
    " `corrected`. The phone also mishears: a word that makes no sense there may be one that sounds like it,"
    " so don't correct a sentence whose only problem could be that. Do not use em dashes."
)

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "fixes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "said": {"type": "string"},
                    "corrected": {"type": "string"},
                    "corrected_english": {"type": "string"},
                    "note": {"type": "string"},
                    "new_words": NEW_WORDS_SCHEMA,
                    **KIND_PROPERTIES,
                },
                "required": [
                    *("said", "corrected", "corrected_english", "note", "new_words"),
                    *KIND_PROPERTIES,
                ],
                "additionalProperties": False,
            },
        },
    },
    "required": ["fixes"],
    "additionalProperties": False,
}


@dataclass(frozen=True)
class Talk:
    language: Code
    topic: str
    text: str
    learner: Learner | None = None


CheckTalk = Callable[[Talk], Awaitable[tuple[dict[str, Any], Usage]]]


def system(talk: Talk) -> str:
    judged = speaker.judge_note(talk.language, talk.learner)
    return (
        f"{SYSTEM} {PHONE_SPELLS}"
        + (f" {judged}" if judged else "")
        + kind_ask(talk.language, "each of `fixes`")
    )


def message(talk: Talk) -> str:
    return (
        f"Language: {LANGUAGES[talk.language].name}\nTopic: {talk.topic}\n"
        f"What the phone wrote down:\n{talk.text}"
    )


def words_of(text: str, checker: Checker) -> list[str]:
    """The talk's words in order, spaces and punctuation left out. Thinking sounds are still among
    them: the app knows those (src/reader/hesitation.ts) and leaves them out of its count."""
    return [w for w in checker.segment(text) if is_word(w)]


def clean_fixes(answer: dict[str, Any], talk: Talk, checker: Checker) -> list[dict[str, Any]]:
    """The fixes the app can show: of something in the talk word for word, which changes it, and
    says what it means, with the words it needed (`new_words`). One sentence is corrected once."""
    out: list[dict[str, Any]] = []
    taken: set[str] = set()
    for item in answer.get("fixes") or []:
        if not isinstance(item, dict):
            continue
        said, corrected, english, note = (
            " ".join(v.split()) if isinstance(v := item.get(k), str) else ""
            for k in ("said", "corrected", "corrected_english", "note")
        )
        if not said or not corrected or not english or said == corrected or "—" in corrected:
            continue
        if only_stumbled(talk.language, said, corrected) or only_spelled(
            talk.language, said, corrected
        ):
            continue
        if said not in talk.text or any(said in f["said"] or f["said"] in said for f in out):
            continue
        if len(out) == MAX_FIXES:
            break
        out.append(
            {
                "said": said,
                "corrected": corrected,
                "corrected_english": english[:MAX_CHARS],
                "note": note[:MAX_CHARS],
                "new_words": line_words(item.get("new_words"), said, taken, checker),
                "mistake": mistake_of(item, said, talk.language),
            }
        )
    return out


def corrections_of(fixes: list[dict[str, Any]]) -> dict[int, NewCorrection]:
    """The fixes to keep for the Mistakes page, by their place: those with a mistake Claude named."""
    return {
        i: NewCorrection(f["said"], f["corrected"], f["corrected_english"], f["note"], f["mistake"])
        for i, f in enumerate(fixes)
        if f["mistake"] is not None
    }


def claude_talk(client: anthropic.AsyncAnthropic) -> CheckTalk:
    async def check(talk: Talk) -> tuple[dict[str, Any], Usage]:
        messages = [{"role": "user", "content": message(talk)}]
        return await ask_claude(client, system(talk), messages, SCHEMA, TOKENS)

    return check
