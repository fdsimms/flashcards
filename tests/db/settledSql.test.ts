import { describe, expect, it } from 'vitest';
import { keptSql } from '../../src/anki/attachedSql';
import { settledInLog } from '../../src/core/progress';
import { SETTLED_IN_LOG_SQL } from '../../src/db/settledSql';

/** The cards that have settled at some time, read by the two statements the phone runs, on Node's SQLite. */
describe('settled at some time, in SQL', () => {
  it("reads Franki's own log as settledInLog does", async () => {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, card_id TEXT NOT NULL, reviewed_at TEXT NOT NULL, due TEXT NOT NULL, state INTEGER NOT NULL)');
    const entry = (cardId: string, day: number, days: number, state = 2) => ({
      cardId, state, reviewedAt: new Date(2026, 9, day, 18).toISOString(), due: new Date(2026, 9, day + days, 18).toISOString(),
    });
    const log = [
      entry('slipped', 1, 9), entry('slipped', 10, 1), entry('young', 1, 6), entry('clocks', 28, 7), entry('clocks-2', 20, 7),
      entry('forgotten', 1, 9), entry('forgotten', 10, 0, 0), entry('again', 1, 9), entry('again', 10, 0, 0), entry('again', 12, 8), entry('easy', 1, 8, 0),
    ];
    for (const r of log) db.prepare('INSERT INTO reviews (card_id, reviewed_at, due, state) VALUES (?, ?, ?, ?)').run(r.cardId, r.reviewedAt, r.due, r.state);
    const read = (db.prepare(SETTLED_IN_LOG_SQL).all() as { card_id: string }[]).map((r) => r.card_id).sort();
    expect(read).toEqual(['again', 'clocks', 'clocks-2', 'easy', 'slipped']);
    expect(read).toEqual([...settledInLog(log)].sort());
    db.close();
  });

  it("reads Anki's log: a week or more since the card was last forgotten on purpose", async () => {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(':memory:');
    db.exec("ATTACH DATABASE ':memory:' AS anki; CREATE TABLE anki.revlog (id INTEGER PRIMARY KEY, cid INTEGER, usn INTEGER, ease INTEGER, ivl INTEGER, lastIvl INTEGER, factor INTEGER, time INTEGER, type INTEGER)");
    let id = 0;
    /** An answer (or, with type 4, a Manual row: factor 0 is Forget, anything else Set Due Date). Learning steps are kept in seconds, below zero. */
    const row = (cid: number, ivl: number, type = 1, factor = 500) => db.prepare('INSERT INTO anki.revlog VALUES (?, ?, 0, 3, ?, 0, ?, 0, ?)').run(++id, cid, ivl, factor, type);
    row(1, 9); row(1, -600, 2);
    row(2, -600, 0); row(2, 6);
    row(3, 30); row(3, 0, 4, 0); row(3, -600, 0);
    row(4, 30); row(4, 0, 4, 0); row(4, 8);
    row(5, 2); row(5, 14, 4, 500);
    row(6, 0, 4, 0);
    expect((db.prepare(keptSql('anki').settledOnce).all() as { cid: number }[]).map((r) => r.cid).sort()).toEqual([1, 4, 5]);
    db.close();
  });
});
