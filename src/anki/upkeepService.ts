import { replaceInFields, replaceInTags, type FieldChange, type FindReplace } from '../core/findReplace';
import { removeFromTags, renameInTags, renameProblem, tagCounts } from '../core/tagMatcher';
import type { Card, Note } from '../core/types';
import { ankiNoteIds } from './browseActionService';
import { recorded } from './changeUndo';
import { findDuplicates } from './duplicates';
import { saveEditedNotes, type NoteStore } from './noteService';
import { noteRowKeys, type AnkiRowKeys } from './rowUndo';
import { setAnkiNoteTags } from './bulkWrites';
import type { SyncDb } from './sync/collectionSync';
import { clearUnusedAnkiTags, removeAnkiTags, renameAnkiTag, TagRefused, unusedAnkiTags } from './tagWrites';

/**
 * Browse's upkeep tools (#449): Find and Replace on the notes Browse shows or picks, Find Duplicates, and
 * the Tags page's rename, delete and clear unused. Each works out what it would change from Franki's copy
 * first (the preview), then writes the kept collection as Anki does (noteService's `saveEditedNotes`,
 * bulkWrites' `setAnkiNoteTags`, tagWrites.ts) and Franki's copy. A screen calls the recorded versions, so
 * each joins Undo.
 */

/** Where Find and Replace looks: every field, one field (by name, in whatever note type has it), or the tags. */
export type FindTarget = { kind: 'fields'; field?: string } | { kind: 'tags' };

export interface FindPreview {
  /** Notes that matched, what Anki reports. */
  matched: number;
  /** Each note that would change, with its changes. */
  notes: { note: Note; fields?: FieldChange[]; tags?: { before: string[]; after: string[] } }[];
}

async function notesNamed(store: NoteStore, noteIds: string[]): Promise<Note[]> {
  const all = new Map((await store.listNotes()).map((n) => [n.id, n]));
  return noteIds.map((id) => all.get(id)).filter((n): n is Note => !!n);
}

/** What Find and Replace would change in these notes. Throws `FindProblem` for a search it can't run. */
export async function previewFindReplace(store: NoteStore, noteIds: string[], o: FindReplace, target: FindTarget): Promise<FindPreview> {
  const notes = await notesNamed(store, noteIds);
  if (target.kind === 'tags') {
    const r = replaceInTags(notes, o);
    return { matched: r.matched, notes: r.changed.map((c) => ({ note: c.note, tags: { before: c.note.tags, after: c.tags } })) };
  }
  const r = replaceInFields(notes, o, target.field);
  return { matched: r.matched, notes: r.changed.map((c) => ({ note: c.note, fields: c.changes })) };
}

/** Cards of these notes, by note. */
function cardsByNote(cards: Card[], ids: Set<string>): Card[] {
  return cards.filter((c) => ids.has(c.noteId));
}

/**
 * Makes Find and Replace's changes. How many notes changed, and any it left alone with the reason (a note
 * the replacement would leave with no card).
 */
export async function applyFindReplace(store: NoteStore, noteIds: string[], o: FindReplace, target: FindTarget, now: Date = new Date()): Promise<{ changed: number; refused: { note: Note; reason: string }[] }> {
  const notes = await notesNamed(store, noteIds);
  if (target.kind === 'fields') {
    const r = replaceInFields(notes, o, target.field);
    const out = await saveEditedNotes(store, r.changed.map((c) => ({ note: c.note, fields: c.fields })), now);
    return { changed: out.saved.length, refused: out.refused };
  }
  const r = replaceInTags(notes, o);
  if (!r.changed.length) return { changed: 0, refused: [] };
  await writeTags(store, r.changed.map((c) => ({ ...c.note, tags: c.tags })), now);
  return { changed: r.changed.length, refused: [] };
}

/** New tags for notes, in the kept collection (as Anki's tag Find and Replace writes them: canonical order, registered) and Franki's copy. */
async function writeTags(store: NoteStore, notes: Note[], now: Date): Promise<void> {
  const ids = new Set(notes.map((n) => n.id));
  const cards = cardsByNote(await store.listCards(), ids);
  if (await store.keptCollection()) {
    const nids = await ankiNoteIds(store, cards);
    const tagsOf = new Map(notes.filter((n) => nids.has(n.id)).map((n) => [nids.get(n.id)!, n.tags]));
    if (tagsOf.size) await store.lockAnki(() => store.withSyncConnection((db) => setAnkiNoteTags(db, tagsOf, now)));
  }
  await store.upsertNotesAndCards(notes, cards);
}

/** The notes whose field `field` another note's has too (Browse's search, `noteIds`), grouped as Anki's Find Duplicates groups them. */
export async function duplicatesIn(store: NoteStore, noteIds: string[], field: string): Promise<{ value: string; notes: Note[] }[]> {
  return findDuplicates(await notesNamed(store, noteIds), field);
}

/** Every tag in use with how many notes have it, and the tags on the collection's list that no note has (what Clear unused tags removes). */
export async function loadTags(store: NoteStore): Promise<{ counts: { tag: string; notes: number }[]; unused: string[] }> {
  const counts = tagCounts(await store.listNotes());
  const unused = (await store.keptCollection()) ? await store.withSyncConnection(unusedAnkiTags) : [];
  return { counts, unused };
}

