# Builds tests/fixtures/anki/preset-vectors.json: what Anki itself writes when its deck options move a
# deck to another preset (`update_deck_configs`), save one to all subdecks, or remove one, on
# collection.anki2, for tests/anki/presetEdits.test.ts.
#   <venv with anki>/bin/python tests/fixtures/anki/make-preset-vectors.py tests/fixtures/anki/preset-vectors.json
# Each case runs on a fresh copy, first running its `setup` SQL (which the test runs too), and records every
# card's row after, each deck's preset, the Rescheduled review log rows, the presets left, whether the schema
# changed, and the day Anki scheduled against (it reads the clock). `defaultConfig` is Anki's new preset.
import json, os, shutil, sys, tempfile
from anki.collection import Collection
from anki import deck_config_pb2

FIXTURE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "collection.anki2")
COLS = "id, did, odid, odue, type, queue, due, ivl, left, reps, data"
REVLOG = "cid, usn, ease, ivl, lastIvl, factor, time, type"
DEFAULT, LANGUAGES, THAI, TRIVIA = 1, 1794408857989, 1794408857990, 1794408857991
THAI_PRESET, DEFAULT_PRESET = 1794408857993, 1
LEARNING = 1794408858016
Mode = deck_config_pb2.UpdateDeckConfigsMode


def fresh():
    work = tempfile.mkdtemp()
    path = os.path.join(work, "collection.anki2")
    shutil.copy(FIXTURE, path)
    return Collection(path)


def table(col, sql, cols):
    keys = [k.strip() for k in cols.split(",")]
    return [dict(zip(keys, r)) for r in col.db.all(sql)]


def preset_sql(preset, edit):
    """The SQL that changes a preset's config as `edit` does to its proto, so Franki's test starts the same."""
    col = fresh()
    current = col.decks.get_deck_configs_for_update(THAI)
    config = next(c.config for c in current.all_config if c.config.id == preset)
    edit(config.config)
    col.close()
    return f"update deck_config set config = X'{config.config.SerializeToString().hex()}' where id = {preset}"


def deck_sql(did, **legacy):
    col = fresh()
    d = col.decks.get(did)
    d.update(legacy)
    col.decks.save(d)
    kind = col.db.scalar("select kind from decks where id = ?", did)
    col.close()
    return f"update decks set kind = X'{bytes(kind).hex()}' where id = {did}"


cases = []


def case(name, target, preset, reschedule, setup=(), mode=Mode.UPDATE_DECK_CONFIGS_MODE_NORMAL, remove=None):
    col = fresh()
    for sql in setup:
        col.db.execute(sql)
    col.set_config("loadBalancerEnabled", True)
    scm = col.db.scalar("select scm from col")
    timing = {"today": col.sched.today, "nextDayAt": col.sched.day_cutoff}
    current = col.decks.get_deck_configs_for_update(target)
    config = next(c.config for c in current.all_config if c.config.id == preset)
    col.decks.update_deck_configs(deck_config_pb2.UpdateDeckConfigsRequest(
        target_deck_id=target, configs=[config], removed_config_ids=[remove] if remove else [], mode=mode,
        card_state_customizer=current.card_state_customizer, limits=current.current_deck.limits,
        new_cards_ignore_review_limit=current.new_cards_ignore_review_limit,
        apply_all_parent_limits=current.apply_all_parent_limits, fsrs=current.fsrs, fsrs_reschedule=reschedule,
    ))
    decks = {}
    for d in col.decks.all():
        if not d.get("dyn"):
            decks[str(d["id"])] = {"preset": d["conf"], "newLimit": d.get("newLimit"), "reviewLimit": d.get("reviewLimit"), "desiredRetention": d.get("desiredRetention")}
    cases.append({
        "name": name, "target": target, "preset": preset, "reschedule": reschedule, "setup": list(setup),
        "subdecks": mode == Mode.UPDATE_DECK_CONFIGS_MODE_APPLY_TO_CHILDREN, "remove": remove, **timing,
        "rows": table(col, f"select {COLS} from cards order by id", COLS),
        "revlog": table(col, f"select {REVLOG} from revlog where type = 5 order by id", REVLOG),
        "decks": decks, "presets": [r[0] for r in col.db.all("select id from deck_config order by id")],
        "schemaChanged": col.db.scalar("select scm from col") != scm,
    })
    col.close()


def other_weights(c):
    del c.fsrs_params_6[:]
    c.fsrs_params_6.extend([0.35, 1.1, 3.2, 12.0, 6.6, 0.7, 2.5, 0.02, 1.6, 0.18, 0.9, 1.3, 0.08, 0.28, 1.9, 0.45, 2.2, 0.48, 0.14, 0.09, 0.22])
    del c.learn_steps[:]
    c.learn_steps.extend([1.0, 5.0, 10.0, 30.0])
    del c.relearn_steps[:]
    c.relearn_steps.extend([5.0, 20.0])


def random_insert(c):
    c.new_card_insert_order = deck_config_pb2.DeckConfig.Config.NewCardInsertOrder.NEW_CARD_INSERT_ORDER_RANDOM


DEFAULT_OTHER = preset_sql(DEFAULT_PRESET, other_weights)
# The learning card has one step left on the Thai preset's 1m 10m: on 1m 5m 10m 30m it has three.
LEARNING_LEFT = f"update cards set left = 1 where id = {LEARNING}"

case("move a deck to a preset with other weights, steps and retention, rescheduling", THAI, DEFAULT_PRESET, True, setup=[DEFAULT_OTHER, LEARNING_LEFT])
case("move a deck to a preset with other weights, keeping dates", THAI, DEFAULT_PRESET, False, setup=[DEFAULT_OTHER, LEARNING_LEFT])
case("move a deck with a card in a filtered deck", TRIVIA, THAI_PRESET, True)
case("move a deck with its own retention: it keeps it", THAI, DEFAULT_PRESET, True, setup=[DEFAULT_OTHER, deck_sql(THAI, desiredRetention=80)])
case("move a deck to a preset with another insertion order: its new cards are numbered by note", THAI, DEFAULT_PRESET, False, setup=[preset_sql(THAI_PRESET, random_insert)])
case("save to all subdecks: they take the preset and the deck's own limits", LANGUAGES, THAI_PRESET, True,
     setup=[deck_sql(LANGUAGES, newLimit=7, reviewLimit=70)], mode=Mode.UPDATE_DECK_CONFIGS_MODE_APPLY_TO_CHILDREN)
# Removed from Trivia's options (Trivia is on Default): the Thai deck moves to Default.
case("remove a preset: its decks move to Default", TRIVIA, DEFAULT_PRESET, True, setup=[DEFAULT_OTHER], remove=THAI_PRESET)

col = fresh()
default_config = col.decks.get_deck_configs_for_update(THAI).defaults.config.SerializeToString().hex()
col.close()

with open(sys.argv[1], "w") as f:
    json.dump({"defaultConfig": default_config, "cases": cases}, f, indent=1, ensure_ascii=False)
    f.write("\n")
