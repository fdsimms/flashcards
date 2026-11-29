# Builds tests/fixtures/anki/memory-vectors.json: the FSRS memory state Anki itself works out from a
# card's review log (`compute_memory_state`: rslib's reviews_for_fsrs and fsrs_item_for_memory_state,
# then fsrs-rs's memory_state), for tests/core/memoryReplay.test.ts. It's what Anki writes into a
# deck's cards when they move to a preset with other weights, or the weights change.
#   <venv with anki>/bin/python tests/fixtures/anki/make-memory-vectors.py tests/fixtures/anki/memory-vectors.json
# Each history is given to a copy of one of collection.anki2's review cards, in seconds before the
# collection's next day start (`nextDayAt`, recorded, since Anki reads the clock), under each set of
# weights: FSRS-6 (21) unlike the defaults, FSRS-5 (19), FSRS-4.5 (17), and none (the defaults).
import json, os, shutil, sys, tempfile
from anki.collection import Collection

FIXTURE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "collection.anki2")
THAI_PRESET = 1794408857993
TEMPLATE_CARD = 1794408858014
DAY = 86400

WEIGHTS = {
    "fsrs6": [0.35, 1.1, 3.2, 12.0, 6.6, 0.7, 2.5, 0.02, 1.6, 0.18, 0.9, 1.3, 0.08, 0.28, 1.9, 0.45, 2.2, 0.48, 0.14, 0.09, 0.22],
    "fsrs5": [0.40, 1.18, 3.17, 15.69, 7.19, 0.53, 1.46, 0.0046, 1.54, 0.12, 1.01, 1.93, 0.11, 0.30, 2.25, 0.23, 2.99, 0.52, 0.66],
    "fsrs45": [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755],
    "defaults": [],
}

# (seconds before nextDayAt, ease, review kind, ivl, factor): kinds are 0 learning, 1 review,
# 2 relearning, 3 filtered, 4 manual, 5 rescheduled. A step within the day has a negative ivl (seconds).
H = lambda d, h=12: d * DAY + (24 - h) * 3600  # day `d` before the next day start, at hour h
HISTORIES = {
    "learned, reviewed, lapsed and relearned": [
        (H(60, 9), 3, 0, -600, 0), (H(60, 9) - 700, 3, 0, 1, 2500), (H(58), 3, 1, 4, 2500),
        (H(50), 1, 1, -600, 2300), (H(50) - 900, 3, 2, 2, 2300), (H(45), 2, 1, 5, 2150), (H(30), 4, 1, 20, 2300),
    ],
    "again on every learning step, then easy": [
        (H(20, 10), 1, 0, -60, 0), (H(20, 10) - 120, 1, 0, -60, 0), (H(20, 10) - 400, 3, 0, -600, 0),
        (H(20, 10) - 1200, 3, 0, 1, 2500), (H(18), 4, 1, 8, 2650), (H(6), 3, 1, 15, 2650),
    ],
    "several answers in one day, a day boundary between them": [
        (H(10, 23), 3, 0, -600, 0), (H(10, 3), 3, 0, 1, 2500), (H(9, 1), 2, 1, 1, 2350), (H(9, 2), 3, 1, 2, 2350),
    ],
    "reviews only: an imported history with no learning steps": [
        (H(200), 3, 1, 10, 2500), (H(190), 3, 1, 25, 2500), (H(165), 2, 1, 40, 2350), (H(125), 3, 1, 90, 2350),
    ],
    "reviews only, the first written by FSRS (factor 1.1 or less)": [
        (H(40), 3, 1, 7, 1050), (H(33), 3, 1, 18, 1040),
    ],
    "forgotten (reset), then learned again": [
        (H(90, 9), 3, 0, 1, 2500), (H(89), 3, 1, 3, 2500), (H(80), 0, 4, 0, 0),
        (H(70, 9), 3, 0, -600, 0), (H(70, 9) - 700, 3, 0, 1, 2500), (H(68), 3, 1, 4, 2500),
    ],
    "forgotten, then only reviewed (truncated after the reset)": [
        (H(90, 9), 3, 0, 1, 2500), (H(80), 0, 4, 0, 0), (H(60), 3, 1, 12, 2500), (H(48), 3, 1, 30, 2500),
    ],
    "forgotten and never answered since": [
        (H(30, 9), 3, 0, 1, 2500), (H(29), 3, 1, 3, 2500), (H(10), 0, 4, 0, 0),
    ],
    "cramming, set due dates and reschedules are left out": [
        (H(40, 9), 3, 0, 1, 2500), (H(38), 3, 3, 3, 0), (H(37), 3, 1, 5, 2500), (H(35), 0, 4, 20, 2500),
        (H(32), 0, 5, 18, 2500), (H(31), 1, 3, 0, 0), (H(20), 3, 1, 12, 2500),
    ],
    "a filtered deck that reschedules counts": [
        (H(40, 9), 3, 0, 1, 2500), (H(38), 3, 3, 4, 2500), (H(33), 2, 3, 6, 2350),
    ],
    "only manual entries: no history to go on": [
        (H(30), 0, 4, 10, 2500), (H(20), 0, 5, 14, 2500),
    ],
    "a learning step crossing midnight but not the day start": [
        (H(5, 23) , 3, 0, -600, 0), (H(5, 1), 3, 0, 1, 2500), (H(3), 3, 1, 3, 2500),
    ],
}

