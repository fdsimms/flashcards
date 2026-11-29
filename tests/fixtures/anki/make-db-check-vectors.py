# Builds tests/fixtures/anki/db-check-vectors.json: what Anki's own Check Database (`fix_integrity`) does to a
# copy of collection.anki2 broken in each way rslib's dbcheck.rs fixes, for tests/anki/dbCheck.test.ts. Records
# the setup SQL, Anki's day number and the time it ran (the fixes stamp the time, which the test reads as "now"),
# and every table after, row by row.
#   <venv with anki>/bin/python tests/fixtures/anki/make-db-check-vectors.py tests/fixtures/anki/db-check-vectors.json
import json, os, shutil, sys, tempfile, time
from anki.collection import Collection

FIXTURE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "collection.anki2")
FUTURE = 4102444800000  # 2100: an id past tomorrow
SETUP = [
    # A new card positioned past 1,000,000; a review card due on a day number that's really a timestamp.
    "update cards set due = 2000005 where id = 1794408858020",
    "update cards set due = 200000 where id = 1794408858014",
    # Interval and original due not whole numbers.
    "update cards set ivl = 2.5, odue = 3.7 where id = 1794408858015",
    # A card whose note is gone.
    "insert into cards select 1794408858100, 42, did, ord, mod, usn, type, queue, due, ivl, factor, reps, lapses, left, odue, odid, flags, data from cards where id = 1794408858018",
    # A card in a deck that's gone.
    "update cards set did = 1794408858200 where id = 1794408858030",
    # A card marked filtered while in a normal deck.
    "update cards set odid = 1794408857991, odue = 12 where id = 1794408858032",
    # A second card of the same template.
    "insert into cards select 1794408858101, nid, did, ord, mod, usn, type, queue, due, ivl, factor, reps, lapses, left, odue, odid, flags, data from cards where id = 1794408858016",
    # A card for a template the note type doesn't have.
    "insert into cards select 1794408858102, nid, did, 3, mod, usn, type, queue, due, ivl, factor, reps, lapses, left, odue, odid, flags, data from cards where id = 1794408858019",
    # A note with one field too many, and one in the future.
    "update notes set flds = flds || char(31) || 'extra' where id = 1794408858016",
    "update notes set mod = 4102444800 where id = 1794408858018",
    # A note whose reverse card was deleted: Anki generates it again.
    "delete from cards where id = 1794408858017",
    # Review log entries out of range, and one with an id in the future.
    "update revlog set ivl = 2.5, time = -5 where id = (select min(id) from revlog)",
    f"insert into revlog select {FUTURE}, cid, usn, ease, ivl, lastIvl, factor, time, type from revlog where id = (select max(id) from revlog)",
    # A deck whose parent is gone.
    "insert into decks select 1794408858300, 'Gone' || char(31) || 'Child', mtime_secs, usn, common, kind from decks where id = 1794408857991",
    # A tag no note has, and a collapsed one a note has.
    "insert into tags (tag, usn, collapsed, config) values ('unused', 0, 0, null)",
    "update notes set tags = ' keep ' where id = 1794408858030",
    "insert into tags (tag, usn, collapsed, config) values ('keep', 0, 1, null)",
    # A studied card with no last review time.
    "update cards set data = '{}' where id = 1794408858014",
]
work = tempfile.mkdtemp()
path = os.path.join(work, "collection.anki2")
shutil.copy(FIXTURE, path)
col = Collection(path)
for sql in SETUP:
    col.db.execute(sql)
col.save() if hasattr(col, "save") else None
today = col.sched.today
start = int(time.time() * 1000)
problems, ok = col.fix_integrity()
end = int(time.time() * 1000)
tables = {}
for t in ["cards", "notes", "revlog", "graves", "decks", "tags", "config"]:
    cols = [r[1] for r in col.db.execute(f"pragma table_info({t})")]
    rows = col.db.all(f"select * from {t}")
    tables[t] = [{c: (list(v) if isinstance(v, (bytes, bytearray)) else v) for c, v in zip(cols, r)} for r in rows]
scm_changed = col.db.scalar("select scm from col") >= start
col.close()
with open(sys.argv[1], "w") as f:
    json.dump({"setup": SETUP, "today": today, "start": start, "end": end, "problems": problems.splitlines(), "ok": ok,
               "schemaChanged": scm_changed, "tables": tables}, f, indent=1, ensure_ascii=False)
    f.write("\n")
