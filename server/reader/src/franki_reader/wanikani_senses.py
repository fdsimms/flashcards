"""The meaning lines of a WaniKani word's note, written by Claude when the word is handed off at Guru.

The app makes an Anki note for each WaniKani word that reaches Guru (src/wanikani/production.ts).
WaniKani's glosses aren't written to the house style (note_guide): it titles 早々 "as soon as", which
reads as a conjunction, lists glosses nobody would swap in ("quickly" beside it), and doesn't say which
are different senses. So before a batch of notes is saved the app sends each word's accepted glosses
and example sentences here, and Claude writes its meaning lines, one per sense, picking for each the
sentence that shows it (the owner's choice, 26 December 2026). The reading, the sentences and the
recording stay WaniKani's.

Generate, then verify: an answer is kept only when it has one to three plain meaning lines, and, with
more than one, each has its own sentence and a short label. A word whose answer doesn't pass is left
out, so the app writes WaniKani's glosses as they are. Nothing here reads or writes the collection.
"""

import json
import logging
import re
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any, cast

import anthropic
from anthropic.types.beta import BetaMessageParam, BetaOutputConfigParam

from franki_reader.claude_errors import CUT_OFF, CutOff, NoAnswer, answer_text, didnt_answer
from franki_reader.generator import MODEL, Usage, usage_of

log = logging.getLogger(__name__)

MAX_WORDS = 50  # the app's batch of words handed off at once (PRODUCTION_BATCH)
MAX_GLOSSES = 8  # a word's accepted glosses, the primary one first
MAX_SENTENCES = 3
MAX_SENSES = 3
MAX_LABEL = 24  # characters
MAX_MEANING = 60  # characters in one meaning line
MAX_TOKENS = 8000

SYSTEM = """\
You write the English meaning of Japanese words for a learner's flashcards, from the glosses WaniKani \
gives. Glosses are one sense when every one of them could translate the word in the same example \
sentence ("to return; to go back"). When one couldn't, they are different senses: 月 "moon; month" is \
two senses, since "the moon is full" and "next month" can't swap glosses."""

REQUEST = """\
For each numbered word below, write its meaning, one line per sense, the most common first, three at \
most. A line is one to three near-synonyms joined by "; ", in lowercase (proper nouns keep their \
capital); a verb starts with "to", and a noun has no "a" or "the". Keep WaniKani's wording where it is \
good, and change it where it isn't: drop a gloss that could mislead or only repeats another, and reword \
one that doesn't translate the word as used ("right after (arriving, starting)" for a suffix WaniKani \
calls "as soon as"). A short bracket may say which English sense is meant. Don't add a sense that none \
of the glosses names. No numbering, slashes or em dashes.

For a word with two or three senses, give each the number of the example sentence that shows it (a \
different sentence for each) and a label of one or two plain English words naming it ("moon", \
"month"). Leave out a sense no sentence shows. For a word with one sense, give sentence 0 and an empty \
label.

"""

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "words": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id": {"type": "integer"},
                    "senses": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "meaning": {"type": "string"},
                                "sentence": {"type": "integer"},
                                "label": {"type": "string"},
                            },
                            "required": ["meaning", "sentence", "label"],
                            "additionalProperties": False,
                        },
                    },
                },
                "required": ["id", "senses"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["words"],
    "additionalProperties": False,
}


class SensesFailed(Exception):
    """Written to be shown as it is. `usage` is what the failed call was billed for, when Claude
    answered at all."""

    def __init__(self, message: str, usage: Usage | None = None) -> None:
        super().__init__(message)
        self.usage = usage or Usage()


@dataclass(frozen=True)
class Sentence:
    ja: str
    en: str


@dataclass(frozen=True)
class Word:
    # WaniKani's subject id.
    id: int
    characters: str
    # The glosses WaniKani accepts, lowercased, the primary one first.
    glosses: list[str]
    sentences: list[Sentence]


