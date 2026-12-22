"""Checking what the owner wrote in the language (docs/read-and-listen/architecture.md, Using the
language): their own way of saying a Sentences prompt (Check mine) or a cram's line (Check and
save), and a sentence pattern of their own (New frame's Check with Claude).

Asked only on the owner's tap, one call each, never ahead of time, and the answer isn't kept, except
that a Sentences attempt's first correction is (corrections.py): what it cost goes in `call_costs` as
"production". Nothing here grades a card. The app shows the answer;
the owner marks a sentence Missed it or Got it themselves, or nothing at all.
"""

import json
import re
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from functools import cache
from typing import Any, Literal, cast

import anthropic
from anthropic.types.beta import BetaMessageParam, BetaOutputConfigParam

from franki_reader.claude_errors import CUT_OFF, CutOff, NoAnswer, answer_text, didnt_answer
from franki_reader.generator import MODEL, Usage, usage_of
from franki_reader.languages import LANGUAGES, Code
from franki_reader.lesson import Learner
from franki_reader.spaced import common_words, fold, lemma
from franki_reader.speaker import judge_note

MAX_TOKENS = 2000
MAX_ATTEMPT = 1200  # characters of the owner's writing sent
MAX_CHARS = 400  # a note
MAX_NOTES = 3

VERDICTS = ("right", "almost", "wrong")
Verdict = Literal["right", "almost", "wrong"]
Kind = Literal["translate", "frame"]
GAP = "___"  # where a sentence pattern's word goes, as the owner types it

_JUDGE = (
    'Give `verdict`: "right" (correct, and something a native speaker would say), "almost" '
    "(one or two small slips: an ending, an article, a case, word order, a tone or accent mark) or "
    '"wrong" (it doesn\'t make sense, says something else, or has more than two mistakes). Give '
    "`corrected`: the learner's own writing with only the mistakes fixed, keeping their words and "
    "meaning wherever they work; exactly their writing when it is right. Write it as plain text in "
    "the language, with no markup. Give `english`: what `corrected` means, in English. Give "
    f"`notes`: at most {MAX_NOTES} short notes in plain English, each naming one thing that changed "
    f"and why (under {MAX_CHARS} characters, the language's words written as they are), most "
    "important first; for a right answer, one note at most, only when a different wording is "
    f"clearly more usual. Give `hints`: for a verdict other than right, at most {MAX_NOTES} short "
    "hints in plain English, one for each mistake, most important first. The learner sees them "
    "before the correction and tries again, so a hint says where the mistake is and what kind it "
    "is (a verb ending that doesn't match its subject, a word that isn't needed, the wrong case "
    "after a preposition) and never gives the fix: it contains no word of the language that is in "
    "`corrected` and not in their writing. For a right answer, no hints. Never mark the learner down for wording that differs from what you would "
    "have written, as long as it is correct and natural. Do not use em dashes."
)

FRAME_SYSTEM = (
    "You are a native-speaker tutor. The learner wrote a sentence pattern in the language for an "
    "everyday phrase, with ___ where a word goes (any word of the kinds named fills it), to say the "
    "English given. Judge whether a native speaker would say it that way in everyday speech, "
    "polite but not formal, with such a word in the gap, and whether it says what the English "
    "says. Keep ___ exactly once in `corrected` and in `english`, in the same place the meaning "
    "puts the word. " + _JUDGE
)

TRANSLATE_SYSTEM = (
    "You are a native-speaker tutor. The learner was asked to say an English sentence in the "
    "language, and wrote their version. A version written for the exercise is given; theirs is "
    "right if it is correct and natural, however different from that one. " + _JUDGE
)

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "verdict": {"type": "string", "enum": list(VERDICTS)},
        "corrected": {"type": "string"},
        "english": {"type": "string"},
        "notes": {"type": "array", "items": {"type": "string"}},
        "hints": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["verdict", "corrected", "english", "notes", "hints"],
    "additionalProperties": False,
}


KIND_FIELDS = ("kind", "case", "governor")
KIND_SCHEMA: dict[str, Any] = {
    **SCHEMA,
    "properties": {**SCHEMA["properties"], **{k: {"type": "string"} for k in KIND_FIELDS}},
    "required": [*SCHEMA["required"], *KIND_FIELDS],
}


