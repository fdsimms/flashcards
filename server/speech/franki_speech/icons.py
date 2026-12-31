"""Pictures for a note's Icon field that aren't an emoji: a Tabler icon (MIT, tabler_icons.json), or
a drawing Claude made.

A picture has to show exactly the thing. So an Icon is one emoji that shows exactly it, or an icon
from this set whose own name is the thing (`umbrella`, `key`, `bike`), or a drawing of it, or empty.
A drawing has to come from Opus or Sonnet 5.6 or newer, and the owner sees each one before it's
written (the owner's choice, 31 December 2026, in place of no drawing by Claude at all, which was for
earlier models: they drew a stadium ring for a running track). Which model drew it can't be read off
the path data, so each caller sees to it: the MCP's guide says it, and the note queue keeps a drawing
only from a model that `may_draw`.

Either is stored as its path data, which is what src/core/noteIcon.ts draws, so the app needs nothing
from this module. The set is built by scripts/build_tabler_icons.py; TABLER_LICENSE is Tabler's
license, kept beside the data.
"""

import json
import re
from functools import lru_cache
from pathlib import Path

_DATA = Path(__file__).with_name("tabler_icons.json")

# What src/core/noteIcon.ts draws, whose limits these are (test_icons.py reads them there): paths
# joined by `|`, each starting with a move and holding only SVG's path commands and numbers.
MAX_PATHS = 8
MAX_DRAWING_LENGTH = 1200
_PATH = re.compile(r"[Mm][MmLlHhVvCcSsQqTtAaZz0-9\s,.+\-eE]*")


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


def is_drawing(value: str) -> bool:
    """Whether `value` is path data the app draws, and nothing else."""
    paths = [p.strip() for p in value.split("|")]
    return (
        len(value) <= MAX_DRAWING_LENGTH
        and len(paths) <= MAX_PATHS
        and all(_PATH.fullmatch(p) for p in paths)
    )


def similar_names(name: str, limit: int = 8) -> list[str]:
    """Icon names that contain `name` as a word, or the other way round, for an error that says what
    to try instead of only that the name is unknown."""
    wanted = normalize_name(name)
    if not wanted:
        return []
    words = set(wanted.split("-"))
    found = [n for n in _icons() if words & set(n.split("-")) or wanted in n]
    return sorted(found, key=lambda n: (len(n), n))[:limit]
