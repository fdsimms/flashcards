import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { utf8Encode } from '../../src/anki/protobuf';
import { SPEAKER_KEY, setAnkiSpeaker, speakerFromValue } from '../../src/anki/speaker';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURE = join(__dirname, '..', 'fixtures', 'anki', 'collection.anki2');
const NOW = new Date(2026, 11, 4, 12);

describe('Speaking about yourself in the collection', () => {
  it('reads what the MCP reads, from text or bytes, and nothing else', () => {
    expect(speakerFromValue('"masculine"')).toBe('masculine');
    expect(speakerFromValue(utf8Encode('"feminine"'))).toBe('feminine');
    for (const bad of [undefined, null, '', 'masculine', '"male"', '{"speaker": "masculine"}']) expect(speakerFromValue(bad)).toBeNull();
  });

  it('saves it in the kept collection, where a sync sends it, and leaves it alone when unchanged', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'speaker-'));
    copyFileSync(FIXTURE, join(dir, 'collection.anki2'));
    const db = await nodeSyncDb(join(dir, 'collection.anki2'));
    await setAnkiSpeaker(db, 'masculine', NOW);
    const row = await db.first<{ val: Uint8Array; usn: number; mtime_secs: number }>('SELECT val, usn, mtime_secs FROM config WHERE KEY = ?', SPEAKER_KEY);
    expect(speakerFromValue(row!.val)).toBe('masculine');
    expect(row!.usn).toBe(-1);
    await setAnkiSpeaker(db, 'masculine', new Date(2026, 11, 5, 12));
    const again = await db.first<{ mtime_secs: number }>('SELECT mtime_secs FROM config WHERE KEY = ?', SPEAKER_KEY);
    expect(again!.mtime_secs).toBe(row!.mtime_secs);
    await setAnkiSpeaker(db, 'feminine', NOW);
    expect(speakerFromValue((await db.first<{ val: Uint8Array }>('SELECT val FROM config WHERE KEY = ?', SPEAKER_KEY))!.val)).toBe('feminine');
  });
});
