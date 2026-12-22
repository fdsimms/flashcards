import type * as SQLite from 'expo-sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { attachDatabase, checkRowsKept, detachDatabase } from '../../src/db/attached';
import { transact } from '../../src/db/transact';

const opened: { close(): void }[] = [];
afterEach(() => { opened.splice(0).forEach((d) => d.close()); });

/** Node's SQLite with the few calls attached.ts makes, as expo-sqlite has them, its transactions included. */
async function open() {
  const { DatabaseSync } = await import('node:sqlite');
  const folder = mkdtempSync(join(tmpdir(), 'attached-'));
  const raw = new DatabaseSync(join(folder, 'main.db'));
  opened.push(raw);
  raw.exec('CREATE TABLE notes (id)');
  const db = {
    getAllAsync: async (sql: string) => raw.prepare(sql).all(),
    getFirstAsync: async (sql: string) => raw.prepare(sql).get() ?? null,
    execAsync: async (sql: string) => { raw.exec(sql); },
    runAsync: async (sql: string, ...p: string[]) => { raw.prepare(sql).run(...p); },
    async withTransactionAsync(work: () => Promise<void>) {
      raw.exec('BEGIN');
      try { await work(); raw.exec('COMMIT'); } catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
  } as unknown as SQLite.SQLiteDatabase;
  const attached = () => raw.prepare('PRAGMA database_list').all().map((r) => r.name);
  return { raw, db, attached, file: (name: string) => join(folder, name) };
}

describe('attached databases', () => {
  it('waits out a transaction that holds the attached file, instead of leaving it attached', async () => {
    const { raw, db, attached, file } = await open();
    await attachDatabase(db, 'backup', file('one.db'));
    raw.exec('CREATE TABLE backup.media (name)');
    raw.exec('BEGIN');
    raw.exec("INSERT INTO backup.media VALUES ('a.mp3')");
    // What a bare DETACH does here, and why the name was then in use until the app was restarted.
    expect(() => raw.exec('DETACH DATABASE backup')).toThrow(/locked/);
    const waits: number[] = [];
    await detachDatabase(db, 'backup', async (ms) => { waits.push(ms); if (waits.length === 2) raw.exec('COMMIT'); });
    expect(waits).toEqual([200, 400]);
    expect(attached()).not.toContain('backup');
  });

  it('gives up with the reason when the transaction never ends, and the next attach clears what was left', async () => {
    const { raw, db, attached, file } = await open();
    await attachDatabase(db, 'backup', file('one.db'));
    raw.exec('CREATE TABLE backup.media (name)');
    raw.exec('BEGIN');
    raw.exec("INSERT INTO backup.media VALUES ('a.mp3')");
    await expect(detachDatabase(db, 'backup', async () => undefined)).rejects.toThrow(/locked/);
    raw.exec('COMMIT');
    expect(attached()).toContain('backup');
    await attachDatabase(db, 'backup', file('two.db'));
    expect(raw.prepare('PRAGMA database_list').all().find((r) => r.name === 'backup')?.file).toContain('two.db');
    await detachDatabase(db, 'backup');
    await detachDatabase(db, 'backup');
    expect(attached()).not.toContain('backup');
  });

  it("refuses a backup whose rows went with another write's transaction", async () => {
    const { raw, db, file } = await open();
    await attachDatabase(db, 'backup', file('one.db'));
    raw.exec('CREATE TABLE backup.media (name)');
    raw.exec("INSERT INTO backup.media VALUES ('a.mp3')");
    await checkRowsKept(db, 'backup.media', 1);
    // A note being saved while the second file is written, and then failing.
    let fail = () => {};
    const saving = transact(db, () => new Promise<void>((_, reject) => { fail = () => reject(new Error('disk full')); }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    raw.exec("INSERT INTO backup.media VALUES ('b.mp3')");
    const checked = checkRowsKept(db, 'backup.media', 2);
    fail();
    await expect(saving).rejects.toThrow('disk full');
    await expect(checked).rejects.toThrow('only 1 of 2 parts were saved');
  });
});
