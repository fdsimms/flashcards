"""Pictures for a note's Icon field: drawings in color, each of exactly what its word means (the owner's
choice, 31 December 2026, over emoji and Tabler icons, whose picture is of whatever the set has).

Franki's own are in drawings.json. Their sources are in drawings/ at the top of the repo, and
`npm run catalog:drawings` writes the file from them. `drawing:horse` names one, and `drawing_of` is
what a note keeps for it. A word with none takes the one on a card for the same thing
(shared_pictures.py), and only then can Claude draw one for it (drawing_guide.py).

A drawing has to come from Opus or Sonnet 5.6 or newer, and the owner sees each one before it's
written (the owner's choice, 31 December 2026, in place of no drawing by Claude at all, which was for
earlier models: they drew a stadium ring for a running track). Which model drew it can't be read off
the value, so each caller sees to it: the MCP's guide says it, and the note queue keeps a drawing
only from a model that `may_draw`.

All are stored as what src/core/noteIcon.ts draws, so the app needs nothing from this module.
"""

import json
import re
from functools import lru_cache
from pathlib import Path

_DRAWINGS = Path(__file__).with_name("drawings.json")
DRAWING_PREFIX = "drawing:"

# What src/core/noteIcon.ts draws, whose limits these are (test_icons.py reads them there): shapes joined
# by `|`, each its fill, its line or both, then its path.
MAX_SHAPES = 80
MAX_SHAPES_LENGTH = 4000
# A word with a picture for each numbered meaning has them in one Icon, in that order.
PICTURE_BREAK = ";"
MAX_PICTURES = 4
_SHAPE = re.compile(
    r"(#[0-9a-f]{6}|#[0-9a-f]{3})?(?:~([0-9]{1,2}(?:\.[0-9])?)(#[0-9a-f]{6}|#[0-9a-f]{3})?)?"
    r" (M[MmLlHhVvCcSsQqTtAaZz0-9\s,.+\-eE]*)"
)


# The models whose own drawings are kept. A newer one is added when something starts to use it.
DRAWING_MODELS = ("claude-opus-5-6", "claude-sonnet-5-6")


def may_draw(model: str) -> bool:
    """Whether a drawing by `model` may be a note's picture: one of `DRAWING_MODELS`, with or without
    a date after its name."""
    return any(model == m or model.startswith(f"{m}-") for m in DRAWING_MODELS)


def normalize_name(name: str) -> str:
    """A drawing's name as the set spells it: lowercase, words joined by hyphens, with a leading
    `drawing:` taken off."""
    name = name.strip().lower().removeprefix(DRAWING_PREFIX).strip()
    return "-".join(name.replace("_", " ").split())


@lru_cache(maxsize=1)
def _drawings() -> dict[str, str]:
    data: dict[str, str] = json.loads(_DRAWINGS.read_text())
    return data


def drawing_names() -> list[str]:
    """Every drawing's name, in order, for Claude to pick one from."""
    return sorted(_drawings())


@lru_cache(maxsize=1)
def _drawing_names() -> dict[str, str]:
    return {drawing: name for name, drawing in _drawings().items()}


def drawing_of(name: str) -> str | None:
    """What a note keeps for Franki's drawing called `name` (`drawing:horse`), or None when there is none."""
    return _drawings().get(normalize_name(name))


def split_icon(value: str) -> list[str]:
    """The pictures an Icon holds, one or one for each meaning, as they're written."""
    return [part.strip() for part in value.split(PICTURE_BREAK)]


def named(value: str) -> str:
    """An Icon as it's shown to someone reading the note: each of Franki's drawings by its name, which can be
    written back as it is, rather than as a few thousand characters of path data. Anything else as it is."""
    parts = split_icon(value)
    names = [_drawing_names().get(part) for part in parts]
    if not any(names):
        return value
    return f"{PICTURE_BREAK} ".join(
        f"{DRAWING_PREFIX}{n}" if n else p for p, n in zip(parts, names, strict=True)
    )


def unnamed(value: str) -> str:
    """The other way round, for what's written: `drawing:horse` as the drawing itself, anything else as it is."""
    parts = split_icon(value)
    ours = [drawing_of(p) if p.lower().startswith(DRAWING_PREFIX) else None for p in parts]
    if not any(ours):
        return value
    return PICTURE_BREAK.join(d or p for p, d in zip(parts, ours, strict=True))


def is_drawing(value: str) -> bool:
    """Whether `value` is a drawing the app draws, and nothing else."""
    shapes = value.split("|")
    return (
        len(value) <= MAX_SHAPES_LENGTH
        and len(shapes) <= MAX_SHAPES
        and all(_SHAPE.fullmatch(s.strip()) for s in shapes)
    )


def is_icon(value: str) -> bool:
    """Whether `value` is what an Icon may hold: a drawing, or a few of them."""
    parts = split_icon(value)
    return len(parts) <= MAX_PICTURES and all(is_drawing(p) for p in parts)


# In the names of too many drawings to say what one is of: to-run, to-cross-the-street.
_SMALL_WORDS = frozenset({"to", "a", "the", "your"})


def similar_names(name: str, limit: int = 8) -> list[str]:
    """Names of drawings that share a word with `name`, for an error that says what to try instead of only
    that the name is unknown. Only when none does, names with it inside a longer word: a pan is a frying
    pan, not pants. A verb's "to" and the other small words aren't shared ones."""
    wanted = normalize_name(name)
    if not wanted:
        return []
    words = set(wanted.split("-")) - _SMALL_WORDS
    names = _drawings()
    found = [n for n in names if words & set(n.split("-"))] or [n for n in names if wanted in n]
    return sorted(found, key=lambda n: (len(n), n))[:limit]
