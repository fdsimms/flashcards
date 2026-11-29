"""
FSRS Optimize and Evaluate for a deck's options preset, with Anki's own optimizer, and saving new
parameters as Anki's deck options save them: through `update_deck_configs` (rslib deckconfig/update.rs),
which works every card's memory state out again for them and reschedules when asked. The legacy
`update_config` writes the parameters alone and leaves the cards on states from the old ones.

The MCP's `optimize_fsrs` uses this, and so does the app's Optimize (Deck options, Anki options,
Scheduling) through `/franki/fsrs`: the app sends the sync key it already holds (Anki's host key, the
SHA-1 of `user:password`), which this server can work out from the same `ANKI_USER` and `ANKI_PASSWORD`
it syncs with, so no other secret is kept.
"""

from __future__ import annotations

import hashlib
import hmac
import json
from datetime import datetime
from typing import Any

from anki.collection import Collection  # first: the anki package's modules import each other
from anki import deck_config_pb2
from anki.errors import InvalidInput
from mcp.server.mcpserver.exceptions import ToolError
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from .collection import CollectionManager
from .decks import deck_id
from .presets import TIER_PRESET_KEY, tier_presets_for

# Anki suggests about this many reviews before optimizing; with fewer it often keeps the defaults.
SUGGESTED_REVIEWS = 1000


class FsrsRefused(Exception):
    """Why a request can't be done, worded for the person who asked."""


def host_key(user: str, password: str) -> str:
    """The key Anki's sync server hands out for `user` and `password` (its `hostKey`), as the app keeps it."""
    return hashlib.sha1(f"{user}:{password}".encode()).hexdigest()


def preset_of(col: Collection, deck: str) -> tuple[dict[str, Any], list[str]]:
    """A deck's preset and every deck on it, by name. Refused for a frequency tier, whose parent's preset sets its parameters."""
    conf = col.decks.config_dict_for_deck_id(deck_id(col, deck, missing="Sync, then try again."))
    if TIER_PRESET_KEY in conf:
        raise FsrsRefused(f'"{deck}" is one of a deck\'s frequency tiers, which use the parent deck\'s FSRS parameters. Optimize the parent deck (the one above "Tier N") instead.')
    sharing = sorted(d.name for d in col.decks.all_names_and_ids() if col.decks.config_dict_for_deck_id(d.id)["id"] == conf["id"])
    return conf, sharing


def current_params(conf: dict[str, Any]) -> list[float]:
    return list(conf.get("fsrsParams6") or conf.get("fsrsParams5") or [])


def _search(col: Collection, conf: dict[str, Any]) -> tuple[str, int]:
    """The reviews a preset's parameters come from, as Anki's deck options search them (its tiers' too:
    a deck filed into tiers keeps its cards under them), and "Ignore reviews before" in milliseconds."""
    names = [conf["name"], *(t["name"] for t in tier_presets_for(col, conf))]
    terms = " OR ".join('preset:"%s"' % n for n in names)
    ignore = conf.get("ignoreRevlogsBeforeDate") or ""
    ignore_ms = int(datetime.fromisoformat(ignore).timestamp() * 1000) if ignore else 0
    return f"({terms}) -is:suspended", ignore_ms


def review_count(col: Collection, conf: dict[str, Any]) -> int:
    """How many answers the preset's history has: the reviews Optimize and Evaluate read."""
    search, ignore_ms = _search(col, conf)
    cids = col.find_cards(search)
    if not cids:
        return 0
    return col.db.scalar(f"select count() from revlog where ease between 1 and 4 and id > ? and cid in ({','.join(map(str, cids))})", ignore_ms) or 0


def evaluate(col: Collection, conf: dict[str, Any], params: list[float]) -> dict[str, float] | None:
    """
    How well `params` predict the preset's review history, as Anki's Evaluate reports it: log loss, and
    RMSE in percent. None when the history is too short for Anki to say ("Insufficient review history").
    """
    search, ignore_ms = _search(col, conf)
    try:
        r = col._backend.evaluate_params_legacy(params=params, search=search, ignore_revlogs_before_ms=ignore_ms)
    except InvalidInput:
        return None
    return {"log_loss": round(r.log_loss, 4), "rmse": round(r.rmse_bins * 100, 2)}


def optimize(col: Collection, deck: str) -> dict[str, Any]:
    """Anki's optimizer on the preset's review history: the parameters it finds, each set's fit, and the decks it reaches. Saves nothing."""
    conf, sharing = preset_of(col, deck)
    current = current_params(conf)
    search, ignore_ms = _search(col, conf)
    resp = col._backend.compute_fsrs_params(
        search=search, current_params=current, ignore_revlogs_before_ms=ignore_ms,
        num_of_relearning_steps=len(conf["lapse"]["delays"]), health_check=False,
    )
    new = [round(p, 4) for p in resp.params]
    changed = bool(new) and new != [round(p, 4) for p in current]
    return {
        "preset": conf["name"], "preset_id": conf["id"], "decks_sharing_it": sharing, "reviews_used": resp.fsrs_items,
        "current_params": current, "new_params": new if changed else current, "changed": changed,
        "current_fit": evaluate(col, conf, current) if resp.fsrs_items else None,
        "new_fit": evaluate(col, conf, new) if changed else None,
    }


