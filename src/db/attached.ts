import type * as SQLite from 'expo-sqlite';
import { transact } from './transact';

/**
 * A second database file read or written beside the app's own, attached under a name to the app's
 * one connection. Every ATTACH and DETACH on that connection goes through these.
 *
 * DETACH fails ("database backup is locked") while a transaction on the connection is open that has
 * touched the attached file, which one belonging to something else (a note being saved) does as soon
 * as a statement here runs inside it. A failed detach leaves the name attached for the rest of the
 * app's run, and every later ATTACH under it fails with "database backup is already in use": a sync
 * or a backup that then fails until the app is restarted.
 */
type Db = Pick<SQLite.SQLiteDatabase, 'getAllAsync' | 'execAsync' | 'runAsync'>;

/** How many times a detach is tried again, waiting 200 ms longer each time: 3 seconds in all. */
const RETRIES = 5;
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Detaches `name`, waiting out a transaction that holds it. Nothing happens when it isn't attached. */
export async function detachDatabase(db: Db, name: string, wait: (ms: number) => Promise<void> = pause): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    const open = await db.getAllAsync<{ name: string }>('PRAGMA database_list');
    if (!open.some((d) => d.name === name)) return;
    try {
      await db.execAsync(`DETACH DATABASE ${name}`);
      return;
    } catch (e) {
      if (attempt >= RETRIES) throw e;
      await wait(200 * (attempt + 1));
    }
  }
}

/** Attaches the file at `path` as `name`, first detaching whatever an earlier failure left under it. */
export async function attachDatabase(db: Db, name: string, path: string, wait?: (ms: number) => Promise<void>): Promise<void> {
  await detachDatabase(db, name, wait);
  await db.runAsync(`ATTACH DATABASE ? AS ${name}`, path);
}

/**
 * Throws unless `table` holds the `rows` just written to it. A row written while something else's
 * transaction was open is part of that transaction and goes with it if it rolls back, so the count is
 * read in a transaction of its own, once any such one has ended: a backup missing part of the Anki
 * collection must fail, not be kept.
 */
export async function checkRowsKept(db: SQLite.SQLiteDatabase, table: string, rows: number): Promise<void> {
  await transact(db, async () => {
    const r = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
    if (r?.n !== rows) throw new Error(`only ${r?.n ?? 0} of ${rows} parts were saved`);
  });
}
