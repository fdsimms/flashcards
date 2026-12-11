/**
 * Nothing in `src/` may write a deck's settings (`decks.common`) through a bare `?`.
 *
 * A deck whose settings are all at their defaults is zero bytes, and an empty byte array binds as
 * NULL (expo-sqlite passes SQLite an empty buffer's nil address), which the NOT NULL column refuses.
 * The failure shows only for such a deck, and only on the phone or for a blob read back in Node, so
 * a behavioral test can't stand guard everywhere. Use `BLOB_PARAM` (`src/anki/protobuf.ts`).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

/** `common = ?` in an UPDATE. */
const BARE_UPDATE = /\bcommon\s*=\s*\?/;
/** An INSERT into decks with a column list and VALUES, whatever the schema. */
const DECK_INSERT = /INTO\s+(?:\$\{\w+\}\.|\w+\.)?decks\s*\(([^)]*)\)\s*VALUES\s*\(([^)]*)\)/g;

/** The places in one line of source that write `common` from a bare `?`. */
function bareWrites(line: string): string[] {
  const found: string[] = [];
  if (BARE_UPDATE.test(line)) found.push('common = ?');
  for (const m of line.matchAll(DECK_INSERT)) {
    const columns = m[1].split(',').map((c) => c.trim());
    const values = m[2].split(',').map((v) => v.trim());
    const at = columns.indexOf('common');
    if (at >= 0 && values[at] !== '${BLOB_PARAM}') found.push(`common VALUES ${values[at]}`);
  }
  return found;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.tsx?$/.test(name) ? [p] : [];
  });
}

describe("a deck's settings", () => {
  const files = sourceFiles(SRC);

  it('scans the source tree', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('catches every spelling it is meant to', () => {
    // Guards the patterns themselves, so the check can't go quietly vacuous.
    expect(bareWrites("'UPDATE decks SET common = ?, mtime_secs = ? WHERE id = ?'")).toHaveLength(1);
    expect(bareWrites("'INSERT INTO decks (id, name, mtime_secs, usn, common, kind) VALUES (?, ?, ?, -1, ?, ?)'")).toHaveLength(1);
    expect(bareWrites("'INSERT OR REPLACE INTO main.decks (id, common, kind) VALUES (?, ?, ?)'")).toHaveLength(1);
    expect(bareWrites('`INSERT INTO ${schema}.decks (id, common) VALUES (?, ?)`')).toHaveLength(1);
    expect(bareWrites('`UPDATE decks SET common = ${BLOB_PARAM}, mtime_secs = ? WHERE id = ?`')).toEqual([]);
    expect(bareWrites('`INSERT INTO decks (id, name, common, kind) VALUES (?, ?, ${BLOB_PARAM}, ?)`')).toEqual([]);
    expect(bareWrites("'INSERT INTO decks (id, name) SELECT id, name FROM pkg.decks'")).toEqual([]);
  });

  it('are written through BLOB_PARAM, never a bare ?', () => {
    const offenders = files.flatMap((file) =>
      readFileSync(file, 'utf8').split('\n').flatMap((line, i) =>
        bareWrites(line).map((what) => `${relative(ROOT, file)}:${i + 1}: ${what}`)));
    expect(offenders).toEqual([]);
  });
});