@dataclass(frozen=True)
class Senses:
    id: int
    # One meaning line per sense, the most common first.
    meanings: list[str]
    # Each sense's example, as an index into the word's `sentences`, and its label. Both empty for a
    # word with one sense.
    sentences: list[int]
    labels: list[str]


# The words whose answer passed, and what asking cost.
SortSenses = Callable[[list[Word]], Awaitable[tuple[list[Senses], Usage]]]


def request_message(words: list[Word]) -> str:
    lines = [REQUEST]
    for n, w in enumerate(words, 1):
        lines.append(f"{n}. {w.characters}")
        lines += [f"   gloss {i}: {g}" for i, g in enumerate(w.glosses, 1)]
        lines += [f"   sentence {i}: {s.ja} ({s.en})" for i, s in enumerate(w.sentences, 1)]
    return "\n".join(lines)


def _line(value: object, limit: int) -> str | None:
    if not isinstance(value, str):
        return None
    text = " ".join(value.split())
    if not text or len(text) > limit or any(c in text for c in "|<>*~/—"):
        return None
    return text


def _meaning(value: object) -> str | None:
    text = _line(value, MAX_MEANING)
    # The app numbers the lines itself.
    return None if text is None or re.match(r"\d+[.)]", text) else text


def check(answer: dict[str, Any], words: list[Word]) -> list[Senses]:
    """The answer's words that pass, in the order asked. Numbers in the answer count from 1, as the
    request shows them; the result's indexes count from 0."""
    kept: dict[int, Senses] = {}
    raw = answer.get("words")
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict):
            continue
        n, senses = item.get("id"), item.get("senses")
        if not isinstance(n, int) or not 1 <= n <= len(words) or not isinstance(senses, list):
            continue
        word = words[n - 1]
        if word.id in kept or not 1 <= len(senses) <= MAX_SENSES:
            continue
        several = len(senses) > 1
        meanings: list[str] = []
        sentences: list[int] = []
        labels: list[str] = []
        for sense in senses:
            if not isinstance(sense, dict):
                break
            meaning = _meaning(sense.get("meaning"))
            if meaning is None:
                break
            meanings.append(meaning)
            if not several:
                continue
            sentence, label = sense.get("sentence"), _line(sense.get("label"), MAX_LABEL)
            if not isinstance(sentence, int) or not 1 <= sentence <= len(word.sentences):
                break
            if label is None:
                break
            sentences.append(sentence - 1)
            labels.append(label.lower())
        else:
            if len(set(meanings)) == len(meanings) and len(set(sentences)) == len(sentences):
                kept[word.id] = Senses(word.id, meanings, sentences, labels)
                continue
        log.info("The meaning for %s doesn't pass: %s", word.characters, senses)
    return [kept[w.id] for w in words if w.id in kept]


def claude_senses(client: anthropic.AsyncAnthropic) -> SortSenses:
    output_config: BetaOutputConfigParam = {
        "effort": "low",
        "format": {"type": "json_schema", "schema": SCHEMA},
    }

    async def sort(words: list[Word]) -> tuple[list[Senses], Usage]:
        if not words:
            return [], Usage()
        messages = [{"role": "user", "content": request_message(words)}]
        try:
            response = await client.beta.messages.create(
                model=MODEL,
                max_tokens=MAX_TOKENS,
                system=SYSTEM,
                messages=cast(list[BetaMessageParam], messages),
                output_config=output_config,
            )
        except anthropic.APIError as e:
            raise SensesFailed(
                didnt_answer(e, doing="write the meanings of WaniKani's words")
            ) from e
        used = usage_of(response)
        try:
            text = answer_text(response)
        except CutOff as e:
            raise SensesFailed(CUT_OFF, used) from e
        except NoAnswer as e:
            raise SensesFailed("Claude didn't write the meanings.", used) from e
        try:
            answer = json.loads(text)
        except json.JSONDecodeError as e:
            raise SensesFailed("Claude's answer couldn't be read.", used) from e
        if not isinstance(answer, dict):
            raise SensesFailed("Claude's answer couldn't be read.", used)
        return check(answer, words), used

    return sort