class ProductionFailed(Exception):
    """Written to be shown as it is. `usage` is what the failed call was billed for, when Claude
    answered at all: the caller keeps it (store.save_call_cost)."""

    def __init__(self, message: str, usage: Usage | None = None) -> None:
        super().__init__(message)
        self.usage = usage or Usage()


@dataclass(frozen=True)
class AttemptRequest:
    language: Code
    kind: Kind
    attempt: str
    meaning: str = ""  # frame: the kinds of word that go in the gap
    english: str = ""  # translate: the English the learner was asked to say
    reference: str = ""  # translate: the sentence written for it
    # Whose forms the learner uses about themselves (speaker.py); None when they haven't said.
    learner: Learner | None = None
    # The sentence that asks for the kind of its mistake (corrections.kind_ask), when the correction
    # is kept; empty asks for none.
    kind_ask: str = ""


# The checked answer, and what asking for it cost.
CheckAttempt = Callable[[AttemptRequest], Awaitable[tuple[dict[str, Any], Usage]]]


def attempt_message(request: AttemptRequest) -> str:
    lines = [f"Language: {LANGUAGES[request.language].name}"]
    if request.kind == "frame":
        lines.append(f"Meant to say: {request.english}")
        lines.append(f"Kinds of word that go in the gap: {request.meaning}")
    else:
        lines.append(f"Asked to say: {request.english}")
        lines.append(f"Written for the exercise: {request.reference}")
    if judged := judge_note(request.language, request.learner):
        lines.append(judged)
    lines.append(f"The learner wrote: {request.attempt[:MAX_ATTEMPT]}")
    return "\n".join(lines)


def _notes(raw: object, most: int) -> list[str]:
    if not isinstance(raw, list):
        return []
    out = [n.strip()[:MAX_CHARS] for n in raw if isinstance(n, str) and n.strip()]
    return out[:most]


_WORD = re.compile(r"[^\W\d_]+")
# A span a hint quotes ("dem", «na», ‘ein’): the words in it are named, not English prose.
_QUOTED = re.compile(r'["“”„«»]([^"“”„«»]+)["“”„«»]|‘([^’]+)’')
# A hint's word this common in English is read as its prose, not the target language's word.
ENGLISH_PROSE_RANK = 3000


@cache
def _english_prose_words() -> frozenset[str]:
    return frozenset(common_words("en")[:ENGLISH_PROSE_RANK])


def _english_prose(word: str) -> bool:
    common = _english_prose_words()
    return lemma(word, "en") in common or fold(word, "en") in common


def _gives_away(hint: str, fixes: set[str], corrected: set[str], language: Code) -> bool:
    """Whether `hint` names a word of the fix. A word it quotes counts, and so does one in a run of
    two or more words the correction has ("in die Schule"), which is the target language written
    out. Any other counts unless it's a common English word, since the hint is written in English
    and "in", "a" or "die" are the hint's own words as often as the fix's (for English, all are)."""
    quoted = {
        w.casefold() for span in _QUOTED.findall(hint) for part in span for w in _WORD.findall(part)
    }
    words = [w.casefold() for w in _WORD.findall(hint)]
    in_run = set()
    for i, w in enumerate(words):
        if w in corrected and (
            (i > 0 and words[i - 1] in corrected)
            or (i + 1 < len(words) and words[i + 1] in corrected)
        ):
            in_run.add(w)
    named = {
        w
        for w in words
        if w in quoted or w in in_run or (language != "en" and not _english_prose(w))
    }
    return bool(named & fixes)


def _unspaced_words(text: str, language: Code) -> set[str]:
    """The words of a language written without spaces, split as the reader splits it: Thai by
    PyThaiNLP's dictionary, Japanese by Sudachi."""
    if language == "ja":
        from franki_reader.japanese import morphemes

        pieces = [m.surface for m in morphemes(text)]
    else:
        from pythainlp.tokenize import word_tokenize

        pieces = word_tokenize(text, engine="newmm")
    return {p.strip() for p in pieces if any(c.isalpha() for c in p)}


