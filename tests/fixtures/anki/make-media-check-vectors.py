# Builds tests/fixtures/anki/media-check-vectors.json: what Anki's own Check Media (`col.media.check()`)
# reports as unused and missing for a media folder and a set of notes, for tests/anki/mediaCheck.test.ts.
#   <venv with anki>/bin/python tests/fixtures/anki/make-media-check-vectors.py tests/fixtures/anki/media-check-vectors.json
import json, os, shutil, sys, tempfile
from anki.collection import Collection
import anki.lang

anki.lang.set_lang("en")

FIXTURE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "collection.anki2")
FILES = {"used.jpg": b"x", "a&b.mp3": b"x", "unused.png": b"x", "_shared.css": b"x", "empty.mp3": b"", "spaced name.png": b"x",
         "quoted.svg": b"x", "UPPER.png": b"x", "sound only.mp3": b"x"}
FIELDS = [
    ['<img src="used.jpg">', "[sound:a&amp;b.mp3]"],
    ["<img src='spaced name.png'>", "<img src=quoted.svg> and [sound:missing.mp3]"],
    ['<img src="gone.png">', "[sound:sound only.mp3]"],
    ['<img src="upper.png">', "nothing"],
]

work = tempfile.mkdtemp()
path = os.path.join(work, "collection.anki2")
shutil.copy(FIXTURE, path)
col = Collection(path)
for name in os.listdir(col.media.dir()):
    os.remove(os.path.join(col.media.dir(), name))
for name, data in FILES.items():
    with open(os.path.join(col.media.dir(), name), "wb") as f:
        f.write(data)
nt = col.models.by_name("Basic")
for note in col.find_notes(""):
    pass
col.remove_notes(col.find_notes(""))
for fields in FIELDS:
    n = col.new_note(nt)
    n.fields = list(fields)
    col.add_note(n, 1)
out = col.media.check()
col.close()
with open(sys.argv[1], "w") as f:
    json.dump({"files": {k: len(v) for k, v in FILES.items()}, "fields": FIELDS,
               "unused": sorted(out.unused), "missing": sorted(out.missing)}, f, indent=1, ensure_ascii=False)
    f.write("\n")
