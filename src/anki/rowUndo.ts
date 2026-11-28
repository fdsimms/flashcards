import { hasUnicase, type SqlValue, type SyncDb } from './sync/collectionSync';
import { COL_MODIFIED_SQL } from './writeback';

/**
 * Undo and Redo for a change in the kept collection, by its rows (src/anki/changeUndo.ts): every row
 * the change could touch is read before it and after it, and Undo puts the rows from before back
 * exactly, mod and usn included, deleting a row that wasn't there (a card an edit added, a grave a
 * delete wrote), as Anki's own undo does (rslib's undo of a note, card or deck change restores the
 * stored row and removes the grave it added). Redo puts the rows from after back the same way.
 *
 * Either one runs only while the rows are still exactly as the other left them (`swapAnkiRows`). A sync
 * gives every row it sends the server's usn, so a change that has been synced is refused, as answer
 * undo is (`undoAnkiAnswer`); so is one whose rows something else changed since (a later answer to
 * the card), until that's undone first.
 */

/** The tables a change is recorded in, with the columns that make a row's key. */
const TABLES = {
  notes: ['id'],
  cards: ['id'],
  decks: ['id'],
  graves: ['oid', 'type'],
  config: ['KEY'],
  tags: ['tag'],
  revlog: ['id'],
  deck_config: ['id'],
} as const;
export type AnkiUndoTable = keyof typeof TABLES;

type Key = SqlValue[];
type Row = Record<string, SqlValue>;

/** Which rows of each table a change can touch. A grave is [oid, type]: 0 a card, 1 a note, 2 a deck. */
export type AnkiRowKeys = { [T in AnkiUndoTable]?: Key[] };

/** Rows as they were at one moment: for each table, each key with its row, or null where there was none. */
export type AnkiRows = { [T in AnkiUndoTable]?: { key: Key; row: Row | null }[] };

export const GRAVE_TYPE = { card: 0, note: 1, deck: 2 } as const;

const where = (t: AnkiUndoTable) => TABLES[t].map((c) => `${c} = ?`).join(' AND ');

async function readRow(db: SyncDb, t: AnkiUndoTable, key: Key): Promise<Row | null> {
  return db.first<Row>(`SELECT * FROM ${t} WHERE ${where(t)}`, ...key);
}

const keyId = (key: Key) => JSON.stringify(key.map((v) => String(v)));
const CHUNK = 400;

/**
 * The rows of `keys` in table `t`, by key. Read in batches (a deck's thousands of cards), except the
 * tags, which compare under Anki's collation and are few.
 */
async function readRows(db: SyncDb, t: AnkiUndoTable, keys: Key[]): Promise<Map<string, Row>> {
  const out = new Map<string, Row>();
  if (t === 'tags') {
    for (const key of keys) { const r = await readRow(db, t, key); if (r) out.set(keyId(key), r); }
    return out;
  }
  // A grave's key is (oid, type): batched by type.
  const groups = new Map<string, { fixed: SqlValue[]; ids: SqlValue[] }>();
  for (const key of keys) {
    const fixed = key.slice(1);
    const g = groups.get(keyId(fixed)) ?? groups.set(keyId(fixed), { fixed, ids: [] }).get(keyId(fixed))!;
    g.ids.push(key[0]);
  }
  const [first, ...rest] = TABLES[t];
  for (const { fixed, ids } of groups.values()) {
    for (let i = 0; i < ids.length; i += CHUNK) {
      const part = ids.slice(i, i + CHUNK);
      const sql = `SELECT * FROM ${t} WHERE ${first} IN (${part.map(() => '?').join(', ')})${rest.map((c) => ` AND ${c} = ?`).join('')}`;
      for (const r of await db.all<Row>(sql, ...part, ...fixed)) out.set(keyId([r[first], ...rest.map((c) => r[c])]), r);
    }
  }
  return out;
}

