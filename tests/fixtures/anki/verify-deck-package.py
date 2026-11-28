# Imports a deck package Franki wrote (src/anki/apkgExport.ts) with Anki's own code, into an empty collection,
# and checks Anki takes every note and card with the scheduling Franki put in it. Not run in CI (it needs the
# `anki` Python package); run it after changing what goes into a deck package:
#
#   python3 -m venv /tmp/ankienv && /tmp/ankienv/bin/pip install anki
#   FRANKI_VERIFY_OUT=/tmp/franki.apkg npx vitest run tests/anki/apkgExport.test.ts
#   /tmp/ankienv/bin/python tests/fixtures/anki/verify-deck-package.py /tmp/franki.apkg
import json, os, sys, tempfile
from anki.collection import Collection, ImportAnkiPackageOptions, ImportAnkiPackageRequest

pkg = os.path.abspath(sys.argv[1])
want = json.load(open(pkg + ".expect.json"))
col = Collection(os.path.join(tempfile.mkdtemp(), "collection.anki2"))
log = col.import_anki_package(ImportAnkiPackageRequest(package_path=pkg, options=ImportAnkiPackageOptions(with_scheduling=True))).log
print(f"new {len(log.new)}, updated {len(log.updated)}, duplicate {len(log.duplicate)}, conflicting {len(log.conflicting)}")
ok = len(log.new) == want["notes"]
for c in want["cards"]:
    nid = col.db.scalar("select id from notes where guid = ?", c["guid"])
    got = col.db.first("select type, queue, ivl, reps, lapses, flags from cards where nid = ? and ord = ?", nid, c["ord"])
    match = got == [c["type"], c["queue"], c["ivl"], c["reps"], c["lapses"], c["flags"]]
    ok &= match
    print(f"{c['guid']} {c['ord']}: {got} {'ok' if match else 'expected ' + str([c['type'], c['queue'], c['ivl'], c['reps'], c['lapses'], c['flags']])}")
revlog = col.db.scalar("select count() from revlog")
ok &= revlog == want["revlog"]
print(f"review log rows {revlog}, expected {want['revlog']}")
media = sorted(os.listdir(col.media.dir()))
ok &= media == want["media"]
print(f"media {media}")
# Anki's own Check Database finds nothing to fix, and its scheduler can work with every card.
problems = col.fix_integrity()[0]
print("check database:", problems or "nothing to fix")
col.sched.get_queued_cards(fetch_limit=50)
col.close()
print("OK" if ok else "MISMATCH")
sys.exit(0 if ok else 1)
