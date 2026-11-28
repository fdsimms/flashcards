import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { changedOnly, DECK_TABLES, NOTE_TABLES, readRows, sameSnapshot, writeRows, type RowDb } from '../../src/db/rowSnapshot';

/** The tables as sqliteRepo makes them (CREATE TABLE, then the migrations' columns). */
function franki() {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE notes (id TEXT PRIMARY KEY, deck TEXT NOT NULL, model TEXT NOT NULL, fields TEXT NOT NULL, tags TEXT NOT NULL);
    CREATE TABLE cards (id TEXT PRIMARY KEY, note_id TEXT NOT NULL, kind TEXT NOT NULL, suspended INTEGER NOT NULL DEFAULT 0,
      sched TEXT NOT NULL, state INTEGER NOT NULL, due TEXT NOT NULL, retired INTEGER NOT NULL DEFAULT 0, anki_id TEXT, flag INTEGER);
    CREATE TABLE reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, card_id TEXT NOT NULL, rating INTEGER NOT NULL,
      reviewed_at TEXT NOT NULL, state INTEGER NOT NULL, due TEXT NOT NULL, stability REAL NOT NULL, difficulty REAL NOT NULL, miss TEXT);
    CREATE TABLE deck_params (deck TEXT PRIMARY KEY, params TEXT NOT NULL);
    CREATE TABLE deck_settings (deck TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE form_practice (id INTEGER PRIMARY KEY AUTOINCREMENT, note_id TEXT NOT NULL, form_key TEXT NOT NULL,
      correct INTEGER NOT NULL, practiced_at TEXT NOT NULL, given TEXT);
    CREATE TABLE confused_pairs (note_a TEXT NOT NULL, note_b TEXT NOT NULL, linked_at TEXT NOT NULL, PRIMARY KEY (note_a, note_b));
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
  const rowDb: RowDb = {
    all: async (sql, params) => db.prepare(sql).all(...(params as string[])) as Record<string, unknown>[],
    run: async (sql, params) => { db.prepare(sql).run(...(params as string[])); },
  };
  const exec = (sql: string) => db.exec(sql);
  const dump = () => Object.fromEntries([...NOTE_TABLES, ...DECK_TABLES].map((t) => [t, JSON.stringify(db.prepare(`SELECT * FROM ${t} ORDER BY 1, 2`).all())]));
  return { rowDb, exec, dump };
}

const SEED = `
  INSERT INTO notes VALUES ('n1', 'Polski', 'Basic', '{}', '[]'), ('n2', 'Polski', 'Basic', '{}', '[]'), ('n3', 'Thai', 'Basic', '{}', '[]');
  INSERT INTO cards (id, note_id, kind, sched, state, due) VALUES ('n1:f', 'n1', 'f', '{}', 2, 'x'), ('n1:r', 'n1', 'r', '{}', 0, 'x'), ('n3:f', 'n3', 'f', '{}', 2, 'x');
  INSERT INTO reviews (card_id, rating, reviewed_at, state, due, stability, difficulty, miss) VALUES
    ('n1:f', 3, 'a', 2, 'x', 1.5, 5, NULL), ('n3:f', 1, 'b', 2, 'x', 1, 5, 'sense:2'), ('n1:f', 1, 'c', 2, 'x', 2.25, 6, 'form');
  INSERT INTO form_practice (note_id, form_key, correct, practiced_at) VALUES ('n1', 'gen', 1, 'a'), ('n3', 'gen', 0, 'b');
  INSERT INTO confused_pairs VALUES ('n1', 'n3', 'a'), ('n2', 'n3', 'b');
  INSERT INTO deck_params VALUES ('Polski', '{"w":1}'), ('Thai', '{}');
  INSERT INTO deck_settings VALUES ('Polski', '{"gateCap":20}');
`;

