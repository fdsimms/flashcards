# Builds tests/fixtures/anki/upkeep-vectors.json: what Anki itself makes of Browse's upkeep tools on a
# set of notes, for tests/core/findReplace.test.ts, tests/core/tagMatcher.test.ts and
# tests/anki/duplicates.test.ts: Find and Replace on fields (`find_and_replace`: plain or regex, match
# case or not, all fields or one) and on tags (`tags.find_and_replace`), renaming and removing a tag
# with its subtags (`rename_tag`, `remove_tags`), clearing unused tags, and Find Duplicates (`find_dupes`).
#   <venv with anki>/bin/python tests/fixtures/anki/make-upkeep-vectors.py tests/fixtures/anki/upkeep-vectors.json
# Each case starts from the same notes (`notes`: their fields and tags, added to a fresh copy of
# collection.anki2 under the Basic note type) and records every note's fields and tags after, by index,
# with how many notes Anki said it changed.
import json, os, shutil, sys, tempfile
from anki.collection import Collection
import anki.lang

anki.lang.set_lang("en")  # find_dupes strips HTML through Anki's i18n

FIXTURE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "collection.anki2")

NOTES = [
    {"fields": ["kot", "cat; a pet"], "tags": ["animals", "Polski::nouns"]},
    {"fields": ["Kot", "<b>cat</b> (formal)"], "tags": ["animals::pets", "dupe"]},
    {"fields": ["pies", "dog $5"], "tags": ["Animals::pets::dogs", "travel"]},
    {"fields": ["chcę", "I want; chcę"], "tags": ["verbs", "Polski::verbs"]},
    {"fields": ["kot", "cat [sound:kot.mp3]"], "tags": ["polski::nouns"]},
    {"fields": ["ká", "café", ], "tags": ["accent"]},
    {"fields": ["", "nothing on the front"], "tags": []},
    {"fields": ["one two two", "x1y22z333"], "tags": ["numbers", "numbers::big"]},
]


def fresh():
    work = tempfile.mkdtemp()
    path = os.path.join(work, "collection.anki2")
    shutil.copy(FIXTURE, path)
    col = Collection(path)
    nt = col.models.by_name("Basic")
    nids = []
    for n in NOTES:
        note = col.new_note(nt)
        note.fields = list(n["fields"])
        note.tags = list(n["tags"])
        col.add_note(note, 1)
        nids.append(note.id)
    # Tags no note has: what Clear unused tags removes.
    col.tags.bulk_add([nids[0]], "orphan::child stale")
    col.tags.bulk_remove([nids[0]], "orphan::child stale")
    return col, nids


def state(col, nids):
    notes = []
    for nid in nids:
        note = col.get_note(nid)
        notes.append({"fields": list(note.fields), "tags": list(note.tags)})
    return notes


cases = []


def case(name, run, **params):
    col, nids = fresh()
    count = run(col, nids)
    cases.append({"name": name, **params, "count": count, "notes": state(col, nids),
                  "registered": sorted(t for t in col.tags.all())})
    col.close()


def replace(find, repl, regex=False, match_case=False, field=None):
    return lambda col, nids: col.find_and_replace(note_ids=nids, search=find, replacement=repl, regex=regex,
                                                  field_name=field, match_case=match_case).count


for find, repl, regex, mc, field in [
    ("kot", "KOT", False, False, None),
    ("kot", "KOT", False, True, None),
    ("cat", "dog", False, False, "Back"),
    ("cat", "dog", False, False, "Front"),
    ("$5", "$10", False, False, None),
    ("(\\w+);", "[$1]", True, False, None),
    ("(?P<n>\\d+)", "<${n}>", True, False, "Back"),
    ("(\\d)(\\d)", "$2$1", True, False, None),
    ("chcę", "chce", False, False, None),
    ("ká", "KA", False, False, None),
    ("<b>", "", False, False, None),
    ("two", "$$", True, False, None),
    ("^", "> ", True, False, "Front"),
    # Rust's \w, \d and \b are Unicode's: Polish letters are word letters.
    ("(\\w+)ę", "<$1>", True, False, None),
    ("\\bchc\\w", "X", True, False, None),
    ("[\\w-]+;", "W;", True, False, "Back"),
    ("(?i)KOT", "kot!", True, True, "Front"),
]:
    case(f"replace {find!r} with {repl!r}" + (" (regex)" if regex else "") + (" (match case)" if mc else "") + (f" in {field}" if field else ""),
         replace(find, repl, regex, mc, field), kind="fields", find=find, replace=repl, regex=regex, matchCase=mc, field=field)

for find, repl, regex, mc in [("animals", "fauna", False, False), ("Polski", "pl", False, True), ("^(\\w+)::", "x::$1::", True, False), ("travel", "", False, False)]:
    case(f"replace {find!r} with {repl!r} in tags" + (" (regex)" if regex else "") + (" (match case)" if mc else ""),
         lambda col, nids, f=find, r=repl, g=regex, m=mc: col.tags.find_and_replace(nids, f, r, g, m).count,
         kind="tags", find=find, replace=repl, regex=regex, matchCase=mc)

for old, new in [("animals", "fauna"), ("polski", "Polish"), ("numbers::big", "large"), ("animals::pets", "pets")]:
    case(f"rename {old} to {new}", lambda col, nids, o=old, n=new: col.tags.rename(o, n).count, kind="rename", old=old, new=new)

for tags in ["animals", "polski::nouns numbers"]:
    case(f"remove {tags}", lambda col, nids, t=tags: col.tags.remove(t).count, kind="remove", tags=tags)

case("clear unused tags", lambda col, nids: col.tags.clear_unused_tags().count, kind="clearUnused")

col, nids = fresh()
# The notes and tag list every case starts from, as SQL, for tests/anki/tagWrites.test.ts (with the note ids by index).
q = lambda v: "NULL" if v is None else (str(v) if isinstance(v, int) else "'" + str(v).replace("'", "''") + "'")
setup = ["DELETE FROM tags"] + [f"INSERT INTO tags (tag, usn, collapsed, config) VALUES ({q(t)}, {u}, {c}, NULL)" for t, u, c in col.db.all("select tag, usn, collapsed from tags")]
for row in col.db.all(f"select id, guid, mid, mod, usn, tags, flds, sfld, csum, flags, data from notes where id in ({','.join(map(str, nids))})"):
    setup.append("INSERT INTO notes (id, guid, mid, mod, usn, tags, flds, sfld, csum, flags, data) VALUES (" + ", ".join(q(v) for v in row) + ")")
dupes = []
for field in ["Front", "back"]:
    found = col.find_dupes(field, "")
    dupes.append({"field": field, "groups": [{"value": v, "notes": sorted(nids.index(n) for n in ns if n in nids)} for v, ns in found]})
registered = sorted(t for t in col.tags.all())
col.close()

with open(sys.argv[1], "w") as f:
    json.dump({"notes": NOTES, "registered": registered, "nids": nids, "setup": setup, "cases": cases, "duplicates": dupes}, f, indent=1, ensure_ascii=False)
    f.write("\n")
