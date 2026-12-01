"""The monthly FSRS check (fsrs.py): what it keeps for the app to show, when it runs, and going back to the weights before a change."""

from __future__ import annotations

from typing import Any

import pytest

from anki.collection import Collection  # first, for the anki package's imports
from franki_mcp import fsrs

pytestmark = pytest.mark.anyio

THAI = "👅 Languages::🐘 ภาษาไทย"
DAY = 24 * 60 * 60
NOW = 1_800_000_000.0
BETTER = [round(0.2 + i / 10, 4) for i in range(21)]


class Optimizer:
    """Anki's optimizer as a test needs it: the fixture's few reviews are too few for the real one to find anything."""

    def __init__(self, new_loss: float, current_loss: float = 0.35):
        self.new_loss, self.current_loss = new_loss, current_loss
        self.ran: list[str] = []

    def __call__(self, col: Collection, conf: dict[str, Any], sharing: list[str]) -> dict[str, Any]:
        self.ran.append(conf["name"])
        current = fsrs.current_params(conf)
        return {
            "preset": conf["name"], "preset_id": conf["id"], "decks_sharing_it": sharing, "reviews_used": 1200,
            "current_params": current, "new_params": BETTER, "changed": True,
            "current_fit": {"log_loss": self.current_loss, "rmse": 5.0}, "new_fit": {"log_loss": self.new_loss, "rmse": 4.0},
        }


def thai_entry(col: Collection) -> dict[str, Any]:
    return fsrs.read_auto(col).get(str(fsrs.preset_of(col, THAI)[0]["id"]), {})


async def test_the_check_keeps_better_weights_for_the_app_and_changes_no_preset(cm, desktop):
    better = Optimizer(new_loss=0.31)
    before = await cm.read(lambda col: fsrs.current_params(fsrs.preset_of(col, THAI)[0]))
    # With Anki's suggested 1,000 reviews as the least, the fixture's presets are all skipped, unread.
    assert not await cm.read(lambda col: fsrs.auto_pending(col, NOW))
    assert await cm.write(lambda col: fsrs.auto_optimize(col, NOW, optimizer=better)) == [] and better.ran == []

    found = await cm.write(lambda col: fsrs.auto_optimize(col, NOW, min_reviews=1, optimizer=better))
    assert "Thai preset" in found
    entry = await cm.read(thai_entry)
    ready = entry["ready"]
    assert ready["new_params"] == BETTER and ready["found_at"] == entry["checked_at"] == int(NOW)
    assert ready["decks_sharing_it"] == [THAI] and ready["new_fit"]["log_loss"] < ready["current_fit"]["log_loss"]
    assert await cm.read(lambda col: fsrs.current_params(fsrs.preset_of(col, THAI)[0])) == before
    # The other device has what's ready after a sync, in the config value the app reads.
    desktop.run("sync")
    assert desktop.run("dump")["dump"]["config"][fsrs.AUTO_KEY][str(ready["preset_id"])]["ready"]["new_params"] == BETTER

    # Not again within the month, and not after it while nobody has reviewed since.
    again = Optimizer(new_loss=0.2)
    for later in (NOW + 29 * DAY, NOW + 31 * DAY):
        assert not await cm.read(lambda col, t=later: fsrs.auto_pending(col, t, min_reviews=1))
        assert await cm.write(lambda col, t=later: fsrs.auto_optimize(col, t, min_reviews=1, optimizer=again)) == []
    assert again.ran == []


async def test_weights_that_fit_no_better_are_not_kept(cm):
    worse = Optimizer(new_loss=0.35)
    assert await cm.write(lambda col: fsrs.auto_optimize(col, NOW, min_reviews=1, optimizer=worse)) == []
    entry = await cm.read(thai_entry)
    assert worse.ran and "ready" not in entry and entry["checked_at"] == int(NOW)


async def test_new_weights_go_when_the_preset_changes_and_the_change_can_be_reverted(cm):
    await cm.write(lambda col: fsrs.auto_optimize(col, NOW, min_reviews=1, optimizer=Optimizer(new_loss=0.31)))
    before = await cm.read(lambda col: fsrs.current_params(fsrs.preset_of(col, THAI)[0]))

    # Applying them is the preset's last change: what it had, what it has, and when.
    await cm.write(lambda col: fsrs.save_params(col, fsrs.preset_of(col, THAI)[0], BETTER, False))
    entry = await cm.read(thai_entry)
    assert "ready" not in entry
    assert fsrs.same_params(entry["last"]["previous"], before) and entry["last"]["params"] == BETTER and entry["last"]["at"] > 0

    # Going back gives the earlier weights, and is itself a change that can be undone.
    await cm.write(lambda col: fsrs.revert(col, THAI, False))
    assert fsrs.same_params(await cm.read(lambda col: fsrs.current_params(fsrs.preset_of(col, THAI)[0])), before)
    await cm.write(lambda col: fsrs.revert(col, THAI, False))
    assert fsrs.same_params(await cm.read(lambda col: fsrs.current_params(fsrs.preset_of(col, THAI)[0])), BETTER)

    # Weights changed somewhere this server didn't see (Optimize in Anki): nothing to go back to, and
    # new weights worked out against the old ones are dropped at the next look.
    def changed_in_anki(col: Collection) -> None:
        state = fsrs.read_auto(col)
        conf = fsrs.preset_of(col, THAI)[0]
        state[str(conf["id"])]["ready"] = {"current_params": BETTER, "new_params": before, "found_at": int(NOW)}
        col.set_config(fsrs.AUTO_KEY, state)
        conf["fsrsParams6"] = [round(p + 0.01, 4) for p in BETTER]
        col.decks.update_config(conf)

    await cm.write(changed_in_anki)
    with pytest.raises(fsrs.FsrsRefused, match="changed since then"):
        await cm.write(lambda col: fsrs.revert(col, THAI, False))
    assert await cm.read(lambda col: fsrs.auto_pending(col, NOW + DAY, min_reviews=1))
    await cm.write(lambda col: fsrs.auto_optimize(col, NOW + DAY, min_reviews=1, optimizer=Optimizer(new_loss=0.9)))
    assert "ready" not in await cm.read(thai_entry)


async def test_keep_current_drops_what_was_ready(cm):
    await cm.write(lambda col: fsrs.auto_optimize(col, NOW, min_reviews=1, optimizer=Optimizer(new_loss=0.31)))
    preset_id = (await cm.read(thai_entry))["ready"]["preset_id"]
    # Another preset's id (a deck moved to another preset since) drops nothing.
    await cm.write(lambda col: fsrs.dismiss(col, THAI, preset_id + 1))
    assert "ready" in await cm.read(thai_entry)
    out = await cm.write(lambda col: fsrs.dismiss(col, THAI, preset_id))
    entry = await cm.read(thai_entry)
    assert out["preset"] == "Thai preset" and "ready" not in entry and entry["checked_at"] == int(NOW)
