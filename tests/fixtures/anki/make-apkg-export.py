# Builds tests/fixtures/anki/export-source.anki2 and apkg-export-vectors.json: a copy of collection.anki2 with
# studied, suspended, flagged and leech-tagged cards and a subdeck, and what Anki's own export of "🧠 Trivia"
# from it holds, with and without scheduling. tests/anki/apkgExport.test.ts compares Franki's export of the
# same deck against it. Run verify-deck-package.py on a package Franki wrote to import it with Anki itself.
#   python3 -m venv /tmp/ankienv && /tmp/ankienv/bin/pip install anki zstandard
#   /tmp/ankienv/bin/python tests/fixtures/anki/make-apkg-export.py
import json, os, shutil, sqlite3, tempfile, zipfile
import zstandard
from anki.collection import Collection, DeckIdLimit, ExportAnkiPackageOptions

here = os.path.dirname(os.path.abspath(__file__))

def media_names(buf):
    """The names in a package's media list: MediaEntries { repeated MediaEntry entries = 1 }, MediaEntry { string name = 1 }."""
    def varint(b, i):
        v = s = 0
        while True:
            x = b[i]; i += 1; v |= (x & 0x7F) << s; s += 7
            if x < 0x80: return v, i
    def fields(b):
        i = 0
        while i < len(b):
            key, i = varint(b, i)
            if key & 7 == 2:
                n, i = varint(b, i); yield key >> 3, b[i:i + n]; i += n
            elif key & 7 == 0:
                _, i = varint(b, i)
            else:
                raise ValueError("unexpected wire type")
    return [bytes(v).decode() for f, e in fields(buf) if f == 1 for g, v in fields(e) if g == 1]
work = tempfile.mkdtemp()
d = os.path.join(work, "src"); os.makedirs(d)
path = os.path.join(d, "collection.anki2")
shutil.copy(os.path.join(here, "collection.anki2"), path)
shutil.copytree(os.path.join(here, "collection.media"), os.path.join(d, "collection.media"))
col = Collection(path)
trivia = col.decks.id("🧠 Trivia")
sub = col.decks.id("🧠 Trivia::Capitals")
BOLIVIA, CHILE = 1794408858020, 1794408858019  # card ids
def answer(cid, *eases):
    for e in eases:
        c = col.get_card(cid); c.start_timer(); col.sched.answerCard(c, e)
# Bolivia: studied to review, flagged, suspended, its note tagged leech and marked (dropped without scheduling).
answer(BOLIVIA, 3, 3, 3)
c = col.get_card(BOLIVIA); c.flags = 2; col.update_card(c)
n = c.note(); n.tags = ["leech", "marked", "geo"]; col.update_note(n)
col.sched.suspend_cards([BOLIVIA])
# Chile: studied, then its original position lost (a card from before Anki kept one): reset from nextPos.
answer(CHILE, 3, 3)
col.db.execute("update cards set data = ? where id = ?", '{"s":2.3,"d":2.1}', CHILE)
n = col.new_note(col.models.by_name("Basic")); n["Front"] = "Capital of Paraguay?"; n["Back"] = "Asunción"; col.add_note(n, sub)
col.close()
shutil.copy(path, os.path.join(here, "export-source.anki2"))

col = Collection(path)
out = {"creationOffset": col.get_config("creationOffset"), "nextPos": col.get_config("nextPos")}
for sched in (True, False):
    pkg = os.path.join(work, f"{sched}.apkg")
    col.export_anki_package(out_path=pkg, options=ExportAnkiPackageOptions(with_scheduling=sched, with_deck_configs=sched, with_media=True, legacy=False),
                            limit=DeckIdLimit(trivia))
    z = zipfile.ZipFile(pkg)
    db_path = os.path.join(work, f"{sched}.anki2")
    open(db_path, "wb").write(zstandard.ZstdDecompressor().decompress(z.read("collection.anki21b"), max_output_size=100_000_000))
    db = sqlite3.connect(db_path)
    out["withScheduling" if sched else "withoutScheduling"] = {
        "notes": {guid: {"tags": tags, "mod": mod} for guid, tags, mod in db.execute("select guid, tags, mod from notes")},
        "cards": [dict(zip(["guid", "ord", "deck", "type", "queue", "due", "ivl", "factor", "reps", "lapses", "left", "flags", "data"], r)) for r in db.execute(
            "select n.guid, c.ord, replace(d.name, char(31), '::'), c.type, c.queue, c.due, c.ivl, c.factor, c.reps, c.lapses, c.left, c.flags, c.data "
            "from cards c join notes n on n.id = c.nid join decks d on d.id = c.did order by n.guid, c.ord")],
        "revlog": db.execute("select count() from revlog").fetchone()[0],
        "decks": sorted(r[0].replace("\x1f", "::") for r in db.execute("select name from decks")),
        "noteTypes": sorted(r[0] for r in db.execute("select name from notetypes")),
        "config": {k: json.loads(bytes(v)) for k, v in db.execute("select key, val from config") if k != "curModel"},
        "media": sorted(media_names(zstandard.ZstdDecompressor().decompress(z.read("media"), max_output_size=10_000_000))),
    }
col.close()
json.dump(out, open(os.path.join(here, "apkg-export-vectors.json"), "w"), indent=1, ensure_ascii=False)
shutil.rmtree(work)
print("ok")
