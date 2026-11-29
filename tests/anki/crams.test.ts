import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CRAMS_KEY, cramsFromConfig, cramsToArchive, KEPT_FINISHED, mergeCrams, writeAnkiCrams } from '../../src/anki/crams';
import { utf8Decode, utf8Encode } from '../../src/anki/protobuf';
import type { Cram } from '../../src/core/cram';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURE = join(__dirname, '..', 'fixtures', 'anki', 'collection.anki2');
const NOW = new Date(2026, 10, 29, 12);

const cram = (id: string, over: Partial<Cram> = {}): Cram => ({
  id, name: id, date: '2026-12-02', createdAt: new Date(2026, 10, 1, 9).toISOString(), addNew: true, rounds: [], ...over,
});
const finishedOn = (id: string, day: number): Cram => cram(id, { createdAt: new Date(2026, 9, day, 9).toISOString(), finishedAt: new Date(2026, 9, day, 20).toISOString() });

async function kept() {
  const dir = mkdtempSync(join(tmpdir(), 'crams-'));
  copyFileSync(FIXTURE, join(dir, 'collection.anki2'));
  return nodeSyncDb(join(dir, 'collection.anki2'));
}
const stored = async (db: Awaited<ReturnType<typeof kept>>) => (await db.first<{ val: Uint8Array; usn: number }>('SELECT val, usn FROM config WHERE KEY = ?', CRAMS_KEY));
const colMod = async (db: Awaited<ReturnType<typeof kept>>) => (await db.first<{ mod: number }>('SELECT mod FROM col'))!.mod;

describe('reading crams from a config value', () => {
  it('reads text or bytes, oldest first, leaving out what is not a cram or sits under another id', () => {
    const a = cram('a', { createdAt: new Date(2026, 10, 2).toISOString() });
    const b = cram('b', { createdAt: new Date(2026, 10, 1).toISOString() });
    const v = JSON.stringify({ a, b, c: { name: 'no id' }, d: cram('other') });
    for (const val of [v, utf8Encode(v)]) expect(cramsFromConfig(val).map((c) => c.id)).toEqual(['b', 'a']);
  });
  it('has none for a missing or unreadable value', () => {
    for (const bad of [undefined, null, 'nope', '[1]', '3']) expect(cramsFromConfig(bad)).toEqual([]);
  });
  it('reads a talking point saved with a story as its one line to say, as the phone did', () => {
    const story = { text: 'ผมวิ่ง', english: 'I ran.' };
    const v = JSON.stringify({ a: { ...cram('a'), themes: [{ title: 'Race', questions: [], story }] } });
    expect(cramsFromConfig(v)[0].themes).toEqual([{ title: 'Race', questions: [], says: [story] }]);
  });
});

describe('which finished crams leave the collection', () => {
  it('keeps every cram not finished and the newest finished ones', () => {
    const finished = Array.from({ length: KEPT_FINISHED + 2 }, (_, i) => finishedOn(`f${i}`, i + 1));
    const out = cramsToArchive([cram('open'), ...finished]);
    expect(out.map((c) => c.id)).toEqual(['f1', 'f0']);
  });
});

describe('crams in the kept collection', () => {
  it('saves one where a sync sends it, leaving the others as they were', async () => {
    const db = await kept();
    const before = await colMod(db);
    await writeAnkiCrams(db, [cram('a')], [], NOW);
    await writeAnkiCrams(db, [cram('b')], [], NOW);
    const row = await stored(db);
    expect(row?.usn).toBe(-1);
    expect(cramsFromConfig(row?.val).map((c) => c.id)).toEqual(['a', 'b']);
    expect(await colMod(db)).toBe(NOW.getTime());
    expect(before).not.toBe(NOW.getTime());
  });
  it("replaces a saved cram, takes one out by id, and keeps an entry it can't read", async () => {
    const db = await kept();
    // Written by a newer version, say: left as it is.
    const odd = { id: 'odd', future: true };
    await db.run('INSERT INTO config (KEY, usn, mtime_secs, val) VALUES (?, -1, 0, ?)', CRAMS_KEY, utf8Encode(JSON.stringify({ odd })));
    await writeAnkiCrams(db, [cram('a'), cram('b')], [], NOW);
    await writeAnkiCrams(db, [cram('a', { name: 'Renamed' })], ['b'], NOW);
    const val = (await stored(db))!.val;
    expect(cramsFromConfig(val).map((c) => [c.id, c.name])).toEqual([['a', 'Renamed']]);
    expect(JSON.parse(utf8Decode(val)).odd).toEqual(odd);
  });
  it('moves finished crams past the newest ones out, and returns them to keep on the phone', async () => {
    const db = await kept();
    const finished = Array.from({ length: KEPT_FINISHED + 1 }, (_, i) => finishedOn(`f${i}`, i + 1));
    const { archived } = await writeAnkiCrams(db, finished, [], NOW);
    expect(archived.map((c) => c.id)).toEqual(['f0']);
    expect(cramsFromConfig((await stored(db))?.val)).toHaveLength(KEPT_FINISHED);
  });
  it('writes nothing when nothing changes, and removes the entry once it is empty', async () => {
    const db = await kept();
    await writeAnkiCrams(db, [cram('a')], [], NOW);
    const later = new Date(NOW.getTime() + 60000);
    await writeAnkiCrams(db, [cram('a')], [], later);
    expect(await colMod(db)).toBe(NOW.getTime());
    await writeAnkiCrams(db, [], ['a'], later);
    expect(await stored(db)).toBeNull();
    expect(await colMod(db)).toBe(later.getTime());
  });
});

describe("the collection's crams and the phone's", () => {
  it('shows both, the collection winning a cram in both, and moves only what the collection would keep', () => {
    const kept = [cram('a', { name: 'From the collection' }), ...Array.from({ length: KEPT_FINISHED }, (_, i) => finishedOn(`k${i}`, 20 + i))];
    const local = [cram('a', { name: 'Old phone copy' }), cram('b'), finishedOn('old', 1)];
    const { crams, unmoved } = mergeCrams(kept, local);
    expect(crams.find((c) => c.id === 'a')?.name).toBe('From the collection');
    expect(crams.map((c) => c.id).sort()).toEqual(['a', 'b', 'old', ...kept.slice(1).map((c) => c.id)].sort());
    // b moves; the old finished one stays on the phone, as the collection would move it straight back out.
    expect(unmoved.map((c) => c.id)).toEqual(['b']);
  });
});
