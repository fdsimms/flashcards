"""Pictures for a note's Icon field that aren't an emoji: one of Franki's drawings (drawings.json), a
Tabler icon (MIT, tabler_icons.json), or a drawing Claude made for the note.

A picture has to show exactly the thing. Franki's drawings are in color, and are taking the place of the
emoji and the Tabler icons (the owner's choice, 31 December 2026: they fit the word better). Their
sources are in drawings/ at the top of the repo, and `npm run catalog:drawings` writes drawings.json
from them. `drawing:horse` names one, and `drawing_of` is what a note keeps for it.

A drawing has to come from Opus or Sonnet 5.6 or newer, and the owner sees each one before it's
written (the owner's choice, 31 December 2026, in place of no drawing by Claude at all, which was for
earlier models: they drew a stadium ring for a running track). Which model drew it can't be read off
the value, so each caller sees to it: the MCP's guide says it, and the note queue keeps a drawing
only from a model that `may_draw`.

All are stored as what src/core/noteIcon.ts draws, so the app needs nothing from this module. The
Tabler set is built by scripts/build_tabler_icons.py; TABLER_LICENSE is Tabler's license, kept beside
the data.
"""

import json
import re
from functools import lru_cache
from pathlib import Path

_DATA = Path(__file__).with_name("tabler_icons.json")
_DRAWINGS = Path(__file__).with_name("drawings.json")
DRAWING_PREFIX = "drawing:"

# What src/core/noteIcon.ts draws, whose limits these are (test_icons.py reads them there): paths
# joined by `|`, each starting with a move and holding only SVG's path commands and numbers.
MAX_PATHS = 8
MAX_DRAWING_LENGTH = 1200
_PATH = re.compile(r"[Mm][MmLlHhVvCcSsQqTtAaZz0-9\s,.+\-eE]*")
# A drawing in color: shapes joined by `|`, each its fill, its line or both, then its path.
MAX_SHAPES = 80
MAX_SHAPES_LENGTH = 4000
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


@lru_cache(maxsize=1)
def _icons() -> dict[str, str]:
    data: dict[str, str] = json.loads(_DATA.read_text())
    return data


def normalize_name(name: str) -> str:
    """A Tabler icon name as the set spells it: lowercase, words joined by hyphens, with a leading
    `tabler:` taken off."""
    name = name.strip().lower().removeprefix("tabler:").strip()
    return "-".join(name.replace("_", " ").split())


def icon_drawing(name: str) -> str | None:
    """The path data of the Tabler icon called `name`, or None when the set has no such icon."""
    return _icons().get(normalize_name(name))


@lru_cache(maxsize=1)
def _drawings() -> dict[str, str]:
    data: dict[str, str] = json.loads(_DRAWINGS.read_text())
    return data


@lru_cache(maxsize=1)
def _drawing_names() -> dict[str, str]:
    return {drawing: name for name, drawing in _drawings().items()}


def drawing_of(name: str) -> str | None:
    """What a note keeps for Franki's drawing called `name` (`drawing:horse`), or None when there is none."""
    return _drawings().get(normalize_name(name.strip().lower().removeprefix(DRAWING_PREFIX)))


def named(value: str) -> str:
    """An Icon as it's shown to someone reading the note: one of Franki's drawings by its name, which can be
    written back as it is, rather than as a few thousand characters of path data. Anything else as it is."""
    name = _drawing_names().get(value)
    return f"{DRAWING_PREFIX}{name}" if name else value


def unnamed(value: str) -> str:
    """The other way round, for what's written: `drawing:horse` as the drawing itself, anything else as it is."""
    ours = value.strip().lower().startswith(DRAWING_PREFIX)
    return (drawing_of(value) if ours else None) or value


def is_drawing(value: str) -> bool:
    """Whether `value` is a drawing the app draws, in color or in lines, and nothing else."""
    return _is_in_color(value) or _is_line_drawing(value)


def _is_in_color(value: str) -> bool:
    shapes = value.split("|")
    return (
        len(value) <= MAX_SHAPES_LENGTH
        and len(shapes) <= MAX_SHAPES
        and all(_SHAPE.fullmatch(s.strip()) for s in shapes)
    )


def _is_line_drawing(value: str) -> bool:
    paths = [p.strip() for p in value.split("|")]
    return (
        len(value) <= MAX_DRAWING_LENGTH
        and len(paths) <= MAX_PATHS
        and all(_PATH.fullmatch(p) for p in paths)
    )


# In the names of too many drawings to say what one is of: to-run, to-cross-the-street.
_SMALL_WORDS = frozenset({"to", "a", "the", "your"})


def similar_names(name: str, limit: int = 8) -> list[str]:
    """Names in the set `name` is of (Franki's drawings, or Tabler's icons) that share a word with it, for an error
    that says what to try instead of only that the name is unknown. Only when none does, names with it inside a
    longer word: a pan is a frying pan, not pants. A verb's "to" and the other small words aren't shared ones."""
    drawing = name.strip().lower().startswith(DRAWING_PREFIX)
    wanted = normalize_name(name.strip().lower().removeprefix(DRAWING_PREFIX))
    if not wanted:
        return []
    words = set(wanted.split("-")) - _SMALL_WORDS
    names = _drawings() if drawing else _icons()
    found = [n for n in names if words & set(n.split("-"))] or [n for n in names if wanted in n]
    return sorted(found, key=lambda n: (len(n), n))[:limit]
