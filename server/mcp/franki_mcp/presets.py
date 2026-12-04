"""
The options presets of a deck filed into frequency tiers (tiers.py).

Each tier subdeck of a filed deck has a preset of its own, marked with `TIER_PRESET_KEY` (Anki keeps
keys it doesn't know in a preset and syncs them). The mark says which deck it belongs to by id, so
two decks that share one preset (Default) still get tier presets of their own, and a renamed deck
keeps its tiers. A tier preset copies the deck's preset when it's made and keeps its FSRS
parameters in step with it afterwards: at once when they're saved here (`fsrs.save_tier_params`) or
the deck moves to another preset (`set_deck_preset`), and within a day of a change made in Anki or
the app (`fsrs.sync_tier_params`, run by the daily loop). Its limits, steps and retention are the
user's to change.
"""

from __future__ import annotations

from typing import Any

from anki.collection import Collection  # first: the anki package's modules import each other

TIER_PRESET_KEY = "frankiTier"
# Where a preset keeps its FSRS parameters (Anki reads the newest it finds).
PARAM_KEYS = ("fsrsParams6", "fsrsParams5", "fsrsWeights")

# A preset's display order as Anki numbers it, named as the app's Deck options does (the same
# choices as GATHER_ORDERS, SORT_ORDERS, MIXES and REVIEW_ORDERS in src/core/presetMore.ts).
GATHER_ORDERS = {
    0: "Deck", 5: "Deck, then random notes", 1: "Ascending position", 2: "Descending position",
    3: "Random notes", 4: "Random cards",
}
SORT_ORDERS = {
    0: "Card type, then order gathered", 1: "Order gathered", 2: "Card type, then random",
    3: "Random note, then card type", 4: "Random",
}
MIXES = {0: "Mix with reviews", 1: "Show after reviews", 2: "Show before reviews"}
REVIEW_ORDERS = {
    0: "Due date, then random", 1: "Due date, then deck", 2: "Deck, then due date", 3: "Ascending intervals",
    4: "Descending intervals", 5: "Ascending ease", 6: "Descending ease", 7: "Ascending retrievability",
    11: "Descending retrievability", 12: "Relative overdueness", 8: "Random", 9: "Order added", 10: "Reverse order added",
}


def copy_params(source: dict[str, Any], target: dict[str, Any]) -> None:
    for key in PARAM_KEYS:
        if key in source:
            target[key] = source[key]


def tier_presets_for(col: Collection, conf: dict[str, Any]) -> list[dict[str, Any]]:
    """The tier presets of every deck that uses the preset `conf`."""
    dids = set(col.decks.decks_using_config(conf))
    return [c for c in col.decks.all_config() if c.get(TIER_PRESET_KEY, {}).get("deck") in dids]