/** The rows `keys` names, as they are now. */
export async function captureRows(db: SyncDb, keys: AnkiRowKeys): Promise<AnkiRows> {
  const out: AnkiRows = {};
  for (const t of Object.keys(keys) as AnkiUndoTable[]) {
    const unique = new Map((keys[t] ?? []).map((k) => [keyId(k), k]));
    const rows = await readRows(db, t, [...unique.values()]);
    out[t] = [...unique.entries()].map(([id, key]) => ({ key, row: rows.get(id) ?? null }));
  }
  return out;
}

/** The keys a capture holds. */
export function keysIn(rows: AnkiRows): AnkiRowKeys {
  const out: AnkiRowKeys = {};
  for (const t of Object.keys(rows) as AnkiUndoTable[]) out[t] = (rows[t] ?? []).map((e) => e.key);
  return out;
}

/** The keys of two captures together: what a change touched that only the capture after it could name. */
export function keysOf(...captures: AnkiRowKeys[]): AnkiRowKeys {
  const out: AnkiRowKeys = {};
  for (const c of captures) {
    for (const t of Object.keys(c) as AnkiUndoTable[]) out[t] = [...(out[t] ?? []), ...(c[t] ?? [])];
  }
  return out;
}

function sameValue(a: SqlValue | undefined, b: SqlValue | undefined): boolean {
  if (a instanceof Uint8Array || b instanceof Uint8Array) {
    if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array) || a.length !== b.length) return false;
    return a.every((x, i) => x === b[i]);
  }
  // SQLite hands integers back as numbers or bigints depending on the driver; compare by value.
  return a === b || (a != null && b != null && String(a) === String(b));
}

function sameRow(a: Row | null, b: Row | null): boolean {
  if (!a || !b) return a === b;
  const cols = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const c of cols) if (!sameValue(a[c], b[c])) return false;
  return true;
}

/** Whether two captures of the same keys hold the same rows. */
export function sameRows(a: AnkiRows, b: AnkiRows): boolean {
  for (const t of new Set([...Object.keys(a), ...Object.keys(b)]) as Set<AnkiUndoTable>) {
    const x = a[t] ?? [];
    const y = new Map((b[t] ?? []).map((e) => [keyId(e.key), e.row]));
    if (x.length !== y.size) return false;
    for (const e of x) {
      const id = keyId(e.key);
      if (!y.has(id) || !sameRow(e.row, y.get(id)!)) return false;
    }
  }
  return true;
}

/**
 * The two captures with only the rows that differ between them, for a change read broadly (every card a
 * filtered deck's search could gather): a row it didn't change needs nothing put back, and a later
 * change to it (an answer) mustn't stand in the way of Undo.
 */
export function changedOnly(before: AnkiRows, after: AnkiRows): { before: AnkiRows; after: AnkiRows } {
  const was = new Map<string, Row | null>();
  for (const t of Object.keys(before) as AnkiUndoTable[]) for (const e of before[t] ?? []) was.set(`${t}:${keyId(e.key)}`, e.row);
  const b: AnkiRows = {};
  const a: AnkiRows = {};
  for (const t of Object.keys(after) as AnkiUndoTable[]) {
    for (const e of after[t] ?? []) {
      const prior = was.get(`${t}:${keyId(e.key)}`) ?? null;
      if (sameRow(prior, e.row)) continue;
      (b[t] ??= []).push({ key: e.key, row: prior });
      (a[t] ??= []).push(e);
    }
  }
  return { before: b, after: a };
}

/**
 * Whether every row the change wrote carries usn -1, as a write of Franki's leaves it: one with the
 * server's usn means a sync ran between the two captures and sent it, so the change can't be taken
 * back without the server's copy disagreeing.
 */
export function writtenLocally(before: AnkiRows, after: AnkiRows): boolean {
  const prior = new Map<string, Row | null>();
  for (const t of Object.keys(before) as AnkiUndoTable[]) for (const e of before[t] ?? []) prior.set(`${t}:${keyId(e.key)}`, e.row);
  for (const t of Object.keys(after) as AnkiUndoTable[]) {
    for (const e of after[t] ?? []) {
      const was = prior.get(`${t}:${keyId(e.key)}`) ?? null;
      if (e.row && !sameRow(was, e.row) && Number(e.row.usn) !== -1) return false;
    }
  }
  return true;
}

