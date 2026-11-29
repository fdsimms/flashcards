import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { utf8Encode } from '../../src/anki/protobuf';
import { setAnkiUserFrames, USER_FRAMES_KEY, userFramesFromConfig } from '../../src/anki/userFrames';
import type { UserFrame } from '../../src/tools/userFrames';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURE = join(__dirname, '..', 'fixtures', 'anki', 'collection.anki2');
const NOW = new Date(2026, 10, 11, 12);
const SEE: UserFrame = { id: 'u-want-to-see', theme: 'people', english: 'I want to see {}.', slot: ['person'], kind: 'statement', patterns: { th: { text: 'อยากเจอ_', roman: 'yàak jəəi _' } } };

async function kept() {
  const dir = mkdtempSync(join(tmpdir(), 'userframes-'));
  copyFileSync(FIXTURE, join(dir, 'collection.anki2'));
  return nodeSyncDb(join(dir, 'collection.anki2'));
}
const read = async (db: Awaited<ReturnType<typeof kept>>) =>
  userFramesFromConfig((await db.first<{ val: Uint8Array }>('SELECT val FROM config WHERE KEY = ?', USER_FRAMES_KEY))?.val);

describe('reading the frames from a config value', () => {
  it('reads text or bytes, and leaves out what is not a frame with a line saying why', () => {
    const v = JSON.stringify({ frames: [SEE, { ...SEE, id: 'nope' }], patterns: {} });
    for (const val of [v, utf8Encode(v)]) {
      const { frames, problems } = userFramesFromConfig(val);
      expect(frames.frames.map((f) => f.id)).toEqual(['u-want-to-see']);
      expect(problems).toHaveLength(1);
    }
  });
  it('has no frames for a missing or unreadable value', () => {
    for (const bad of [undefined, null, '[1]', '3']) expect(userFramesFromConfig(bad).frames).toEqual({ frames: [], patterns: {} });
    expect(userFramesFromConfig('nope').problems).toEqual(['The saved frames could not be read.']);
  });
});

describe('the owner\'s frames in the kept collection', () => {
  it('saves them where a sync sends them, and with none removes the entry', async () => {
    const db = await kept();
    await setAnkiUserFrames(db, { frames: [SEE], patterns: { 'go-to': { ja: { text: '_へ行く', roman: '_へいく' } } } }, NOW);
    expect((await read(db)).frames).toEqual({ frames: [SEE], patterns: { 'go-to': { ja: { text: '_へ行く', roman: '_へいく' } } } });
    expect((await db.first<{ usn: number }>('SELECT usn FROM config WHERE KEY = ?', USER_FRAMES_KEY))?.usn).toBe(-1);
    await setAnkiUserFrames(db, { frames: [], patterns: {} }, NOW);
    expect(await db.first('SELECT val FROM config WHERE KEY = ?', USER_FRAMES_KEY)).toBeNull();
    db.close();
  });
  it('writes nothing when it already says this, or when there is nothing to remove', async () => {
    const db = await kept();
    await setAnkiUserFrames(db, { frames: [], patterns: {} }, NOW);
    expect(await db.first('SELECT val FROM config WHERE KEY = ?', USER_FRAMES_KEY)).toBeNull();
    await setAnkiUserFrames(db, { frames: [SEE], patterns: {} }, NOW);
    const first = await db.first<{ mtime_secs: number }>('SELECT mtime_secs FROM config WHERE KEY = ?', USER_FRAMES_KEY);
    await setAnkiUserFrames(db, { frames: [SEE], patterns: {} }, new Date(2026, 10, 12, 12));
    expect((await db.first<{ mtime_secs: number }>('SELECT mtime_secs FROM config WHERE KEY = ?', USER_FRAMES_KEY))?.mtime_secs).toBe(first?.mtime_secs);
    db.close();
  });
  it('refuses a frame that is not valid, with what is wrong, and writes nothing', async () => {
    const db = await kept();
    await expect(setAnkiUserFrames(db, { frames: [{ ...SEE, english: 'no gap' }], patterns: {} }, NOW)).rejects.toThrow(/can't be saved.*English needs ___ once/);
    expect(await db.first('SELECT val FROM config WHERE KEY = ?', USER_FRAMES_KEY)).toBeNull();
    db.close();
  });
});