# Histories also run with "Ignore reviews before" set to a date inside them.
IGNORE_BEFORE = {
    "learned, reviewed, lapsed and relearned": 55,  # days before nextDayAt; Anki takes the UTC date of that instant
    "forgotten (reset), then learned again": 75,
}


def fresh():
    work = tempfile.mkdtemp()
    path = os.path.join(work, "collection.anki2")
    shutil.copy(FIXTURE, path)
    return Collection(path)


def utc_date(secs):
    import datetime
    return datetime.datetime.fromtimestamp(secs, datetime.timezone.utc).strftime("%Y-%m-%d")


cases = []
for wname, weights in WEIGHTS.items():
    for ignore in (False, True):
        col = fresh()
        next_day_at = col.sched.day_cutoff
        conf = col.decks.get_config(THAI_PRESET)
        conf["fsrsParams6"] = weights if len(weights) == 21 else []
        conf["fsrsParams5"] = weights if len(weights) == 19 else []
        conf["fsrsWeights"] = weights if len(weights) == 17 else []
        conf["sm2Retention"] = 0.87
        conf["ignoreRevlogsBeforeDate"] = ""
        col.decks.update_config(conf)
        template = col.db.first("select * from cards where id = ?", TEMPLATE_CARD)
        for i, (name, history) in enumerate(HISTORIES.items()):
            if ignore and name not in IGNORE_BEFORE:
                continue
            if ignore:
                conf["ignoreRevlogsBeforeDate"] = utc_date(next_day_at - IGNORE_BEFORE[name] * DAY)
                col.decks.update_config(conf)
            cid = TEMPLATE_CARD + 1000 + i
            row = list(template)
            row[0] = cid
            # A card of its own on the same note: ord past the note's two, so it doesn't collide.
            row[3] = 10 + i
            # Interval 0, so a history Anki can't use reads as none (the update path's "itemless" card)
            # rather than a state guessed from the card's SM-2 interval, which only compute_memory_state does.
            row[8] = 0
            col.db.execute(f"insert into cards values ({','.join('?' * len(row))})", *row)
            rows = []
            for n, (before, ease, kind, ivl, factor) in enumerate(history):
                rid = (next_day_at - before) * 1000 + i * 20 + n  # ms apart, unique across cards
                col.db.execute("insert into revlog values (?, ?, 0, ?, ?, 0, ?, 1000, ?)", rid, cid, ease, ivl, factor, kind)
                rows.append({"id": rid, "ease": ease, "ivl": ivl, "factor": factor, "type": kind})
            state = col.compute_memory_state(cid)
            cases.append({
                "name": name, "weights": wname, "ignoreBefore": conf["ignoreRevlogsBeforeDate"] or None,
                "nextDayAt": next_day_at, "revlog": rows,
                "state": {"stability": state.stability, "difficulty": state.difficulty} if state.stability is not None else None,
            })
            if ignore:
                conf["ignoreRevlogsBeforeDate"] = ""
                col.decks.update_config(conf)
        col.close()

with open(sys.argv[1], "w") as f:
    json.dump({"weights": WEIGHTS, "historicalRetention": 0.87, "cases": cases}, f, indent=1, ensure_ascii=False)
    f.write("\n")