describe("Franki's rows for Undo", () => {
  it('puts deleted notes back exactly, review ids included, and leaves the rest alone', async () => {
    const { rowDb, exec, dump } = franki();
    exec(SEED);
    const scope = { noteIds: ['n1', 'n2'], decks: ['Polski'], tables: [...NOTE_TABLES, ...DECK_TABLES] };
    const start = dump();
    const before = await readRows(rowDb, scope);
    expect(before.reviews!.map((r) => r.id)).toEqual([1, 3]);
    expect(before.confused_pairs).toHaveLength(2);

    // As deleteNote and forgetDeck delete them.
    exec(`DELETE FROM reviews WHERE card_id IN (SELECT id FROM cards WHERE note_id IN ('n1', 'n2'));
      DELETE FROM form_practice WHERE note_id IN ('n1', 'n2'); DELETE FROM confused_pairs WHERE note_a IN ('n1', 'n2') OR note_b IN ('n1', 'n2');
      DELETE FROM cards WHERE note_id IN ('n1', 'n2'); DELETE FROM notes WHERE id IN ('n1', 'n2');
      DELETE FROM deck_params WHERE deck = 'Polski'; DELETE FROM deck_settings WHERE deck = 'Polski';`);
    const gone = dump();
    const after = await readRows(rowDb, scope);
    expect(sameSnapshot(before, after)).toBe(false);

    await writeRows(rowDb, scope, before);
    expect(dump()).toEqual(start);
    expect(sameSnapshot(await readRows(rowDb, scope), before)).toBe(true);

    await writeRows(rowDb, scope, after);
    expect(dump()).toEqual(gone);
  });

  it('tells snapshots apart by any column, in any order of rows', async () => {
    const { rowDb, exec } = franki();
    exec(SEED);
    const scope = { noteIds: ['n1'], tables: ['cards' as const] };
    const a = await readRows(rowDb, scope);
    expect(sameSnapshot(a, { cards: [...a.cards!].reverse() })).toBe(true);
    exec(`UPDATE cards SET suspended = 1 WHERE id = 'n1:r'`);
    expect(sameSnapshot(a, await readRows(rowDb, scope))).toBe(false);
  });

  it('narrows a broad read to the notes, decks and settings whose rows changed, and puts back only those', async () => {
    const { rowDb, exec, dump } = franki();
    exec(SEED + `INSERT INTO settings VALUES ('collection_settings', '{"dayStartsAtHour":4}'), ('swipe_to_rate', '1');`);
    const scope = { noteIds: ['n1', 'n2', 'n3'], decks: ['Polski', 'Thai'], settingKeys: ['collection_settings'], tables: ['cards' as const, 'deck_params' as const, 'settings' as const] };
    const before = await readRows(rowDb, scope);
    exec(`UPDATE cards SET suspended = 1 WHERE id = 'n1:r'; UPDATE deck_params SET params = '{"w":2}' WHERE deck = 'Polski';
      UPDATE settings SET value = '{"dayStartsAtHour":6}' WHERE key = 'collection_settings';`);
    const changed = dump();
    const narrowed = changedOnly(scope, before, await readRows(rowDb, scope));
    expect(narrowed.scope).toEqual({ tables: scope.tables, noteIds: ['n1'], decks: ['Polski'], settingKeys: ['collection_settings'] });
    expect(narrowed.before.cards).toHaveLength(2);
    // A later change to a note outside it (n3, answered) is left as it is by Undo.
    exec(`UPDATE cards SET state = 3 WHERE id = 'n3:f'`);
    await writeRows(rowDb, narrowed.scope, narrowed.before);
    const after = dump();
    expect(after.cards).toContain('"id":"n3:f","note_id":"n3","kind":"f","suspended":0,"sched":"{}","state":3');
    expect(after.cards).not.toEqual(changed.cards);
    expect(sameSnapshot(await readRows(rowDb, narrowed.scope), narrowed.before)).toBe(true);
    expect(after.deck_params).toContain('{\\"w\\":1}');
  });
});
