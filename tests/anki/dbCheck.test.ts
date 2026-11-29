import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildExport } from '../../src/anki/collection';
import { checkAnkiDatabase, DbCheckRefused, reportLines, withLastReview } from '../../src/anki/dbCheck';
import { importAnkiJson } from '../../src/import/ankiJson';
import { readCollectionRows } from '../support/ankiRows';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURES = join(__dirname, '..', 'fixtures', 'anki');
type Row = Record<string, unknown>;
const v = JSON.parse(readFileSync(join(FIXTURES, 'db-check-vectors.json'), 'utf8')) as {
  setup: string[]; today: number; start: number; end: number; schemaChanged: boolean; tables: Record<string, Row[]>;
};
const TABLES = ['cards', 'notes', 'revlog', 'graves', 'decks', 'tags'];

/** A row with the times the check stamped (milliseconds or seconds, from when it ran) put as NOW, so two runs compare. */
function stamped(row: Row): string {
  return JSON.stringify(Object.fromEntries(Object.entries(row).map(([k, val]) => {
    if (typeof val !== 'number') return [k, val instanceof Uint8Array ? [...val] : val];
    if (val >= v.start - 60_000 && val <= v.end + 60_000) return [k, 'NOW_MS'];
    if (val >= Math.floor(v.start / 1000) - 60 && val <= Math.floor(v.end / 1000) + 60) return [k, 'NOW_S'];
    return [k, val];
  })));
}

async function broken(setup: string[]) {
  const kept = join(mkdtempSync(join(tmpdir(), 'dbcheck-')), 'collection.anki2');
  copyFileSync(join(FIXTURES, 'collection.anki2'), kept);
  const noteTypes = new Map((importAnkiJson(buildExport(await readCollectionRows(kept)), { now: new Date(v.start) }).noteTypes ?? []).map((t) => [t.name, t]));
  const db = await nodeSyncDb(kept, { unicase: true });
  for (const sql of setup) await db.run(sql);
  return { db, noteTypes };
}

describe('Check Database', () => {
  it('fixes a broken collection exactly as Anki does', async () => {
    const { db, noteTypes } = await broken(v.setup);
    try {
      const report = await checkAnkiDatabase(db, { now: new Date(v.start + 1), today: v.today, noteTypes });
      for (const t of TABLES) {
        const mine = (await db.all<Row>(`SELECT * FROM ${t}`)).map(stamped).sort();
        expect(mine, t).toEqual(v.tables[t].map(stamped).sort());
      }
      const pos = await db.first<{ val: Uint8Array }>("SELECT val FROM config WHERE KEY = 'nextPos'");
      expect(new TextDecoder().decode(pos!.val)).toBe(new TextDecoder().decode(new Uint8Array(v.tables.config.find((r) => r.KEY === 'nextPos')!.val as number[])));
      expect(report.schemaChanged).toBe(v.schemaChanged);
      expect(Number((await db.first<{ scm: number }>('SELECT scm FROM col'))!.scm)).toBe(v.start + 1);
      expect(reportLines(report)).toEqual([
        'Fixed 4 invalid card properties.',
        'Fixed 1 new card with a position over 1,000,000.',
        'Deleted 1 card with a missing note.',
        'Fixed 2 missing decks.',
        'Fixed 1 review history entry with invalid properties.',
        'Deleted 1 card with a missing template.',
        'Deleted 1 duplicate card.',
        'Fixed 1 note with the wrong field count. It was tagged db-check.',
        'Fixed 1 item with a timestamp in the future.',
        'Filled in the last review time of 2 cards.',
      ]);
    } finally {
      db.close();
    }
  });

  it('finds nothing to fix in a sound collection, and leaves the schema alone', async () => {
    const { db, noteTypes } = await broken([]);
    try {
      const scm = (await db.first<{ scm: number }>('SELECT scm FROM col'))!.scm;
      const report = await checkAnkiDatabase(db, { now: new Date(v.start + 1), today: v.today, noteTypes });
      expect(reportLines(report)).toEqual([]);
      expect(report.schemaChanged).toBe(false);
      expect((await db.first<{ scm: number }>('SELECT scm FROM col'))!.scm).toBe(scm);
    } finally {
      db.close();
    }
  });

  it("refuses, writing nothing, when a note's type is gone", async () => {
    const { db, noteTypes } = await broken(['update notes set mid = 99 where id = 1794408858016']);
    try {
      const before = await db.all('SELECT * FROM cards');
      await expect(checkAnkiDatabase(db, { now: new Date(v.start + 1), today: v.today, noteTypes })).rejects.toThrow(DbCheckRefused);
      expect(await db.all('SELECT * FROM cards')).toEqual(before);
    } finally {
      db.close();
    }
  });

  it('sets the last review time in the data text where Anki puts it, keeping the other values as written', () => {
    expect(withLastReview('{}', 5)).toBe('{"lrt":5}');
    expect(withLastReview('', 5)).toBe('{"lrt":5}');
    expect(withLastReview('{"s":1.0,"d":2.5}', 5)).toBe('{"s":1.0,"d":2.5,"lrt":5}');
    expect(withLastReview('{"s":1.0,"lrt":3,"cd":"{\\"a\\":1}"}', 5)).toBe('{"s":1.0,"lrt":5,"cd":"{\\"a\\":1}"}');
    expect(withLastReview('{"cd":"x"}', 5)).toBe('{"lrt":5,"cd":"x"}');
    expect(withLastReview('{"lrt":3,"s":1.0}', undefined)).toBe('{"s":1.0}');
    expect(withLastReview('{"s":1.0,"lrt":3}', undefined)).toBe('{"s":1.0}');
  });
});
