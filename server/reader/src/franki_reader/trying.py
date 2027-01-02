"""What the learner tries to say in a conversation (docs/read-and-listen/architecture.md, "Try to say"): lines
corrected in earlier practice (corrections.py) and a word they were missing last time. The app shows each
in English over the microphone while they talk. The other person gives them a chance to say each one, and
says with every line which of them the learner has just said right, so the app can check it off at once.
Nothing here grades a card."""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from franki_reader.corrections import Correction


@dataclass(frozen=True)
class Missing:
    """A word the learner didn't know how to say, in the language and in English."""

    word: str
    english: str


def listed(earlier: Sequence[Correction]) -> str:
    return "\n".join(
        f"{i}. {c.written} -> {c.corrected}{f' ({c.note})' if c.note else ''}"
        for i, c in enumerate(earlier, 1)
    )


def _chances(earlier: Sequence[Correction]) -> str:
    """What to do with the learner's earlier mistakes while talking. One that never came up last time, or
    was made again, is owed a place near the start."""
    owed = [str(i) for i, c in enumerate(earlier, 1) if c.first]
    which = " and ".join(owed)
    early = (
        f" Start with {which}: in one of your first few lines, ask something that can't be answered "
        "well without it, something small about their day, the place or what's in front of you if "
        "nothing else leads there."
        if owed
        else ""
    )
    return (
        "The learner got these wrong in earlier conversations (what they said, then how it is "
        f"said):\n{listed(earlier)}\n"
        "Give them a natural chance to say each one right this time: at a moment that fits, say "
        "or ask something whose natural answer calls for the same structure or word, one at a "
        f"time and not all at the start.{early} Say it in your own words, never in theirs: when your "
        "line has the structure in it, they only have to repeat it. Never quote these lines, never "
        "mention or correct the mistakes, and leave one out when nothing in the conversation leads to it."
    )


def _word(missing: Missing, number: int) -> str:
    return (
        "There is a word the learner didn't know how to say last time, and wants to use now:\n"
        f"{number}. {missing.word} ({missing.english})\n"
        "Give them a natural chance to, at a moment that fits: say or ask something it could be part of the "
        "answer to. Don't say the word yourself before they have, and leave it out when nothing leads to it."
    )


def note(earlier: Sequence[Correction], missing: Missing | None) -> str:
    """For the cached start of a turn's prompt, the same on every turn; "" with nothing to try."""
    parts = [_chances(earlier)] if earlier else []
    if missing:
        parts.append(_word(missing, len(earlier) + 1))
    if not parts:
        return ""
    parts.append(
        "The learner sees what each of these says in English, and it is checked off as they say it. Give "
        "`used`: the numbers of the ones the learner's latest line said right, and an empty list when there "
        "is none, or when they haven't said anything yet. It doesn't have to be the same sentence: one "
        "about something else counts when it uses the same structure or word, and uses it correctly. One "
        "they got wrong, or only came near, doesn't. A word a phone may have written down wrong for one that "
        "sounds like it counts as the one they meant. Never say anything about it in your line."
    )
    return "\n".join(parts)


def with_used(schema: dict[str, Any], trying: bool) -> dict[str, Any]:
    """A turn's schema, asking also what the learner has just said right when they're trying to say anything."""
    if not trying:
        return schema
    used = {"type": "array", "items": {"type": "integer"}}
    return {
        **schema,
        "properties": {**schema["properties"], "used": used},
        "required": [*schema["required"], "used"],
    }


def read_used(
    raw: object, earlier: Sequence[Correction], missing: Missing | None
) -> tuple[list[int], bool]:
    """The ids of the corrections the learner has just said right, and whether they used the word."""
    numbers = {n for n in raw if isinstance(n, int)} if isinstance(raw, list) else set()
    ids = [c.id for i, c in enumerate(earlier, 1) if i in numbers]
    return ids, missing is not None and len(earlier) + 1 in numbers
