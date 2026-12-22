import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAINTAINING_KEY, maintainingFromConfig, maintainingText, setAnkiMaintaining, withMaintaining } from '../../src/anki/maintaining';
import { utf8Encode } from '../../src/anki/protobuf';
import { NONE_MAINTAINED } from '../../src/core/maintaining';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURE = join(__dirname, '..', 'fixtures', 'anki', 'collection.anki2');
const NOW = new Date(2026, 11, 22, 12);

describe('the languages being maintained, in the collection', () => {
  it('tells no value at all from one with nothing maintained', () => {
    expect(maintainingFromConfig(null)).toBeNull();
    expect(maintainingFromConfig(undefined)).toBeNull();
    expect(maintainingFromConfig('{}')).toEqual(new Map());
    expect(maintainingFromConfig(utf8Encode('{"pl":"2026-12-22"}'))).toEqual(new Map([['pl', '2026-12-22']]));
    for (const bad of ['', 'pl', '[]', '{"pl": 1}']) expect(maintainingFromConfig(bad)).toEqual(new Map());
  });

  it('keeps the day a language was first set, and forgets it once it is being learned again', () => {
    const one = withMaintaining(NONE_MAINTAINED, 'pl', '2026-12-22');
    expect(withMaintaining(one, 'pl', '2026-12-30').get('pl')).toBe('2026-12-22');
    expect(maintainingText(withMaintaining(one, 'ja', '2026-12-30'))).toBe('{"ja":"2026-12-30","pl":"2026-12-22"}');
    expect(maintainingText(withMaintaining(one, 'pl', null))).toBe('{}');
    expect(one.size).toBe(1);
  });

  it('is saved in the kept collection, where a sync sends it, and left alone when unchanged', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'maintaining-'));
    copyFileSync(FIXTURE, join(dir, 'collection.anki2'));
    const db = await nodeSyncDb(join(dir, 'collection.anki2'));
    const read = () => db.first<{ val: Uint8Array; usn: number; mtime_secs: number }>('SELECT val, usn, mtime_secs FROM config WHERE KEY = ?', MAINTAINING_KEY);
    const all = withMaintaining(NONE_MAINTAINED, 'pl', '2026-12-22');
    await setAnkiMaintaining(db, all, NOW);
    const row = await read();
    expect(maintainingFromConfig(row!.val)).toEqual(all);
    expect(row!.usn).toBe(-1);
    await setAnkiMaintaining(db, all, new Date(2026, 11, 23, 12));
    expect((await read())!.mtime_secs).toBe(row!.mtime_secs);
    // Nothing maintained any more is a choice too, so the value stays to say so to the other devices.
    await setAnkiMaintaining(db, NONE_MAINTAINED, NOW);
    expect(maintainingFromConfig((await read())!.val)).toEqual(new Map());
  });
});