def _hints(raw: object, most: int, attempt: str, corrected: str, language: Code) -> list[str]:
    """The hints shown before the correction, each kept only if it doesn't give a fix away: none
    names a word that is in `corrected` and not in the learner's `attempt` (`_gives_away`). In a
    language written without spaces the words are split first, and a hint holding a fix's word
    anywhere gives it away, since the English around it never writes that script. One that does is
    dropped, never trimmed."""
    if not LANGUAGES[language].spaced:
        fixes = _unspaced_words(corrected, language) - _unspaced_words(attempt, language)
        return [hint for hint in _notes(raw, most) if not any(f in hint for f in fixes)][:most]
    wrote = {w.casefold() for w in _WORD.findall(attempt)}
    fixed = {w.casefold() for w in _WORD.findall(corrected)}
    fixes = fixed - wrote
    return [hint for hint in _notes(raw, most) if not _gives_away(hint, fixes, fixed, language)][
        :most
    ]


def _judged(answer: dict[str, Any], attempt: str, language: Code) -> dict[str, Any] | None:
    """The verdict, corrected writing, its English, notes and hints, trimmed; None without a verdict
    from the list. A right answer's corrected writing is the learner's own, whatever came back."""
    verdict = answer.get("verdict")
    corrected = answer.get("corrected")
    english = answer.get("english")
    if verdict not in VERDICTS or not isinstance(corrected, str) or not isinstance(english, str):
        return None
    fixed = attempt.strip() if verdict == "right" else corrected.strip()
    if not fixed or "—" in fixed:
        return None
    return {
        "verdict": verdict,
        "corrected": fixed,
        "english": english.strip()[:MAX_CHARS],
        "notes": _notes(answer.get("notes"), MAX_NOTES),
        "hints": []
        if verdict == "right"
        else _hints(answer.get("hints"), MAX_NOTES, attempt.strip(), fixed, language),
    }


def clean_attempt(answer: dict[str, Any], request: AttemptRequest) -> dict[str, Any] | None:
    judged = _judged(answer, request.attempt, request.language)
    if judged is None:
        return None
    # A pattern's correction keeps its gap, once, or it can't be used in its place.
    if request.kind == "frame" and (
        judged["corrected"].count(GAP) != 1 or judged["english"].count(GAP) != 1
    ):
        return None
    return judged


async def ask_structured(
    client: anthropic.AsyncAnthropic,
    system: str,
    message: str,
    schema: dict[str, Any],
    max_tokens: int = MAX_TOKENS,
) -> tuple[dict[str, Any], Usage]:
    """One structured answer from Claude, or ProductionFailed. Also the journal's (journal.py)."""
    output_config: BetaOutputConfigParam = {
        "effort": "medium",
        "format": {"type": "json_schema", "schema": schema},
    }
    messages = [{"role": "user", "content": message}]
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
        raise ProductionFailed(didnt_answer(e, ". Try again in a moment.")) from e
    used = usage_of(response)
    try:
        text = answer_text(response)
    except CutOff as e:
        raise ProductionFailed(CUT_OFF, used) from e
    except NoAnswer as e:
        raise ProductionFailed("Claude didn't check this. Try again in a moment.", used) from e
    try:
        answer = json.loads(text)
    except json.JSONDecodeError as e:
        raise ProductionFailed("Claude's answer couldn't be read. Try again.", used) from e
    if not isinstance(answer, dict):
        raise ProductionFailed("Claude's answer couldn't be read. Try again.", used)
    return answer, used


def claude_attempt(client: anthropic.AsyncAnthropic) -> CheckAttempt:
    async def check(request: AttemptRequest) -> tuple[dict[str, Any], Usage]:
        system = FRAME_SYSTEM if request.kind == "frame" else TRANSLATE_SYSTEM
        schema = SCHEMA if not request.kind_ask else KIND_SCHEMA
        answer, used = await ask_structured(
            client, system + request.kind_ask, attempt_message(request), schema
        )
        cleaned = clean_attempt(answer, request)
        if cleaned is None:
            raise ProductionFailed("Claude didn't check this. Try again in a moment.", used)
        if request.kind_ask and cleaned["verdict"] != "right":
            # As Claude named it: the route keeps it (corrections.py) and answers with what it kept.
            cleaned["kind"] = {k: answer.get(k) for k in KIND_FIELDS}
        return cleaned, used

    return check
