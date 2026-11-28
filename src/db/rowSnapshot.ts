/**
 * Franki's own rows for Undo and Redo (src/anki/changeUndo.ts), read and put back exactly as stored,
 * ids included: a deleted note's review history comes back as the same rows, not as new answers.
 * The SQL is here, apart from the expo-sqlite repo, so tests run it against real SQLite.
 */

/** The tables a change is recorded in. */
export type FrankiTable = 'notes' | 'cards' | 'reviews' | 'form_practice' | 'confused_pairs' | 'deck_params' | 'deck_settings' | 'settings';

/**
 * Which rows: those of the notes `noteIds`, of the decks `decks` (each by its exact name) and the settings
 * `settingKeys` (the `settings` table's keys, e.g. `collection_settings`), in `tables`.
 */
export interface RowScope {
  noteIds?: string[];
  decks?: string[];
  settingKeys?: string[];
  tables: FrankiTable[];
}

/** The scope's rows at one moment, by table. */
export type RowSnapshot = { [T in FrankiTable]?: Record<string, unknown>[] };

/** Every row a change of notes can touch: the notes, their cards, review history, practice and links. */
export const NOTE_TABLES: FrankiTable[] = ['notes', 'cards', 'reviews', 'form_practice', 'confused_pairs'];
/** Every row Franki keeps for a deck by name. */
export const DECK_TABLES: FrankiTable[] = ['deck_params', 'deck_settings'];

/** The order rows are deleted in: a review is found through its card, so it goes before the card. */
const DELETE_ORDER: FrankiTable[] = ['reviews', 'form_practice', 'confused_pairs', 'cards', 'notes', 'deck_params', 'deck_settings', 'settings'];

const CHUNK = 400;
function chunks<T>(list: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += CHUNK) out.push(list.slice(i, i + CHUNK));
  return out;
}

/** The WHERE of a table's rows for some notes or decks (`ids`), and its parameters. */
function whereOf(table: FrankiTable, ids: string[]): { sql: string; params: string[] } {
  const marks = ids.map(() => '?').join(', ');
  switch (table) {
    case 'notes': return { sql: `id IN (${marks})`, params: ids };
    case 'cards':
    case 'form_practice': return { sql: `note_id IN (${marks})`, params: ids };
    case 'reviews': return { sql: `card_id IN (SELECT id FROM cards WHERE note_id IN (${marks}))`, params: ids };
    case 'confused_pairs': return { sql: `note_a IN (${marks}) OR note_b IN (${marks})`, params: [...ids, ...ids] };
    case 'deck_params':
    case 'deck_settings': return { sql: `deck IN (${marks})`, params: ids };
    case 'settings': return { sql: `key IN (${marks})`, params: ids };
  }
}

const idsFor = (table: FrankiTable, scope: RowScope) =>
  (table === 'settings' ? scope.settingKeys ?? [] : DECK_TABLES.includes(table) ? scope.decks ?? [] : scope.noteIds ?? []);

/**
 * Whose row it is, for `changedOnly`: the note a card is of, the deck of a deck's settings, a setting's
 * key. Rows are the SQLite repo's (`note_id`) or the memory repo's (`noteId`).
 */
function ownerOf(table: FrankiTable, r: Record<string, unknown>): string | undefined {
  switch (table) {
    case 'notes': return String(r.id);
    case 'cards': return String(r.note_id ?? r.noteId);
    case 'deck_params':
    case 'deck_settings': return String(r.deck);
    case 'settings': return String(r.key);
    default: return undefined;
  }
}

/**
 * The scope narrowed to the notes, decks and settings whose rows differ between the two snapshots, and
 * the snapshots narrowed to it, for a change read broadly (src/anki/changeUndo.ts). Only for the tables
 * a row's owner can be read from (`ownerOf`): notes, cards, the deck tables and settings.
 */