/** Franki's copy of the notes `change` gives new tags (undefined: unchanged), cards as they are. */
async function retagFranki(store: NoteStore, change: (tags: string[]) => string[] | undefined): Promise<number> {
  const changed = (await store.listNotes()).map((n) => ({ n, tags: change(n.tags) })).filter((x) => x.tags).map((x) => ({ ...x.n, tags: x.tags! }));
  if (changed.length) await store.upsertNotesAndCards(changed, cardsByNote(await store.listCards(), new Set(changed.map((n) => n.id))));
  return changed.length;
}

/** Renames a tag and its subtags on every note (Anki's Rename). How many notes changed. */
export async function renameTag(store: NoteStore, old: string, next: string, now: Date = new Date()): Promise<number> {
  const problem = renameProblem(next);
  if (problem) throw new TagRefused(problem);
  if (await store.keptCollection()) await store.lockAnki(() => store.withSyncConnection((db) => renameAnkiTag(db, old, next.trim(), now)));
  return retagFranki(store, (tags) => renameInTags(tags, old, next.trim()));
}

/** Takes a tag and its subtags off every note (Anki's Delete). How many notes changed. */
export async function deleteTag(store: NoteStore, tag: string, now: Date = new Date()): Promise<number> {
  if (await store.keptCollection()) await store.lockAnki(() => store.withSyncConnection((db) => removeAnkiTags(db, tag, now)));
  return retagFranki(store, (tags) => removeFromTags(tags, tag));
}

/** Takes the tags no note has off the collection's tag list. How many. */
export async function clearUnusedTags(store: NoteStore, now: Date = new Date()): Promise<number> {
  if (!(await store.keptCollection())) return 0;
  return store.lockAnki(() => store.withSyncConnection((db) => clearUnusedAnkiTags(db, now)));
}

// ---- recorded, for Undo ----

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** Every note whose tags `matches`, and the whole tag list: what a tag change can touch. */
function tagKeys(matches: (tags: string) => boolean) {
  let nids: number[] | undefined;
  return async (db: SyncDb): Promise<AnkiRowKeys> => {
    nids ??= (await db.all<{ id: number; tags: string }>('SELECT id, tags FROM notes')).filter((n) => matches(n.tags)).map((n) => Number(n.id));
    return { notes: nids.map((n) => [n]), tags: (await db.all<{ tag: string }>('SELECT tag FROM tags')).map((r) => [r.tag]) };
  };
}

export async function applyFindReplaceRecorded(store: NoteStore, noteIds: string[], o: FindReplace, target: FindTarget, now: Date = new Date()) {
  const notes = await notesNamed(store, noteIds);
  const cards = cardsByNote(await store.listCards(), new Set(noteIds));
  let nids: number[] | undefined;
  return recorded(store, {
    label: 'Find and Replace',
    franki: { noteIds, tables: ['notes', 'cards'] },
    ankiKeys: async (db) => {
      nids ??= [...(await ankiNoteIds(store, cards)).values()];
      return noteRowKeys(db, nids, [...notes.flatMap((n) => n.tags), ...(target.kind === 'tags' ? [o.replace] : [])]);
    },
    onlyChanged: true,
  }, () => applyFindReplace(store, noteIds, o, target, now), (r) => `Changed ${plural(r.changed, 'note', 'notes')}.`, now);
}

export async function renameTagRecorded(store: NoteStore, old: string, next: string, now: Date = new Date()) {
  const lower = old.toLowerCase();
  const hits = (tags: string) => tags.toLowerCase().split(' ').some((t) => t === lower || t.startsWith(`${lower}::`));
  return recorded(store, {
    label: 'Rename tag',
    franki: { noteIds: (await store.listNotes()).filter((n) => hits(n.tags.join(' '))).map((n) => n.id), tables: ['notes'] },
    ankiKeys: tagKeys(hits),
    onlyChanged: true,
  }, () => renameTag(store, old, next, now), (n) => `Renamed ${old} to ${next.trim()} on ${plural(n, 'note', 'notes')}.`, now);
}

export async function deleteTagRecorded(store: NoteStore, tag: string, now: Date = new Date()) {
  const lower = tag.toLowerCase();
  const hits = (tags: string) => tags.toLowerCase().split(' ').some((t) => t === lower || t.startsWith(`${lower}::`));
  return recorded(store, {
    label: 'Delete tag',
    franki: { noteIds: (await store.listNotes()).filter((n) => hits(n.tags.join(' '))).map((n) => n.id), tables: ['notes'] },
    ankiKeys: tagKeys(hits),
    onlyChanged: true,
  }, () => deleteTag(store, tag, now), (n) => `Took ${tag} off ${plural(n, 'note', 'notes')}.`, now);
}

export async function clearUnusedTagsRecorded(store: NoteStore, now: Date = new Date()) {
  return recorded(store, {
    label: 'Clear unused tags',
    franki: { tables: [] },
    ankiKeys: async (db) => ({ tags: (await db.all<{ tag: string }>('SELECT tag FROM tags')).map((r) => [r.tag]) }),
    onlyChanged: true,
  }, () => clearUnusedTags(store, now), (n) => `Cleared ${plural(n, 'unused tag', 'unused tags')}.`, now);
}
