/**
 * Franki's own rows for Undo and Redo (src/anki/changeUndo.ts), read and put back exactly as stored,
 * ids included: a deleted note's review history comes back as the same rows, not as new answers.
 * The SQL is here, apart from the expo-sqlite repo, so tests run it against real SQLite.
 */

/** The tables a change is recorded in. */
export type FrankiTable = 'notes' | 'cards' | 'reviews' | 'form_practice' | 'confused_pairs' | 'deck_params' | 'deck_settings';

/** Which rows: those of the notes `noteIds` and of the decks `decks` (each by its exact name), in `tables`. */
export interface RowScope {
  noteIds?: string[];
  decks?: string[];
  tables: FrankiTable[];
}

/** The scope's rows at one moment, by table. */
export type RowSnapshot = { [T in FrankiTable]?: Record<string, unknown>[] };

/** Every row a change of notes can touch: the notes, their cards, review history, practice and links. */
export const NOTE_TABLES: FrankiTable[] = ['notes', 'cards', 'reviews', 'form_practice', 'confused_pairs'];
/** Every row Franki keeps for a deck by name. */
export const DECK_TABLES: FrankiTable[] = ['deck_params', 'deck_settings'];

/** The order rows are deleted in: a review is found through its card, so it goes before the card. */
const DELETE_ORDER: FrankiTable[] = ['reviews', 'form_practice', 'confused_pairs', 'cards', 'notes', 'deck_params', 'deck_settings'];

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
  }
}

const idsFor = (table: FrankiTable, scope: RowScope) => (DECK_TABLES.includes(table) ? scope.decks ?? [] : scope.noteIds ?? []);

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