export function changedOnly(scope: RowScope, before: RowSnapshot, after: RowSnapshot): { scope: RowScope; before: RowSnapshot; after: RowSnapshot } {
  const changed = new Set<string>();
  for (const table of scope.tables) {
    const group = (rows: Record<string, unknown>[] = []) => {
      const out = new Map<string, string[]>();
      for (const r of rows) {
        const o = ownerOf(table, r);
        if (o === undefined) throw new Error(`changedOnly can't narrow ${table}`);
        (out.get(o) ?? out.set(o, []).get(o)!).push(stable(r));
      }
      return out;
    };
    const b = group(before[table]);
    const a = group(after[table]);
    for (const o of new Set([...b.keys(), ...a.keys()])) {
      const x = (b.get(o) ?? []).sort();
      const y = (a.get(o) ?? []).sort();
      if (x.length !== y.length || x.some((v, i) => v !== y[i])) changed.add(`${table === 'settings' ? 's' : DECK_TABLES.includes(table) ? 'd' : 'n'}:${o}`);
    }
  }
  const keep = (prefix: string, ids?: string[]) => ids?.filter((id) => changed.has(`${prefix}:${id}`));
  const narrowed: RowScope = { tables: scope.tables, noteIds: keep('n', scope.noteIds), decks: keep('d', scope.decks), settingKeys: keep('s', scope.settingKeys) };
  const pick = (snap: RowSnapshot): RowSnapshot => Object.fromEntries(scope.tables.map((t) => {
    const prefix = t === 'settings' ? 's' : DECK_TABLES.includes(t) ? 'd' : 'n';
    return [t, (snap[t] ?? []).filter((r) => changed.has(`${prefix}:${ownerOf(t, r)}`))];
  }));
  return { scope: narrowed, before: pick(before), after: pick(after) };
}

/** What the repo hands these functions: a read and a write on its connection. */
export interface RowDb {
  all(sql: string, params: unknown[]): Promise<Record<string, unknown>[]>;
  run(sql: string, params: unknown[]): Promise<void>;
}

/** The scope's rows as they are now. */
export async function readRows(db: RowDb, scope: RowScope): Promise<RowSnapshot> {
  const out: RowSnapshot = {};
  for (const table of scope.tables) {
    const rows: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    for (const ids of chunks(idsFor(table, scope))) {
      const w = whereOf(table, ids);
      for (const r of await db.all(`SELECT * FROM ${table} WHERE ${w.sql}`, w.params)) {
        // A link between two notes of the scope comes up in two chunks.
        const key = JSON.stringify(r);
        if (!seen.has(key)) { seen.add(key); rows.push({ ...r }); }
      }
    }
    out[table] = rows;
  }
  return out;
}

/** Replaces the scope's rows with `rows`. The caller runs it in a transaction. */
export async function writeRows(db: RowDb, scope: RowScope, rows: RowSnapshot): Promise<void> {
  for (const table of DELETE_ORDER.filter((t) => scope.tables.includes(t))) {
    for (const ids of chunks(idsFor(table, scope))) {
      const w = whereOf(table, ids);
      await db.run(`DELETE FROM ${table} WHERE ${w.sql}`, w.params);
    }
  }
  for (const table of scope.tables) {
    for (const r of rows[table] ?? []) {
      const cols = Object.keys(r);
      await db.run(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => r[c]));
    }
  }
}

/** JSON with every object's keys sorted, so two equal rows read the same whatever order they were built in. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

/** Whether two snapshots of one scope hold the same rows, in any order. */
export function sameSnapshot(a: RowSnapshot, b: RowSnapshot): boolean {
  const canon = (rows: Record<string, unknown>[] = []) => rows.map(stable).sort();
  for (const t of new Set([...Object.keys(a), ...Object.keys(b)]) as Set<FrankiTable>) {
    const x = canon(a[t]);
    const y = canon(b[t]);
    if (x.length !== y.length || x.some((v, i) => v !== y[i])) return false;
  }
  return true;
}
