"""
FSRS Optimize and Evaluate for a deck's options preset, with Anki's own optimizer, and saving new
parameters as Anki's deck options save them: through `update_deck_configs` (rslib deckconfig/update.rs),
which works every card's memory state out again for them and reschedules when asked. The legacy
`update_config` writes the parameters alone and leaves the cards on states from the old ones.

The MCP's `optimize_fsrs` uses this, and so does the app's Optimize (Deck options, Anki options,
Scheduling) through `/franki/fsrs`: the app sends the sync key it already holds (Anki's host key, the
SHA-1 of `user:password`), which this server can work out from the same `ANKI_USER` and `ANKI_PASSWORD`
it syncs with, so no other secret is kept.

The monthly check (`auto_optimize`, run by `auto_optimize_loop` beside the server) optimizes each preset
by itself and saves nothing to the preset: weights that fit the history better than the current ones wait
in one collection config value (`AUTO_KEY`), which a sync carries to the app. The app shows them and
applies them only when the learner says so, through the same route. That value also keeps each preset's
last change (the weights before and after, and when), which is what "revert" goes back to. Only this
server writes it: a sync replaces a config value whole with the side changed last, so the app asks here
(`dismiss`, `revert`) rather than write it too.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import time
from collections.abc import Callable
from datetime import datetime
from typing import Any

import anyio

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

# The monthly check's findings and each preset's last change: a JSON object from a preset's id to
# `{"checked_at", "reviews", "ready", "last"}` (FSRS_AUTO_KEY in src/anki/fsrsAuto.ts, which reads it).
# `ready` is what `optimize` returns plus `found_at`; `last` is `{"previous", "params", "at"}`. Times are
# seconds since 1970, so each side shows them in its own time zone.
AUTO_KEY = "frankiFsrsOptimize"
# Anki's own advice is that once every month or so is enough.
CHECK_EVERY = 30 * 24 * 60 * 60
FIRST_RUN_DELAY = 10 * 60
# How often the loop looks for a preset whose month is up: a look is one read, and most find nothing.
EVERY = 24 * 60 * 60

log = logging.getLogger(__name__)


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


def evaluate(col: Collection, conf: dict[str, Any], params: list[float], search: str | None = None) -> dict[str, float] | None:
    """
    How well `params` predict the preset's review history, as Anki's Evaluate reports it: log loss, and
    RMSE in percent. None when the history is too short for Anki to say ("Insufficient review history").
    `search` narrows it to some of those cards (one deck's), under the preset's "Ignore reviews before".
    """
    preset_search, ignore_ms = _search(col, conf)
    search = search or preset_search
    try:
        r = col._backend.evaluate_params_legacy(params=params, search=search, ignore_revlogs_before_ms=ignore_ms)
    except InvalidInput:
        return None
    return {"log_loss": round(r.log_loss, 4), "rmse": round(r.rmse_bins * 100, 2)}


def tier_parent(col: Collection, deck: str) -> str | None:
    """The deck a frequency tier takes its FSRS parameters from, or None when `deck` isn't a tier."""
    conf = col.decks.config_dict_for_deck_id(deck_id(col, deck, missing="Sync, then try again."))
    marker = conf.get(TIER_PRESET_KEY)
    return col.decks.name(int(marker["deck"])) if marker else None


def tier_decks(col: Collection, conf: dict[str, Any]) -> list[str]:
    """The frequency-tier decks that take their parameters from the preset `conf` (`save_params` writes them too)."""
    return sorted(col.decks.name(d) for t in tier_presets_for(col, conf) for d in col.decks.decks_using_config(t))


def _rounded(params: list[float]) -> list[float]:
    return [round(float(p), 4) for p in params]


def same_params(a: list[float], b: list[float]) -> bool:
    """Whether two sets are the same weights: Anki keeps them as 32-bit floats, so 0.4 reads back as 0.4000000059."""
    return _rounded(a) == _rounded(b)


def optimize(col: Collection, deck: str) -> dict[str, Any]:
    """Anki's optimizer on the preset's review history: the parameters it finds, each set's fit, and the decks it reaches. Saves nothing."""
    return optimize_preset(col, *preset_of(col, deck))


def optimize_preset(col: Collection, conf: dict[str, Any], sharing: list[str]) -> dict[str, Any]:
    """`optimize` for a preset already found."""
    current = current_params(conf)
    search, ignore_ms = _search(col, conf)
    resp = col._backend.compute_fsrs_params(
        search=search, current_params=current, ignore_revlogs_before_ms=ignore_ms,
        num_of_relearning_steps=len(conf["lapse"]["delays"]), health_check=False,
    )
    new = _rounded(list(resp.params))
    changed = bool(new) and new != _rounded(current)
    return {
        "preset": conf["name"], "preset_id": conf["id"], "decks_sharing_it": sharing, "reviews_used": resp.fsrs_items,
        "current_params": current, "new_params": new if changed else current, "changed": changed,
        "current_fit": evaluate(col, conf, current) if resp.fsrs_items else None,
        "new_fit": evaluate(col, conf, new) if changed else None,
        "tier_decks_following_it": tier_decks(col, conf),
    }


def overview(col: Collection, optimize: bool = False) -> list[dict[str, Any]]:
    """
    Every preset a deck uses (a frequency tier's follows its parent's, so it isn't listed), with the decks
    on it, how many reviews its history has (its tiers' included), how well its weights fit that history
    and, with `optimize`, what Anki's optimizer would reach. Saves nothing. Worst fit first, then the
    presets no deck uses (`unused`), by name.
    """
    out = []
    for conf in _checked_presets(col):
        sharing = sorted(col.decks.name(d) for d in col.decks.decks_using_config(conf))
        current = current_params(conf)
        reviews = review_count(col, conf)
        row: dict[str, Any] = {
            "preset": conf["name"], "decks_sharing_it": sharing, "tier_decks_following_it": tier_decks(col, conf),
            "reviews": reviews, "enough_reviews": reviews >= SUGGESTED_REVIEWS, "desired_retention": conf.get("desiredRetention"),
            "current_fit": evaluate(col, conf, current) if reviews and current else None,
        }
        if optimize and reviews:
            found = optimize_preset(col, conf, sharing)
            row["new_fit"], row["new_params_differ"] = found["new_fit"], found["changed"]
        out.append(row)
    out.sort(key=lambda r: -(r["current_fit"] or {"log_loss": -1})["log_loss"])
    # Presets no deck uses, last: left behind when their decks moved, and readable only by name.
    unused = [c for c in col.decks.all_config() if TIER_PRESET_KEY not in c and not col.decks.decks_using_config(c)]
    return out + [{"preset": c["name"], "decks_sharing_it": [], "unused": True, "desired_retention": c.get("desiredRetention")}
                  for c in sorted(unused, key=lambda c: c["name"])]


def deck_fit(col: Collection, deck: str, optimize: bool = False) -> dict[str, Any]:
    """
    How well a deck's preset weights fit the reviews of this deck alone (its subdecks included), next to
    how they fit the whole preset, so a deck that fits worse than its siblings shows. With `optimize`, also
    the fit of weights worked out from this deck's reviews alone, which is what a preset of its own would
    reach (on few reviews that overstates it: the weights are fitted to the very reviews they are scored on).
    Saves nothing. A frequency tier is read under its parent's weights, as it uses them.
    """
    did = deck_id(col, deck, missing="Sync, then try again.")
    parent = tier_parent(col, deck)
    conf, sharing = preset_of(col, parent or deck)
    current = current_params(conf)
    name = col.decks.name(did)
    search = f'deck:"{name}" -is:suspended'
    ignore = conf.get("ignoreRevlogsBeforeDate") or ""
    ignore_ms = int(datetime.fromisoformat(ignore).timestamp() * 1000) if ignore else 0
    cids = col.find_cards(search)
    reviews = (col.db.scalar(f"select count() from revlog where ease between 1 and 4 and id > ? and cid in ({','.join(map(str, cids))})", ignore_ms) or 0) if cids else 0
    out: dict[str, Any] = {
        "deck": name, "preset": conf["name"], "decks_sharing_it": sharing, "reviews": reviews,
        "preset_reviews": review_count(col, conf), "preset_fit": evaluate(col, conf, current) if current else None,
        "deck_fit": evaluate(col, conf, current, search) if reviews and current else None,
    }
    if optimize and reviews:
        resp = col._backend.compute_fsrs_params(
            search=search, current_params=current, ignore_revlogs_before_ms=ignore_ms,
            num_of_relearning_steps=len(conf["lapse"]["delays"]), health_check=False,
        )
        own = _rounded(list(resp.params))
        out["own_params"] = own or None
        out["own_fit"] = evaluate(col, conf, own, search) if own else None
    return out


def save_params(col: Collection, conf: dict[str, Any], params: list[float], reschedule: bool) -> int:
    """
    Saves a preset's FSRS parameters as Anki's deck options do (`update_deck_configs`, the FSRS-6 field
    whatever their count, as Anki keeps them): every card on it has its memory state worked out again for
    them, and with `reschedule` every review card on it gets a new due date. Its frequency tiers' presets
    (presets.py) take the same parameters the same way. How many cards were rescheduled. The weights it
    replaced are kept as the preset's last change (`record_change`), for `revert`.
    """
    previous = current_params(conf)
    before = col.db.scalar("select count() from revlog where type = 5")
    _save_one(col, conf, params, reschedule)
    save_tier_params(col, conf, params, reschedule)
    record_change(col, conf["id"], previous, params)
    return col.db.scalar("select count() from revlog where type = 5") - before


def save_tier_params(col: Collection, conf: dict[str, Any], params: list[float], reschedule: bool) -> None:
    """Gives the tier presets of the decks on `conf` (presets.py) its parameters, saved as `save_params` saves them."""
    for tier in tier_presets_for(col, conf):
        _save_one(col, tier, params, reschedule)


def stale_tier_presets(col: Collection) -> list[tuple[dict[str, Any], list[float]]]:
    """
    The tier presets whose FSRS parameters no longer match their deck's preset, each with the ones it
    should have. Anki and the app schedule a tier's cards with the tier preset's own parameters, which
    `save_tier_params` keeps in step only when they are saved here: a deck moved to another preset, or
    weights changed in Anki or in the app's Deck options, leaves its tiers on the old ones while
    `get_fsrs_settings` says they follow the deck.
    """
    out = []
    for tier in col.decks.all_config():
        marker = tier.get(TIER_PRESET_KEY)
        if not marker or not col.decks.decks_using_config(tier) or col.decks.get(int(marker["deck"]), default=False) is None:
            continue
        params = current_params(col.decks.config_dict_for_deck_id(int(marker["deck"])))
        if not same_params(current_params(tier), params):
            out.append((tier, params))
    return out


def sync_tier_params(col: Collection) -> list[str]:
    """Gives every stale tier preset its deck's parameters, without rescheduling. The names of the presets changed."""
    stale = stale_tier_presets(col)
    for tier, params in stale:
        _save_one(col, tier, params, reschedule=False)
    return sorted(t["name"] for t, _ in stale)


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


# ---- the monthly check, and each preset's last change ----


def read_auto(col: Collection) -> dict[str, dict[str, Any]]:
    """What `AUTO_KEY` holds, by preset id (as text); anything that isn't an entry is dropped."""
    raw = col.get_config(AUTO_KEY, {}) or {}
    return {k: dict(v) for k, v in raw.items() if isinstance(v, dict)} if isinstance(raw, dict) else {}


def _write_auto(col: Collection, state: dict[str, dict[str, Any]]) -> None:
    col.set_config(AUTO_KEY, {k: v for k, v in sorted(state.items()) if v})


def record_change(col: Collection, preset_id: int, previous: list[float], params: list[float], now: float | None = None) -> None:
    """Keeps the weights a preset had before a change and the ones it has now, with when, and drops new
    weights that were waiting for it: they were worked out against the ones just replaced."""
    if same_params(previous, params):
        return
    state = read_auto(col)
    entry = state.setdefault(str(preset_id), {})
    entry["last"] = {"previous": _rounded(previous), "params": _rounded(params), "at": int(now if now is not None else time.time())}
    entry.pop("ready", None)
    _write_auto(col, state)


def dismiss(col: Collection, deck: str, preset_id: Any) -> dict[str, Any]:
    """Drops the new weights waiting for a deck's preset (the app's Keep current). The next check is a month after the one that found them."""
    conf, sharing = preset_of(col, deck)
    state = read_auto(col)
    if conf["id"] == preset_id and state.get(str(conf["id"]), {}).pop("ready", None) is not None:
        _write_auto(col, state)
    return {"preset": conf["name"], "decks_sharing_it": sharing}


def revert(col: Collection, deck: str, reschedule: bool) -> dict[str, Any]:
    """Gives a deck's preset the weights it had before its last change, saved as `save_params` saves them
    (so going back is itself the last change, and can be undone the same way). Refused when the preset's
    weights aren't the ones that change left, e.g. after an Optimize in Anki."""
    conf, sharing = preset_of(col, deck)
    last = read_auto(col).get(str(conf["id"]), {}).get("last")
    if not isinstance(last, dict) or not same_params(current_params(conf), last.get("params") or []):
        raise FsrsRefused(f'The weights of "{conf["name"]}" changed since then, e.g. in Anki, so there are no earlier ones to go back to.')
    previous = [float(p) for p in last.get("previous") or []]
    return {"preset": conf["name"], "decks_sharing_it": sharing, "cards_rescheduled": save_params(col, conf, previous, reschedule)}


def _checked_presets(col: Collection) -> list[dict[str, Any]]:
    """The presets the monthly check reads: every one a deck uses, but a frequency tier's, which follows its parent's."""
    return [c for c in col.decks.all_config() if TIER_PRESET_KEY not in c and col.decks.decks_using_config(c)]


def _tidy(col: Collection, state: dict[str, dict[str, Any]]) -> bool:
    """Drops what no longer applies: a deleted preset's entry, and new weights worked out against weights
    the preset no longer has (it was optimized in Anki since). Whether anything was dropped."""
    presets = {str(c["id"]): c for c in col.decks.all_config()}
    changed = False
    for key in list(state):
        conf = presets.get(key)
        if conf is None:
            del state[key]
            changed = True
            continue
        ready = state[key].get("ready")
        if ready is not None and not (isinstance(ready, dict) and same_params(current_params(conf), ready.get("current_params") or [])):
            del state[key]["ready"]
            changed = True
    return changed


def _due(col: Collection, state: dict[str, dict[str, Any]], now: float, min_reviews: int) -> list[tuple[dict[str, Any], int]]:
    """The presets to optimize now, each with its count of reviews: a month since its last check, enough
    history for Anki's optimizer (it suggests about 1,000 reviews), and reviews since that check."""
    out = []
    for conf in _checked_presets(col):
        entry = state.get(str(conf["id"]), {})
        checked = entry.get("checked_at")
        if isinstance(checked, (int, float)) and now - checked < CHECK_EVERY:
            continue
        reviews = review_count(col, conf)
        if reviews >= min_reviews and reviews != entry.get("reviews"):
            out.append((conf, reviews))
    return out


def auto_pending(col: Collection, now: float, min_reviews: int = SUGGESTED_REVIEWS) -> bool:
    """Whether `auto_optimize` has anything to do, which a read can tell without marking the collection changed."""
    if not col.get_config("fsrs", False):
        return False
    state = read_auto(col)
    return _tidy(col, state) or bool(_due(col, state, now, min_reviews))


def auto_optimize(
    col: Collection, now: float, min_reviews: int = SUGGESTED_REVIEWS,
    optimizer: Callable[[Collection, dict[str, Any], list[str]], dict[str, Any]] = optimize_preset,
) -> list[str]:
    """
    The monthly check: optimizes each preset that's due and keeps what it found under `ready` only when
    the new weights fit the history better than the current ones (a lower log loss, as Anki's Evaluate
    reports it). The preset itself is never changed here: the app shows what's ready and the learner
    applies it or keeps the current ones. The names of the presets with new weights ready from this run.
    """
    if not col.get_config("fsrs", False):
        return []
    state = read_auto(col)
    changed = _tidy(col, state)
    found = []
    for conf, reviews in _due(col, state, now, min_reviews):
        sharing = sorted(col.decks.name(d) for d in col.decks.decks_using_config(conf))
        out = optimizer(col, conf, sharing)
        entry = state.setdefault(str(conf["id"]), {})
        entry["checked_at"], entry["reviews"] = int(now), reviews
        current_fit, new_fit = out.get("current_fit"), out.get("new_fit")
        if out.get("changed") and current_fit and new_fit and new_fit["log_loss"] < current_fit["log_loss"]:
            entry["ready"] = {**out, "found_at": int(now)}
            found.append(conf["name"])
        else:
            entry.pop("ready", None)
        changed = True
    if changed:
        _write_auto(col, state)
    return found


async def auto_optimize_loop(cm: CollectionManager, first_delay: float = FIRST_RUN_DELAY, every: float = EVERY) -> None:
    """Once a day, brings tier presets back to their deck's weights (`sync_tier_params`), then looks for
    presets whose monthly check is due and runs it. A day with nothing to do is two reads."""
    await anyio.sleep(first_delay)
    while True:
        try:
            if await cm.read(lambda col: bool(stale_tier_presets(col))):
                log.info("tier presets given their deck's FSRS weights again: %s", ", ".join(await cm.write(sync_tier_params)))
        except Exception:  # noqa: BLE001 - a failed run waits for the next one
            log.exception("bringing tier presets back to their deck's weights failed")
        try:
            now = time.time()
            if await cm.read(lambda col: auto_pending(col, now)):
                if found := await cm.write(lambda col: auto_optimize(col, now)):
                    log.info("new FSRS weights ready for: %s", ", ".join(found))
        except Exception:  # noqa: BLE001 - a failed run waits for the next one
            log.exception("the monthly FSRS check failed")
        await anyio.sleep(every)


def _refused(message: str, status: int = 400) -> Response:
    return JSONResponse({"error": message}, status_code=status)


def route(cm: CollectionManager, user: str, password: str):
    """
    `POST /franki/fsrs`, for the app's Optimize. The body is JSON: `action` ("evaluate", "optimize",
    "apply", "dismiss" or "revert") and `deck`; "apply" also takes `preset_id` and `params` (the ones
    "optimize" or the monthly check returned, so a preset changed since is refused) and `reschedule`;
    "dismiss" takes `preset_id` and drops the monthly check's new weights; "revert" takes `reschedule` and
    goes back to the weights before the last change. The app syncs first, so this server's copy has its
    latest reviews, and again after a change, to receive what it wrote.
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
            if action not in ("evaluate", "optimize", "apply", "dismiss", "revert") or not isinstance(deck, str):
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
            if action == "dismiss":
                return dismiss(col, deck, body.get("preset_id"))
            if action == "revert":
                return revert(col, deck, bool(body.get("reschedule")))
            conf, sharing = preset_of(col, deck)
            if conf["id"] != body.get("preset_id"):
                raise FsrsRefused("This deck's options changed since you optimized them, e.g. in a sync. Optimize again.")
            params = body.get("params")
            if not isinstance(params, list) or len(params) not in (19, 21) or not all(isinstance(p, (int, float)) for p in params):
                raise FsrsRefused("Those parameters aren't FSRS's 19 or 21 numbers. Optimize again.")
            return {"preset": conf["name"], "decks_sharing_it": sharing, "cards_rescheduled": save_params(col, conf, [float(p) for p in params], bool(body.get("reschedule")))}

        try:
            out = await (cm.read(read) if action in ("evaluate", "optimize") else cm.write(write))
        except (FsrsRefused, ToolError) as e:  # ToolError: deck_id's own refusal, worded for a person too
            return _refused(str(e), 409)
        return JSONResponse(out)

    return handle
