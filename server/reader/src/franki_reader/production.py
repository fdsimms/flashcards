"""Checking what the owner wrote in the language (docs/read-and-listen/architecture.md, Using the
language): a sentence with a word just learned (the app's Use today's words), their own way of
saying a Sentences prompt (Check mine), and their retelling of a text just read (Retell it).

Asked only on the owner's tap, one call each, never ahead of time, and the answer isn't kept: what
it cost goes in `call_costs` as "production". Nothing here grades a card. The app shows the answer;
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

from franki_reader.claude_errors import didnt_answer
from franki_reader.generator import MODEL, Usage, usage_of
from franki_reader.languages import LANGUAGES, Code
from franki_reader.spaced import common_words, fold, lemma

MAX_TOKENS = 2000
MAX_ATTEMPT = 1200  # characters of the owner's writing sent
MAX_CHARS = 400  # a note
MAX_NOTES = 3
MAX_RETELL_NOTES = 4
MAX_WORDS = 4  # words from the text a retelling could have used

VERDICTS = ("right", "almost", "wrong")
Verdict = Literal["right", "almost", "wrong"]
Kind = Literal["sentence", "translate", "frame"]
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

SENTENCE_SYSTEM = (
    "You are a native-speaker tutor. The learner just learned a word and wrote a sentence of their "
    "own with it, in the language. Judge the sentence, and whether the word is used with its right "
    "meaning (any form of it counts). Give `used_word`: false when the sentence doesn't use the "
    "word or a form of it at all. " + _JUDGE
)

TRANSLATE_SYSTEM = (
    "You are a native-speaker tutor. The learner was asked to say an English sentence in the "
    "language, and wrote their version. A version written for the exercise is given; theirs is "
    "right if it is correct and natural, however different from that one. Give `used_word`: "
    "always true. " + _JUDGE
)

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "verdict": {"type": "string", "enum": list(VERDICTS)},
        "corrected": {"type": "string"},
        "english": {"type": "string"},
        "notes": {"type": "array", "items": {"type": "string"}},
        "hints": {"type": "array", "items": {"type": "string"}},
        "used_word": {"type": "boolean"},
    },
    "required": ["verdict", "corrected", "english", "notes", "hints", "used_word"],
    "additionalProperties": False,
}

RETELL_SYSTEM = (
    "You are a native-speaker tutor. The learner read a short text in the language and retold it in "
    "a few sentences of their own, in the language. The text is given, line by line with its "
    "English. " + _JUDGE.replace("one or two small slips", "a few small slips") + " Then give "
    f"`words`: up to {MAX_WORDS} words or short phrases from the text that the learner could have "
    "used in their retelling and didn't, each copied exactly as it appears in the text (`word`) with "
    "its English (`english`), most useful first. Give `left_out`: one short English sentence on the "
    "most important thing the retelling leaves out or gets wrong about what happens, or an empty "
    "string when it covers the story."
)

RETELL_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "verdict": {"type": "string", "enum": list(VERDICTS)},
        "corrected": {"type": "string"},
        "english": {"type": "string"},
        "notes": {"type": "array", "items": {"type": "string"}},
        "hints": {"type": "array", "items": {"type": "string"}},
        "words": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"word": {"type": "string"}, "english": {"type": "string"}},
                "required": ["word", "english"],
                "additionalProperties": False,
            },
        },
        "left_out": {"type": "string"},
    },
    "required": ["verdict", "corrected", "english", "notes", "hints", "words", "left_out"],
    "additionalProperties": False,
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
    word: str = ""  # sentence: the word to use
    meaning: str = ""  # sentence: what it means
    english: str = ""  # translate: the English the learner was asked to say
    reference: str = ""  # translate: the sentence written for it


@dataclass(frozen=True)
class RetellRequest:
    language: Code
    attempt: str
    lines: tuple[tuple[str, str], ...]  # each line's plain text and its English


# The checked answer, and what asking for it cost.
CheckAttempt = Callable[[AttemptRequest], Awaitable[tuple[dict[str, Any], Usage]]]
CheckRetell = Callable[[RetellRequest], Awaitable[tuple[dict[str, Any], Usage]]]


def attempt_message(request: AttemptRequest) -> str:
    lines = [f"Language: {LANGUAGES[request.language].name}"]
    if request.kind == "sentence":
        lines.append(f"The word: {request.word} ({request.meaning})")
    elif request.kind == "frame":
        lines.append(f"Meant to say: {request.english}")
        lines.append(f"Kinds of word that go in the gap: {request.meaning}")
    else:
        lines.append(f"Asked to say: {request.english}")
        lines.append(f"Written for the exercise: {request.reference}")
    lines.append(f"The learner wrote: {request.attempt[:MAX_ATTEMPT]}")
    return "\n".join(lines)


def retell_message(request: RetellRequest) -> str:
    lines = [f"Language: {LANGUAGES[request.language].name}", "The text:"]
    lines.extend(f"- {text} ({english})" for text, english in request.lines)
    lines.append(f"The learner's retelling: {request.attempt[:MAX_ATTEMPT]}")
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


def _judged(
    answer: dict[str, Any], attempt: str, most: int, language: Code
) -> dict[str, Any] | None:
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
        "notes": _notes(answer.get("notes"), most),
        "hints": []
        if verdict == "right"
        else _hints(answer.get("hints"), most, attempt.strip(), fixed, language),
    }


def clean_attempt(answer: dict[str, Any], request: AttemptRequest) -> dict[str, Any] | None:
    judged = _judged(answer, request.attempt, MAX_NOTES, request.language)
    if judged is None:
        return None
    # A sentence that doesn't use the word isn't right, however good it is otherwise.
    # A pattern's correction keeps its gap, once, or it can't be used in its place.
    if request.kind == "frame" and (
        judged["corrected"].count(GAP) != 1 or judged["english"].count(GAP) != 1
    ):
        return None
    used = answer.get("used_word") is not False or request.kind != "sentence"
    if not used and judged["verdict"] == "right":
        judged["verdict"] = "almost"
    return {**judged, "used_word": used}


def clean_retell(answer: dict[str, Any], request: RetellRequest) -> dict[str, Any] | None:
    """As `clean_attempt`, plus the text's words the retelling could have used, each kept only if it
    is in the text as written (with the line it's in) and not already in the retelling, and what it
    left out."""
    judged = _judged(answer, request.attempt, MAX_RETELL_NOTES, request.language)
    if judged is None:
        return None
    retold = request.attempt.casefold()
    words: list[dict[str, Any]] = []
    seen: set[str] = set()
    for w in answer.get("words") or []:
        if not isinstance(w, dict):
            continue
        word, english = w.get("word"), w.get("english")
        if not isinstance(word, str) or not isinstance(english, str):
            continue
        word, english = word.strip(), english.strip()
        key = word.casefold()
        if not word or not english or key in seen or key in retold:
            continue
        line = next(
            (i for i, (text, _) in enumerate(request.lines) if key in text.casefold()), None
        )
        if line is None:
            continue
        seen.add(key)
        words.append({"word": word, "english": english[:MAX_CHARS], "line": line})
    left_out = answer.get("left_out")
    return {
        **judged,
        "words": words[:MAX_WORDS],
        "left_out": left_out.strip()[:MAX_CHARS] if isinstance(left_out, str) else "",
    }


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
    text = next((b.text for b in response.content if b.type == "text"), None)
    if response.stop_reason in ("refusal", "max_tokens") or text is None:
        raise ProductionFailed("Claude didn't check this. Try again in a moment.", used)
    try:
        answer = json.loads(text)
    except json.JSONDecodeError as e:
        raise ProductionFailed("Claude's answer couldn't be read. Try again.", used) from e
    if not isinstance(answer, dict):
        raise ProductionFailed("Claude's answer couldn't be read. Try again.", used)
    return answer, used


def claude_attempt(client: anthropic.AsyncAnthropic) -> CheckAttempt:
    async def check(request: AttemptRequest) -> tuple[dict[str, Any], Usage]:
        system = {"sentence": SENTENCE_SYSTEM, "frame": FRAME_SYSTEM}.get(
            request.kind, TRANSLATE_SYSTEM
        )
        answer, used = await ask_structured(client, system, attempt_message(request), SCHEMA)
        cleaned = clean_attempt(answer, request)
        if cleaned is None:
            raise ProductionFailed("Claude didn't check this. Try again in a moment.", used)
        return cleaned, used

    return check


def claude_retell(client: anthropic.AsyncAnthropic) -> CheckRetell:
    async def check(request: RetellRequest) -> tuple[dict[str, Any], Usage]:
        answer, used = await ask_structured(
            client, RETELL_SYSTEM, retell_message(request), RETELL_SCHEMA
        )
        cleaned = clean_retell(answer, request)
        if cleaned is None:
            raise ProductionFailed(
                "Claude didn't check your retelling. Try again in a moment.", used
            )
        return cleaned, used

    return check
