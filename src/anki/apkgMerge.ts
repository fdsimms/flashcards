import { ankiToday } from '../core/order';
import { Refusal } from '../core/failure';
import { readDeckKind } from './collection';
import { canonicalTags } from './noteWrites';
import { BLOB_PARAM, decodeMessage, uint, utf8Decode } from './protobuf';
import { hasUnicase, type SqlValue, type SyncDb } from './sync/collectionSync';
import { parseJson } from './sync/json';
import { sortFieldAndChecksum } from './sync/noteFields';
import { COL_MODIFIED_SQL, queueForType } from './writeback';

/**
 * A deck package (.apkg, Anki's "Deck package" export) merged into the kept collection, as
 * Anki's own import of one does with its defaults (rslib/src/import_export/package/apkg/import):
 * notes are matched by guid. A note the collection already has is updated only when the package's
 * copy is newer (its `mod`), and then only its fields and tags; its cards' scheduling is never
 * touched, so importing the same file again changes nothing. A note whose note type here isn't the
 * package's is left alone and counted (`conflicting`). A card the package has for a note already
 * here, and the collection lacks (a cloze added since), comes in as a new note's cards do. Every
 * other note comes in with its cards, their scheduling and their review log. Everything written is
 * unsent (usn -1) like a note added in Franki, so a sync or Send to Anki carries it to Anki.
 *
 * The package's collection is attached to the kept collection's connection as `pkg`. What's
 * checked against what Anki's import makes of the same package: tests/fixtures/anki/make-apkg.py
 * (a first import) and make-apkg-update.py (an updated package, and media renamed).
 *
 * - Note types are matched by id, as Anki matches them, and reused when their fields and card
 *   templates are the same; otherwise the package's is added as a new note type. A reused one the
 *   package has a newer copy of (`mtime_secs`) takes the package's styling, templates and field
 *   options, as Anki's "update note types if newer" does.
 * - Decks are matched by name; a missing one is added, and so is the preset it uses when the
 *   collection doesn't have it. A card a filtered deck had borrowed goes to its home deck.
 * - A review card's due day is counted from the collection's creation day, which differs between
 *   the two collections, so it's moved by the difference, as Anki's import does. A new card keeps
 *   its position (Anki's import keeps it too, and leaves `nextPos` alone).
 *
 * Note types, decks and tags are Anki's collated tables, so a merge needs the collation
 * (modules/anki-unicase); without it the package is refused rather than half-merged.
 */

/** A deck package that can't be merged, with what to do about it. */
export class DeckPackageRefused extends Refusal {}

export interface DeckPackagePlan {
  /** Notes the collection doesn't have yet, which the merge adds. */
  newNotes: number;
  /** Notes the collection already has (same guid) whose copy in the package is newer and different: their fields and tags are updated. */
  updated: number;
  /** Notes the collection already has that differ from the package's copy but were changed here more recently: left as they are. */
  newerHere: number;
  /** Notes the collection already has, the same as the package's copy: left as they are. */
  alreadyHere: number;
  /** Notes the collection already has under a different note type than the package's: left as they are. */
  conflicting: number;
  /** Cards and review log rows the merge adds, with the new notes. */
  cards: number;
  reviews: number;
  /** Cards the package has for notes already here that the collection lacks (a cloze added since): added. */
  cardsForNotesHere: number;
  /** Note types here that the package has a newer copy of: their styling and templates are updated. */
  updatedNoteTypes: string[];
  /** The decks the new notes' cards go into ("A::B"), and those of them the collection doesn't have yet. */
  decks: string[];
  newDecks: string[];
  /** Note types added to the collection. A sync sends them as Anki's own does (`applyChanges`), with the collation the merge needs. */
  newNoteTypes: string[];
}

type Row = Record<string, SqlValue>;
const NOTETYPE_SORT_FIELD = 2; // Notetype.Config.sort_field_idx, as collectionSync.ts reads it
const n = (v: SqlValue): number => Number(v);
const human = (native: string) => native.split('\x1f').join('::');
const fold = (s: string) => s.toLowerCase();

/** `ATTACH`es `pkgPath` as `pkg` for `fn`, outside any transaction, and detaches it after. */
async function withPackage<T>(db: SyncDb, pkgPath: string, fn: () => Promise<T>): Promise<T> {
  await db.run('ATTACH DATABASE ? AS pkg', pkgPath);
  try {
    return await fn();
  } finally {
    await db.run('DETACH DATABASE pkg');
  }
}