def save_params(col: Collection, conf: dict[str, Any], params: list[float], reschedule: bool) -> int:
    """
    Saves a preset's FSRS parameters as Anki's deck options do (`update_deck_configs`, the FSRS-6 field
    whatever their count, as Anki keeps them): every card on it has its memory state worked out again for
    them, and with `reschedule` every review card on it gets a new due date. Its frequency tiers' presets
    (presets.py) take the same parameters the same way. How many cards were rescheduled.
    """
    before = col.db.scalar("select count() from revlog where type = 5")
    _save_one(col, conf, params, reschedule)
    save_tier_params(col, conf, params, reschedule)
    return col.db.scalar("select count() from revlog where type = 5") - before


def save_tier_params(col: Collection, conf: dict[str, Any], params: list[float], reschedule: bool) -> None:
    """Gives the tier presets of the decks on `conf` (presets.py) its parameters, saved as `save_params` saves them."""
    for tier in tier_presets_for(col, conf):
        _save_one(col, tier, params, reschedule)


def _save_one(col: Collection, target: dict[str, Any], params: list[float], reschedule: bool) -> None:
    dids = col.decks.decks_using_config(target)
    if not dids:
        # No deck, so no card to work out again: the parameters alone, as Anki saves an unused preset.
        target["fsrsParams6"] = params
        target["fsrsParams5"] = []
        col.decks.update_config(target)
        return
    current = col.decks.get_deck_configs_for_update(dids[0])
    chosen = next(c.config for c in current.all_config if c.config.id == target["id"])
    chosen.config.fsrs_params_6[:] = params
    del chosen.config.fsrs_params_5[:]
    col.decks.update_deck_configs(deck_config_pb2.UpdateDeckConfigsRequest(
        target_deck_id=dids[0],
        configs=[chosen],
        mode=deck_config_pb2.UpdateDeckConfigsMode.UPDATE_DECK_CONFIGS_MODE_NORMAL,
        card_state_customizer=current.card_state_customizer,
        limits=current.current_deck.limits,
        new_cards_ignore_review_limit=current.new_cards_ignore_review_limit,
        apply_all_parent_limits=current.apply_all_parent_limits,
        fsrs=current.fsrs,
        fsrs_reschedule=reschedule,
    ))


def _refused(message: str, status: int = 400) -> Response:
    return JSONResponse({"error": message}, status_code=status)


def route(cm: CollectionManager, user: str, password: str):
    """
    `POST /franki/fsrs`, for the app's Optimize. The body is JSON: `action` ("evaluate", "optimize" or
    "apply") and `deck`; "apply" also takes `preset_id` and `params` (the ones "optimize" returned, so a
    preset changed since is refused) and `reschedule`. The app syncs first, so this server's copy has
    its latest reviews, and again after "apply", to receive what it wrote.
    """
    expected = host_key(user, password)

    async def handle(request: Request) -> Response:
        auth = request.headers.get("authorization", "")
        given = auth.removeprefix("Bearer ").strip()
        if not given or not hmac.compare_digest(given.encode(), expected.encode()):
            return _refused("Sign in to sync on this phone, then try again.", 401)
        try:
            body = json.loads(await request.body())
            action, deck = body["action"], body["deck"]
            if action not in ("evaluate", "optimize", "apply") or not isinstance(deck, str):
                raise ValueError
        except (ValueError, KeyError, TypeError):
            return _refused("That request isn't one this server knows. Update Franki, then try again.")

        def read(col: Collection) -> dict[str, Any]:
            if action == "optimize":
                return optimize(col, deck)
            conf, sharing = preset_of(col, deck)
            reviews = review_count(col, conf)
            return {"preset": conf["name"], "preset_id": conf["id"], "decks_sharing_it": sharing, "reviews": reviews,
                    "params": current_params(conf), "fit": evaluate(col, conf, current_params(conf)) if reviews else None}

        def write(col: Collection) -> dict[str, Any]:
            conf, sharing = preset_of(col, deck)
            if conf["id"] != body.get("preset_id"):
                raise FsrsRefused("This deck's options changed since you optimized them, e.g. in a sync. Optimize again.")
            params = body.get("params")
            if not isinstance(params, list) or len(params) not in (19, 21) or not all(isinstance(p, (int, float)) for p in params):
                raise FsrsRefused("Those parameters aren't FSRS's 19 or 21 numbers. Optimize again.")
            return {"preset": conf["name"], "decks_sharing_it": sharing, "cards_rescheduled": save_params(col, conf, [float(p) for p in params], bool(body.get("reschedule")))}

        try:
            out = await (cm.write(write) if action == "apply" else cm.read(read))
        except (FsrsRefused, ToolError) as e:  # ToolError: deck_id's own refusal, worded for a person too
            return _refused(str(e), 409)
        return JSONResponse(out)

    return handle
