# Builds tests/fixtures/anki/empty-cards-vectors.json: what Anki's own Empty Cards (`get_empty_cards`) finds on
# collection.anki2 after its `setup` SQL, for tests/anki/emptyCards.test.ts: each note with empty cards, their
# ids, and whether every card of the note is empty (Anki then keeps the first, "Keep notes with no valid cards").
#   <venv with anki>/bin/python tests/fixtures/anki/make-empty-cards-vectors.py tests/fixtures/anki/empty-cards-vectors.json
import json, os, shutil, sys, tempfile
from anki.collection import Collection

FIXTURE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "collection.anki2")
SETUP = [
    # A reversed note whose Back was emptied: its reverse card shows nothing.
    "update notes set flds = '<b>น้ำ</b>' || char(31) || '' where id = 1794408858015",
    # A cloze note whose second cloze was taken out.
    "update notes set flds = '{{c1::Lima}} is the capital of Peru' || char(31) || '' where id = 1794408858031",
    # A basic note with nothing on its front: every card empty.
    "update notes set flds = '' || char(31) || 'Santiago' where id = 1794408858017",
]
work = tempfile.mkdtemp()
path = os.path.join(work, "collection.anki2")
shutil.copy(FIXTURE, path)
col = Collection(path)
for sql in SETUP:
    col.db.execute(sql)
report = col.get_empty_cards()
notes = [{"note": n.note_id, "cards": sorted(n.card_ids), "allEmpty": n.will_delete_note} for n in report.notes]
col.close()
with open(sys.argv[1], "w") as f:
    json.dump({"setup": SETUP, "notes": sorted(notes, key=lambda n: n["note"])}, f, indent=1, ensure_ascii=False)
    f.write("\n")