async function creationOffset(db: SyncDb, schema: string): Promise<number | undefined> {
  const row = await db.first<{ val: Uint8Array }>(`SELECT val FROM ${schema}.config WHERE KEY = 'creationOffset'`);
  if (!row) return undefined;
  try { const v = Number(parseJson(utf8Decode(row.val))); return Number.isFinite(v) ? v : undefined; } catch { return undefined; }
}

/** A day-numbered due (a review, or learning across days) rather than a position or a timestamp. */
const dueIsDay = (type: number, queue: number, due: number) => type !== 0 && queue !== 1 && queue !== 4 && Math.abs(due) < 1_000_000_000;

/** An id as Anki gives one, moved past every id already taken. */
function idTaker(taken: Set<number>, start: number) {
  let next = start;
  for (const id of taken) if (id > next) next = id;
  next++;
  return (wanted: number): number => {
    if (!taken.has(wanted)) { taken.add(wanted); return wanted; }
    while (taken.has(next)) next++;
    taken.add(next);
    return next++;
  };
}

interface Work {
  plan: DeckPackagePlan;
  write: () => Promise<void>;
}

async function prepare(db: SyncDb, ctx: { now: Date; dayStartsAtHour: number }, renames: ReadonlyMap<string, string>): Promise<Work> {
  // Note types, decks and tags are kept under Anki's collation: they can't be read reliably or
  // added to without it.
  if (!(await hasUnicase(db))) {
    throw new DeckPackageRefused("This build of Franki can't add decks or note types to the Anki collection. Rebuild the app, then try again.");
  }
  const all = <T = Row>(sql: string) => db.all<T>(sql);
  const nowSecs = Math.floor(ctx.now.getTime() / 1000);

  // ---- notes: by guid ----
  const keptByGuid = new Map((await all<{ id: number; guid: string; mid: number; mod: number; flds: string; tags: string }>('SELECT id, guid, mid, mod, flds, tags FROM main.notes'))
    .map((r) => [r.guid, r]));
  const renamedNotes = new Map<number, string>(); // package note id -> its fields before renaming
  const pkgNotes = (await all<Row>('SELECT id, guid, mid, mod, tags, flds, sfld, csum, flags, data FROM pkg.notes ORDER BY id'))
    // A media file that comes in under a new name (`packageMediaPlan`) is named so in the notes that come with it.
    .map((r): Row => {
      const flds = renameMediaRefs(String(r.flds), renames);
      if (flds !== r.flds) renamedNotes.set(n(r.id), String(r.flds));
      return { ...r, flds };
    });
  const adding = pkgNotes.filter((r) => !keptByGuid.has(String(r.guid)));
  const matched = pkgNotes.filter((r) => keptByGuid.has(String(r.guid)));
  const addingIds = new Set(adding.map((r) => n(r.id)));

  // ---- note types: by id, reused when fields and templates match ----
  const keptTypes = await all<{ id: number; name: string; mtime_secs: number }>('SELECT id, name, mtime_secs FROM main.notetypes NOT INDEXED');
  const keptTypeIds = new Set(keptTypes.map((t) => n(t.id)));
  const keptTypeNames = new Set(keptTypes.map((t) => fold(t.name)));
  const shape = async (schema: string, ntid: number) => JSON.stringify([
    (await db.all<{ name: string }>(`SELECT name FROM ${schema}.fields NOT INDEXED WHERE ntid = ? ORDER BY ord`, ntid)).map((f) => f.name),
    (await db.all<{ name: string }>(`SELECT name FROM ${schema}.templates NOT INDEXED WHERE ntid = ? ORDER BY ord`, ntid)).map((t) => t.name),
  ]);
  // What an update would replace: the note type's own config, and its fields' and templates' options.
  const hex = (b: SqlValue) => [...(b as Uint8Array)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const styling = async (schema: string, ntid: number) => JSON.stringify([
    hex((await db.first<{ config: Uint8Array }>(`SELECT config FROM ${schema}.notetypes NOT INDEXED WHERE id = ?`, ntid))!.config),
    (await db.all<{ config: Uint8Array }>(`SELECT config FROM ${schema}.fields NOT INDEXED WHERE ntid = ? ORDER BY ord`, ntid)).map((f) => hex(f.config)),
    (await db.all<{ config: Uint8Array }>(`SELECT config FROM ${schema}.templates NOT INDEXED WHERE ntid = ? ORDER BY ord`, ntid)).map((t) => hex(t.config)),
  ]);
  // Every note type a package note uses, reused or not; only one a new note needs is added.
  const reused = new Map<number, number>();
  const typesToUpdate: { id: number; name: string; mtime: number }[] = [];
  for (const mid of new Set(pkgNotes.map((r) => n(r.mid)))) {
    const row = await db.first<{ name: string; mtime_secs: number }>('SELECT name, mtime_secs FROM pkg.notetypes NOT INDEXED WHERE id = ?', mid);
    if (!row) throw new DeckPackageRefused("It's missing a note type its notes use. Export it from Anki again.");
    if (!keptTypeIds.has(mid) || (await shape('main', mid)) !== (await shape('pkg', mid))) continue;
    reused.set(mid, mid);
    const here = keptTypes.find((t) => n(t.id) === mid)!;
    // Newer and different: a copy that's the same (one an earlier import added, stamped then) changes nothing.
    if (n(row.mtime_secs) > n(here.mtime_secs) && (await styling('main', mid)) !== (await styling('pkg', mid))) {
      typesToUpdate.push({ id: mid, name: here.name, mtime: n(row.mtime_secs) });
    }
  }
  const typeMap = new Map(reused);
  const typesToAdd: { from: number; id: number; name: string }[] = [];
  const takeTypeId = idTaker(new Set(keptTypeIds), ctx.now.getTime());
  for (const mid of new Set(adding.map((r) => n(r.mid)))) {
    if (typeMap.has(mid)) continue;
    // A new note type, or one changed since: added beside what's here, under a name of its own.
    const row = (await db.first<{ name: string }>('SELECT name FROM pkg.notetypes NOT INDEXED WHERE id = ?', mid))!;
    let name = row.name;
    for (let i = 1; keptTypeNames.has(fold(name)); i++) name = `${row.name} (imported${i > 1 ? ` ${i}` : ''})`;
    keptTypeNames.add(fold(name));
    const id = takeTypeId(mid);
    typeMap.set(mid, id);
    typesToAdd.push({ from: mid, id, name });
  }

  // ---- notes already here: updated when the package's copy is newer and different ----
  const updating: { id: number; mid: number; flds: string; tags: string }[] = [];
  const sameType = new Map<number, number>(); // package note id -> the note here, for its missing cards
  let newerHere = 0, alreadyHere = 0, conflicting = 0;
  for (const r of matched) {
    const here = keptByGuid.get(String(r.guid))!;
    // Anki updates a note only within its note type: one changed to another type on either side is left alone.
    if (reused.get(n(r.mid)) !== n(here.mid)) { conflicting++; continue; }
    sameType.set(n(r.id), n(here.id));
    const tags = String(r.tags).trim();
    const newer = n(r.mod) > n(here.mod);
    // The same as here, or the same but for a media file the package brings under a new name and isn't newer about.
    const same = String(r.flds) === here.flds || (!newer && renamedNotes.get(n(r.id)) === here.flds);
    if (same && tags === here.tags.trim()) alreadyHere++;
    else if (newer) updating.push({ id: n(here.id), mid: n(here.mid), flds: String(r.flds), tags });
    else newerHere++;
  }

  // ---- cards: a new note's, and those a note already here lacks ----
  const keptOrds = new Set((await all<{ nid: number; ord: number }>('SELECT nid, ord FROM main.cards')).map((c) => `${n(c.nid)}:${n(c.ord)}`));
  const pkgCards = (await all<Row>('SELECT id, nid, did, ord, mod, type, queue, due, ivl, factor, reps, lapses, left, odue, odid, flags, data FROM pkg.cards ORDER BY id'))
    .filter((c) => addingIds.has(n(c.nid)) || (sameType.has(n(c.nid)) && !keptOrds.has(`${sameType.get(n(c.nid))}:${n(c.ord)}`)));
  const cardsForNotesHere = pkgCards.filter((c) => !addingIds.has(n(c.nid))).length;
  const addingCards = new Set(pkgCards.map((c) => n(c.id)));
  const pkgRevlog = (await all<Row>('SELECT id, cid, ease, ivl, lastIvl, factor, time, type FROM pkg.revlog ORDER BY id'))
    .filter((r) => addingCards.has(n(r.cid)));

  // ---- decks: by name, a card in a filtered deck at its home deck ----
  const keptDecks = await all<{ id: number; name: string }>('SELECT id, name FROM main.decks NOT INDEXED');
  const keptDeckByName = new Map(keptDecks.map((d) => [fold(d.name), n(d.id)]));
  const pkgDecks = new Map((await all<Row>('SELECT id, name, mtime_secs, common, kind FROM pkg.decks NOT INDEXED')).map((d) => [n(d.id), d]));
  const homeDeck = (c: Row) => (n(c.odid) ? n(c.odid) : n(c.did));
  const usedDecks = new Set(pkgCards.map(homeDeck));
  // A used deck's parents come along too, so the tree stays whole.
  const neededNames = new Set<string>();
  for (const id of usedDecks) {
    const d = pkgDecks.get(id);
    if (!d) throw new DeckPackageRefused("It's missing a deck its cards are in. Export it from Anki again.");
    const parts = String(d.name).split('\x1f');
    for (let i = 1; i <= parts.length; i++) neededNames.add(parts.slice(0, i).join('\x1f'));
  }
  const pkgDeckByName = new Map([...pkgDecks.values()].map((d) => [fold(String(d.name)), d]));
  const newDeckNames = [...neededNames].filter((name) => !keptDeckByName.has(fold(name))).sort((a, b) => a.split('\x1f').length - b.split('\x1f').length);

  const deckOf = (pkgDid: number): string => human(String(pkgDecks.get(pkgDid)!.name));
  const newNoteCards = pkgCards.filter((c) => addingIds.has(n(c.nid)));
  const plan: DeckPackagePlan = {
    newNotes: adding.length,
    updated: updating.length,
    newerHere,
    alreadyHere,
    conflicting,
    cards: newNoteCards.length,
    reviews: pkgRevlog.length,
    cardsForNotesHere,
    updatedNoteTypes: typesToUpdate.map((t) => t.name),
    decks: [...new Set(newNoteCards.map(homeDeck).map(deckOf))].sort(),
    newDecks: newDeckNames.map(human),
    newNoteTypes: typesToAdd.map((t) => t.name),
  };

  const write = async () => {

    // Decks, with any preset the collection doesn't have.
    const takeDeckId = idTaker(new Set(keptDecks.map((d) => n(d.id))), ctx.now.getTime());
    const keptConfigs = new Set((await all<{ id: number }>('SELECT id FROM main.deck_config NOT INDEXED')).map((c) => n(c.id)));
    for (const name of newDeckNames) {
      const src = pkgDeckByName.get(fold(name));
      const kind = src ? readDeckKind(src.kind as Uint8Array) : undefined;
      if (src && !kind) throw new DeckPackageRefused(`Its deck "${human(name)}" is a filtered deck here and holds cards of its own. Export it from Anki again.`);
      // A parent the package left out takes its first child's settings.
      const like = src ?? [...pkgDecks.values()].find((d) => String(d.name).startsWith(`${name}\x1f`))!;
      const configId = readDeckKind(like.kind as Uint8Array)?.configId ?? 1;
      if (!keptConfigs.has(configId)) {
        await db.run('INSERT INTO main.deck_config (id, name, mtime_secs, usn, config) SELECT id, name, ?, -1, config FROM pkg.deck_config NOT INDEXED WHERE id = ?', nowSecs, configId);
        keptConfigs.add(configId);
      }
      // A left-out parent has no id of its own to keep: a new one, as Anki gives one (never 0, which no deck has).
      const id = takeDeckId(src ? n(src.id) : ctx.now.getTime());
      await db.run(`INSERT INTO main.decks (id, name, mtime_secs, usn, common, kind) VALUES (?, ?, ?, -1, ${BLOB_PARAM}, ?)`, id, name, nowSecs, like.common, like.kind);
      keptDeckByName.set(fold(name), id);
    }
    const deckMap = new Map([...usedDecks].map((pkgDid) => [pkgDid, keptDeckByName.get(fold(String(pkgDecks.get(pkgDid)!.name)))!]));

    // A newer copy of a note type here: its styling, templates and field options, as Anki's import
    // writes them (the package's mtime, unsent; the template rows' own stamps left at 0, as Anki leaves them).
    for (const t of typesToUpdate) {
      await db.run('UPDATE main.notetypes SET config = (SELECT config FROM pkg.notetypes NOT INDEXED WHERE id = ?), mtime_secs = ?, usn = -1 WHERE id = ?', t.id, t.mtime, t.id);
      await db.run('UPDATE main.fields SET config = (SELECT p.config FROM pkg.fields p NOT INDEXED WHERE p.ntid = main.fields.ntid AND p.ord = main.fields.ord) WHERE ntid = ?', t.id);
      await db.run('UPDATE main.templates SET config = (SELECT p.config FROM pkg.templates p NOT INDEXED WHERE p.ntid = main.templates.ntid AND p.ord = main.templates.ord), mtime_secs = 0, usn = 0 WHERE ntid = ?', t.id);
    }

    // Note types, with their fields and card templates.
    for (const t of typesToAdd) {
      await db.run('INSERT INTO main.notetypes (id, name, mtime_secs, usn, config) SELECT ?, ?, ?, -1, config FROM pkg.notetypes NOT INDEXED WHERE id = ?', t.id, t.name, nowSecs, t.from);
      await db.run('INSERT INTO main.fields (ntid, ord, name, config) SELECT ?, ord, name, config FROM pkg.fields NOT INDEXED WHERE ntid = ?', t.id, t.from);
      await db.run('INSERT INTO main.templates (ntid, ord, name, mtime_secs, usn, config) SELECT ?, ord, name, ?, -1, config FROM pkg.templates NOT INDEXED WHERE ntid = ?', t.id, nowSecs, t.from);
    }

    // Notes, then their cards, then the cards' review log.
    const takeNoteId = idTaker(new Set((await all<{ id: number }>('SELECT id FROM main.notes')).map((r) => n(r.id))), 0);
    const noteMap = new Map<number, number>(sameType);
    // A field a renamed media file changed needs its sort field and checksum worked out again.
    const sortFields = async (mid: number, flds: string) => {
      const nt = (await db.first<{ config: Uint8Array }>('SELECT config FROM main.notetypes NOT INDEXED WHERE id = ?', mid))!;
      return sortFieldAndChecksum(flds.split('\x1f'), uint(decodeMessage(nt.config), NOTETYPE_SORT_FIELD) ?? 0);
    };
    for (const r of adding) {
      const id = takeNoteId(n(r.id));
      noteMap.set(n(r.id), id);
      const mid = typeMap.get(n(r.mid))!;
      const tags = await canonicalTags(db, String(r.tags).split(' ').filter(Boolean), true);
      const { sfld, csum } = renamedNotes.has(n(r.id)) ? await sortFields(mid, String(r.flds)) : { sfld: r.sfld, csum: r.csum };
      await db.run(
        'INSERT INTO main.notes (id, guid, mid, mod, usn, tags, flds, sfld, csum, flags, data) VALUES (?, ?, ?, ?, -1, ?, ?, ?, ?, ?, ?)',
        id, r.guid, mid, r.mod, tags, r.flds, sfld, csum, r.flags, r.data,
      );
    }
    // A note updated from the package takes its fields and tags, stamped now, as Anki's import does.
    for (const u of updating) {
      const { sfld, csum } = await sortFields(u.mid, u.flds);
      const tags = await canonicalTags(db, u.tags.split(' ').filter(Boolean), true);
      await db.run('UPDATE main.notes SET flds = ?, sfld = ?, csum = ?, tags = ?, mod = ?, usn = -1 WHERE id = ?', u.flds, sfld, csum, tags, nowSecs, u.id);
    }
    const clock = async (schema: string) => ankiToday(ctx.now, ctx.dayStartsAtHour, n((await db.first<{ crt: number }>(`SELECT crt FROM ${schema}.col`))!.crt), await creationOffset(db, schema))!;
    const shift = (await clock('main')) - (await clock('pkg'));
    const takeCardId = idTaker(new Set((await all<{ id: number }>('SELECT id FROM main.cards')).map((r) => n(r.id))), 0);
    const cardMap = new Map<number, number>();
    for (const c of pkgCards) {
      const id = takeCardId(n(c.id));
      cardMap.set(n(c.id), id);
      // A card a filtered deck borrowed comes home as Anki's Empty sends it (`emptyFilteredDeck`): its
      // own due, and the queue its type puts it in, since a deck built without rescheduling puts new
      // cards in the review queue. Suspended or buried stays so.
      const borrowed = n(c.odid) !== 0;
      const due = borrowed && n(c.odue) !== 0 ? n(c.odue) : n(c.due);
      const type = n(c.type);
      const queue = borrowed && n(c.queue) >= 0 ? queueForType(type, due) : n(c.queue);
      await db.run(
        'INSERT INTO main.cards (id, nid, did, ord, mod, usn, type, queue, due, ivl, factor, reps, lapses, left, odue, odid, flags, data) VALUES (?, ?, ?, ?, ?, -1, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)',
        id, noteMap.get(n(c.nid))!, deckMap.get(homeDeck(c))!, c.ord, c.mod, type, queue,
        dueIsDay(type, queue, due) ? due + shift : due, c.ivl, c.factor, c.reps, c.lapses, c.left, c.flags, c.data,
      );
    }
    const takeRevlogId = idTaker(new Set((await all<{ id: number }>('SELECT id FROM main.revlog')).map((r) => n(r.id))), 0);
    for (const r of pkgRevlog) {
      await db.run(
        'INSERT INTO main.revlog (id, cid, usn, ease, ivl, lastIvl, factor, time, type) VALUES (?, ?, -1, ?, ?, ?, ?, ?, ?)',
        takeRevlogId(n(r.id)), cardMap.get(n(r.cid))!, r.ease, r.ivl, r.lastIvl, r.factor, r.time, r.type,
      );
    }
    await db.run(COL_MODIFIED_SQL.replace('UPDATE col', 'UPDATE main.col'), ctx.now.getTime());
  };
  return { plan, write };
}

/** Whether merging would write anything to the collection. */
export function changesSomething(plan: DeckPackagePlan): boolean {
  return plan.newNotes + plan.updated + plan.cardsForNotesHere + plan.updatedNoteTypes.length > 0;
}

/** What merging the package at `pkgPath` would add, without writing anything. */
export function planDeckPackage(db: SyncDb, pkgPath: string, ctx: { now: Date; dayStartsAtHour: number }, renames: ReadonlyMap<string, string> = new Map()): Promise<DeckPackagePlan> {
  return withPackage(db, pkgPath, async () => (await prepare(db, ctx, renames)).plan);
}

/**
 * Merges the package at `pkgPath` into the collection, in one transaction, and returns what it
 * added (worked out again here, since the collection can change between a preview and this).
 */
export function mergeDeckPackage(db: SyncDb, pkgPath: string, ctx: { now: Date; dayStartsAtHour: number }, renames: ReadonlyMap<string, string> = new Map()): Promise<DeckPackagePlan> {
  return withPackage(db, pkgPath, async () => {
    let plan!: DeckPackagePlan;
    await db.transaction(async () => {
      const work = await prepare(db, ctx, renames);
      if (changesSomething(work.plan)) await work.write();
      plan = work.plan;
    });
    return plan;
  });
}

export interface PackageMediaFile {
  /** Its entry in the package ("0", "1"...). */
  index: number;
  name: string;
  /** SHA-1 as hex, from the package's media list. */
  sha1?: string;
}

/**
 * Which of a package's media files to add, and under what name, as Anki's import decides: one not
 * here is added; one here with the same content is already in place; one here under the same name
 * with different content comes in renamed, its SHA-1 after the name (`flag-0b7b…97d3.svg`), and the
 * notes that come with the package are pointed at the new name (`renameMediaRefs`), so both files
 * are kept and each note shows its own. A file with no SHA-1 in the package's media list can't be
 * named that way, so the one here is kept, and named in `kept` for the screen to say so.
 */
export function packageMediaPlan(files: PackageMediaFile[], here: (name: string) => string | null | undefined): { add: (PackageMediaFile & { as: string })[]; renames: Map<string, string>; kept: string[] } {
  const add: (PackageMediaFile & { as: string })[] = [];
  const renames = new Map<string, string>();
  const kept: string[] = [];
  for (const f of files) {
    if (!f.name || f.name.includes('/') || f.name === '.' || f.name === '..') continue;
    const existing = here(f.name);
    if (existing === undefined) { add.push({ ...f, as: f.name }); continue; }
    if (existing === f.sha1) continue;
    if (!f.sha1) { kept.push(f.name); continue; }
    const as = nameWithHash(f.name, f.sha1);
    renames.set(f.name, as);
    // Already here from an earlier import of the same file: in place, and only the notes need the new name.
    if (here(as) !== f.sha1) add.push({ ...f, as });
  }
  return { add, renames, kept };
}

/** `flag.svg` with its content's SHA-1 as Anki names a clashing import: `flag-<sha1>.svg`. */
export function nameWithHash(name: string, sha1: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? `${name.slice(0, dot)}-${sha1}${name.slice(dot)}` : `${name}-${sha1}`;
}

/**
 * A field with each media file `renames` names pointed at its new name, where Anki's import points it
 * (rslib text.rs, HTML_MEDIA_TAGS and the [sound:] tag): `[sound:…]`, and the `src` or `data` of an img,
 * audio, video, source or object tag, quoted either way or not at all. A name anywhere else (a link, plain
 * text) is left as it is, as Anki leaves it. make-apkg-update.py records what Anki does with each form.
 */
export function renameMediaRefs(field: string, renames: ReadonlyMap<string, string>): string {
  if (!renames.size || !field) return field;
  return field
    .replace(MEDIA_TAG, (tag: string, start: string, dq?: string, dqEnd?: string, sq?: string, sqEnd?: string, bare?: string, bareEnd?: string) => {
      const name = dq ?? sq ?? bare!;
      const to = renames.get(name);
      if (!to) return tag;
      return dq !== undefined ? `${start}"${to}${dqEnd}` : sq !== undefined ? `${start}'${to}${sqEnd}` : `${start}${to}${bareEnd}`;
    })
    .replace(SOUND_TAG, (tag: string, name: string) => (renames.has(name) ? `[sound:${renames.get(name)}]` : tag));
}

/** The media files a field names, where Anki looks for them (`renameMediaRefs`): what a deck package of it has to carry. */
export function mediaNamesIn(field: string): string[] {
  const names: string[] = [];
  for (const m of field.matchAll(MEDIA_TAG)) names.push(m[2] ?? m[4] ?? m[6]);
  for (const m of field.matchAll(SOUND_TAG)) names.push(m[1]);
  return names;
}

// Anki's HTML_MEDIA_TAGS: the tag, anything up to a `src=` or `data=` (skipping quoted values), then the name
// double-quoted, single-quoted or bare (ended by a space or the `>`). Captured: what comes before the name, then
// for each form the name and what follows it to the tag's end.
const MEDIA_TAG = /(<\b(?:img|audio|video|object|source)\b(?:[^>"']|"[^"]*?"|'[^']*?')*?\b(?:src|data)\b=)(?:"([^"]+?)("[^>]*>)|'([^']+?)('[^>]*>)|([^ >]+?)( [^>]*>|>))/gi;
const SOUND_TAG = /\[sound:(.+?)\]/gs;

const count = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
const list = (items: string[]) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
const quoted = (items: string[]) => list(items.map((i) => `"${i}"`));
/** A renamed file as the screen shows it: the hash cut short (`flag-0b7bce35….svg`). */
const shortName = (name: string) => name.replace(/-([0-9a-f]{8})[0-9a-f]{32}(\.[^.]*)?$/, '-$1…$2');

/** What the preview (`done` false) and the log (`done` true) say about notes already here: updated, left because they're newer here, and left as they're the same. */
function notesHere(plan: DeckPackagePlan, done: boolean): string[] {
  const out: string[] = [];
  const one = (k: number) => k === 1;
  if (plan.updated) {
    out.push(`${done ? 'Updated' : 'Updates'} ${count(plan.updated, 'note', 'notes')} changed in the package since you got ${one(plan.updated) ? 'it' : 'them'}: ${one(plan.updated) ? 'its' : 'their'} fields and tags. Your study history ${done ? "wasn't changed" : 'stays'}.`);
  }
  if (plan.newerHere) {
    out.push(`${count(plan.newerHere, 'note was', 'notes were')} changed here more recently and ${done ? 'stayed' : 'stay'} as ${one(plan.newerHere) ? (done ? 'it was' : 'it is') : (done ? 'they were' : 'they are')}.`);
  }
  if (plan.alreadyHere) {
    out.push(done
      ? `${count(plan.alreadyHere, 'note was', 'notes were')} already here and ${one(plan.alreadyHere) ? "wasn't" : "weren't"} changed.`
      : `${count(plan.alreadyHere, 'note is', 'notes are')} already here and stay${one(plan.alreadyHere) ? 's' : ''} as ${one(plan.alreadyHere) ? 'it is' : 'they are'}.`);
  }
  return out;
}

/** The note types and cards an import changes besides notes, and the notes it can't update. */
function besides(plan: DeckPackagePlan, done: boolean): string[] {
  const out: string[] = [];
  if (plan.cardsForNotesHere) out.push(`${done ? 'Added' : 'Adds'} ${count(plan.cardsForNotesHere, 'card', 'cards')} to notes already here.`);
  if (plan.updatedNoteTypes.length) {
    out.push(`${done ? 'Updated' : 'Updates'} the card layout of the note ${plan.updatedNoteTypes.length === 1 ? 'type' : 'types'} ${quoted(plan.updatedNoteTypes)}.`);
  }
  if (plan.conflicting) {
    const not = plan.conflicting === 1 ? (done ? "note wasn't" : "note isn't") : (done ? "notes weren't" : "notes aren't");
    out.push(`${plan.conflicting} ${not} updated because ${plan.conflicting === 1 ? 'its' : 'their'} note type here differs from the package's.`);
  }
  return out;
}

/** The preview's message: what importing the package adds, and what it leaves as it is. */
export function deckPackagePreviewText(plan: DeckPackagePlan, media: number, renamed: string[] = []): string {
  const reviews = plan.reviews ? count(plan.reviews, 'past review', 'past reviews') : 'no past reviews';
  const paras = [
    plan.newNotes ? `Adds ${count(plan.newNotes, 'new note', 'new notes')} (${count(plan.cards, 'card', 'cards')}, ${reviews}) to ${list(plan.decks)}.` : 'No new notes.',
  ];
  const here = notesHere(plan, false);
  if (here.length) paras.push(here.join(' '));
  const more = [
    ...besides(plan, false),
    plan.newDecks.length ? `${plan.newDecks.length === 1 ? 'New deck' : 'New decks'}: ${list(plan.newDecks)}.` : '',
    plan.newNoteTypes.length ? `${plan.newNoteTypes.length === 1 ? 'New note type' : 'New note types'}: ${list(plan.newNoteTypes)}.` : '',
  ].filter(Boolean);
  if (more.length) paras.push(more.join(' '));
  const files = [
    media ? `Also adds ${count(media, 'image or sound', 'images and sounds')}.` : '',
    renamed.length ? `${count(renamed.length, 'has', 'have')} the same name as a different file here, so ${renamed.length === 1 ? 'it comes' : 'they come'} in as ${shortName(renamed[0])}${renamed.length > 1 ? ` and similar` : ''}.` : '',
  ].filter(Boolean);
  if (files.length) paras.push(files.join(' '));
  return paras.join('\n\n');
}

/** The log's lines after an import: what it changed, and any media file it renamed or kept. */
export function deckPackageResultLines(name: string, plan: DeckPackagePlan, media: number, kept: string[], renamed: string[] = []): string[] {
  const lines: string[] = [];
  if (!changesSomething(plan) && !media) {
    lines.push(plan.alreadyHere && !plan.newerHere && !plan.conflicting
      ? `${name} has nothing new: ${plan.alreadyHere === 1 ? 'its note is' : `all ${plan.alreadyHere} notes are`} already here. Nothing was changed.`
      : plan.alreadyHere || plan.newerHere || plan.conflicting
        ? `${name} has nothing new for this collection. Nothing was changed.`
        : `${name} has no notes in it. Nothing was changed.`);
    if (plan.newerHere || plan.conflicting) lines.push([...notesHere({ ...plan, alreadyHere: 0 }, true), ...besides(plan, true)].join(' '));
  } else {
    lines.push(plan.newNotes || media
      ? `Imported ${name}: ${count(plan.newNotes, 'note', 'notes')}, ${count(plan.cards, 'card', 'cards')}, ${count(plan.reviews, 'past review', 'past reviews')}, ${count(media, 'image or sound', 'images and sounds')}.`
      : `Imported ${name}.`);
    const rest = [...notesHere(plan, true), ...besides(plan, true)];
    if (rest.length) lines.push(rest.join(' '));
  }
  if (renamed.length) {
    lines.push(`${count(renamed.length, 'image or sound', 'images and sounds')} in it had the same name as a different file here, so ${renamed.length === 1 ? 'it was' : 'they were'} added under a new name (e.g. ${renamed[0]}).`);
  }
  if (kept.length) {
    lines.push(`${count(kept.length, 'image or sound', 'images and sounds')} in it ${kept.length === 1 ? 'has' : 'have'} the same name as a different file here (e.g. ${kept[0]}), so Franki kept its own.`);
  }
  return lines;
}