/**
 * Puts `put` in place of `expected`, in one transaction, and stamps the collection modified so a sync
 * sees it. Refused (false, nothing changed) unless every row is exactly as `expected` has it.
 * Undo is `swapAnkiRows(db, after, before)`; Redo is `swapAnkiRows(db, before, after)`.
 */
export async function swapAnkiRows(db: SyncDb, expected: AnkiRows, put: AnkiRows, now: Date): Promise<boolean> {
  let done = false;
  await db.transaction(async () => {
    if (!sameRows(await captureRows(db, keysIn(expected)), expected)) return;
    // Deletes first, so a grave and the row it stands for are never both there.
    for (const t of Object.keys(put) as AnkiUndoTable[]) {
      for (const e of put[t] ?? []) if (!e.row) await db.run(`DELETE FROM ${t} WHERE ${where(t)}`, ...e.key);
    }
    for (const t of Object.keys(put) as AnkiUndoTable[]) {
      for (const e of put[t] ?? []) {
        if (!e.row) continue;
        const cols = Object.keys(e.row);
        await db.run(`INSERT OR REPLACE INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => e.row![c]));
      }
    }
    await db.run(COL_MODIFIED_SQL, now.getTime());
    done = true;
  });
  return done;
}

/**
 * The rows saving or deleting the notes `nids` can touch: the notes, their cards, the graves a delete
 * writes, the new-card position an added card takes, and `tags` (every tag the notes have before and
 * after, which an edit may register). Cards an edit adds are named by the capture after it.
 */
export async function noteRowKeys(db: SyncDb, nids: number[], tags: string[] = []): Promise<AnkiRowKeys> {
  const cards: Key[] = [];
  for (const nid of nids) for (const c of await db.all<{ id: number }>('SELECT id FROM cards WHERE nid = ?', nid)) cards.push([Number(c.id)]);
  return {
    notes: nids.map((n) => [n]),
    cards,
    graves: [...nids.map((n): Key => [n, GRAVE_TYPE.note]), ...cards.map((c): Key => [c[0], GRAVE_TYPE.card])],
    config: [['nextPos']],
    // Only with Anki's collation, which reading the tag list needs; without it an edit registers none (`canonicalTags`).
    ...((await hasUnicase(db)) ? { tags: [...new Set(tags)].map((t): Key => [t]) } : {}),
  };
}

/**
 * The rows deleting the deck `native` (Anki's name, parts joined by \x1f) and its subdecks can touch:
 * the decks, every card in them or studied in them, those cards' notes, the graves, and each deck's
 * own config values (`_deck_<id>_...`). Null when the collection has no such deck.
 */
export async function deckRowKeys(db: SyncDb, native: string): Promise<AnkiRowKeys | null> {
  const all = await db.all<{ id: number; name: string }>('SELECT id, name FROM decks NOT INDEXED');
  const decks = all.filter((d) => d.name === native || d.name.startsWith(`${native}\x1f`)).map((d) => Number(d.id));
  if (!decks.length) return null;
  const marks = decks.map(() => '?').join(', ');
  const cards = await db.all<{ id: number; nid: number }>(`SELECT id, nid FROM cards WHERE did IN (${marks}) OR odid IN (${marks})`, ...decks, ...decks);
  const nids = [...new Set(cards.map((c) => Number(c.nid)))];
  const config = (await db.all<{ key: string }>('SELECT KEY AS key FROM config'))
    .map((r) => r.key).filter((k) => decks.some((d) => k.startsWith(`_deck_${d}_`)));
  return {
    decks: decks.map((d) => [d]),
    cards: cards.map((c) => [Number(c.id)]),
    notes: nids.map((n) => [n]),
    graves: [
      ...cards.map((c): Key => [Number(c.id), GRAVE_TYPE.card]),
      ...nids.map((n): Key => [n, GRAVE_TYPE.note]),
      ...decks.map((d): Key => [d, GRAVE_TYPE.deck]),
    ],
    config: config.map((k) => [k]),
  };
}
