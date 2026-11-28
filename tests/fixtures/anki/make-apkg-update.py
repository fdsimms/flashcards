# Builds tests/fixtures/anki/deck-update.apkg and apkg-update-vectors.json: "🧠 Trivia" exported again after
# changes, and what Anki's own import (update notes and note types "if newer", its defaults) makes of it in a
# copy of collection.anki2 where one of those notes was then edited again. tests/anki/apkgMerge.test.ts
# compares Franki's merge against it.
#   python3 -m venv /tmp/ankienv && /tmp/ankienv/bin/pip install anki
#   /tmp/ankienv/bin/python tests/fixtures/anki/make-apkg-update.py
#
# What the package holds, against the fixture:
# - Chile: Back and tags edited (newer in the package): updated.
# - Bolivia: edited in the package, then edited again in the collection (newer here): left as it is.
# - The cloze note gains a c3 card, and is then edited again in the collection: the note stays, the card comes in.
# - Peru: its note type changed to "Basic (and reversed card)": skipped, as Anki can't update across note types.
# - Cloze's styling edited (a newer note type): replaces the collection's.
# - The flag note's image replaced by a different file of the same name, and the note edited: the file comes in
#   renamed and the note points at the new name. A new note shows every way a field can name a media file.
import json, os, shutil, tempfile, time
from anki.collection import Collection, DeckIdLimit, ExportAnkiPackageOptions, ImportAnkiPackageOptions, ImportAnkiPackageRequest

here = os.path.dirname(os.path.abspath(__file__))
work = tempfile.mkdtemp()

def copy_fixture(name):
    d = os.path.join(work, name)
    os.makedirs(d)
    path = os.path.join(d, "collection.anki2")
    shutil.copy(os.path.join(here, "collection.anki2"), path)
    shutil.copytree(os.path.join(here, "collection.media"), os.path.join(d, "collection.media"))
    return path

CHILE, BOLIVIA, FLAG, CLOZE, PERU = 1794408858017, 1794408858018, 1794408858030, 1794408858031, 1794408858016
# Every way a field can name a media file, and some that don't (the import rewrites only the first kind).
FORMS = [
    '[sound:hello.mp3]', '<img src="flag.svg">', "<img src='flag.svg'>", '<img src=flag.svg>', '<img src=flag.svg alt="x">',
    '<IMG SRC="flag.svg">', '<img alt="a>b" src="flag.svg">', '<img class="x" src="flag.svg" width=3>', '<audio src="hello.mp3">',
    '<video src="hello.mp3">', '<object data="flag.svg">', '<source src="hello.mp3">', '<img data-src="flag.svg">', '<img src="flag.svg"/>',
    '<img src="./flag.svg">', '<img  src = "flag.svg">', '<a href="flag.svg">', 'flag.svg', '[sound:flag.svg] and <img src="hello.mp3">',
]

src = Collection(copy_fixture("source"))
trivia = src.decks.id("🧠 Trivia")
n = src.get_note(CHILE); n["Back"] = "Santiago de Chile"; n.tags = ["geo", "updated"]; src.update_note(n)
n = src.get_note(BOLIVIA); n["Back"] = "Sucre (from the package)"; src.update_note(n)
n = src.get_note(CLOZE); n["Text"] += " {{c3::South America}}"; src.update_note(n)
rev = src.models.by_name("Basic (and reversed card)")
info = src.models.change_notetype_info(old_notetype_id=src.get_note(PERU).mid, new_notetype_id=rev["id"])
req = info.input; req.note_ids.extend([PERU]); src.models.change_notetype_of_notes(req)
m = src.models.by_name("Cloze"); m["css"] += "\n.extra { color: red; }"; src.models.update_dict(m)
with open(os.path.join(src.media.dir(), "flag.svg"), "wb") as f: f.write(b"<svg>a different flag</svg>")
with open(os.path.join(src.media.dir(), "hello.mp3"), "wb") as f: f.write(b"a different hello")
n = src.get_note(FLAG); n["Back"] += " (updated)"; src.update_note(n)
forms = src.new_note(src.models.by_name("Basic")); forms["Front"] = "Media references"; forms["Back"] = "<br>".join(FORMS)
src.add_note(forms, trivia)
opts = ExportAnkiPackageOptions(with_scheduling=True, with_deck_configs=True, with_media=True, legacy=False)
src.export_anki_package(out_path=os.path.join(here, "deck-update.apkg"), options=opts, limit=DeckIdLimit(trivia))
src.close()

time.sleep(1.1)  # so the collection's own edits below are newer than the package's
col = Collection(copy_fixture("target"))
mine = {}
for nid, field, text in [(BOLIVIA, "Back", "Sucre (mine)"), (CLOZE, "Back Extra", "mine, later")]:
    n = col.get_note(nid); n[field] = text; col.update_note(n)
    n = col.get_note(nid); mine[n.guid] = {"flds": "\x1f".join(n.fields), "mod": n.mod}
before = {nid: col.get_note(nid).mod for nid in [CHILE, BOLIVIA, FLAG, CLOZE, PERU]}
res = col.import_anki_package(ImportAnkiPackageRequest(package_path=os.path.join(here, "deck-update.apkg"),
                                                       options=ImportAnkiPackageOptions(with_scheduling=True, with_deck_configs=False)))
notes = {}
for nid in [CHILE, BOLIVIA, FLAG, CLOZE, PERU]:
    n = col.get_note(nid)
    notes[n.guid] = {"mid": n.note_type()["name"], "flds": "\x1f".join(n.fields), "tags": n.tags, "updated": n.mod != before[nid],
                     "cards": [{"ord": c.ord, "type": c.type, "queue": c.queue, "due": c.due} for c in sorted(n.cards(), key=lambda c: c.ord)]}
fnid = col.db.scalar("select id from notes where guid = ?", forms.guid)
cloze = col.db.first("select mtime_secs, usn from notetypes where name = 'Cloze'")
out = {
    "mine": mine, "notes": notes,
    "log": {"updated": len(res.log.updated), "duplicate": len(res.log.duplicate), "conflicting": len(res.log.conflicting), "new": len(res.log.new)},
    "forms": [[a, b] for a, b in zip(FORMS, col.get_note(fnid)["Back"].split("<br>"))],
    "media": sorted(os.listdir(col.media.dir())),
    "clozeCss": col.models.get(col.models.id_for_name("Cloze"))["css"], "clozeMtime": cloze[0], "clozeUsn": cloze[1],
    "notesTotal": col.note_count(), "cardsTotal": col.card_count(),
}
col.close()
json.dump(out, open(os.path.join(here, "apkg-update-vectors.json"), "w"), indent=1, ensure_ascii=False)
shutil.rmtree(work)
print("ok")
