import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { utf8Encode } from '../../src/anki/protobuf';
import { setAnkiWeekFocus, WEEK_FOCUS_KEY, weekFocusFromConfig } from '../../src/anki/weekFocus';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURE = join(__dirname, '..', 'fixtures', 'anki', 'collection.anki2');
const NOW = new Date(2026, 10, 30, 12);
const ENDINGS = { key: 'endings', label: 'Endings', week: '2026-11-30' };

async function kept() {
  const dir = mkdtempSync(join(tmpdir(), 'weekfocus-'));
  copyFileSync(FIXTURE, join(dir, 'collection.anki2'));
  return nodeSyncDb(join(dir, 'collection.anki2'));
}
const read = async (db: Awaited<ReturnType<typeof kept>>) =>
  weekFocusFromConfig((await db.first<{ val: Uint8Array }>('SELECT val FROM config WHERE KEY = ?', WEEK_FOCUS_KEY))?.val);

describe("the week's focus in the kept collection", () => {
  it('reads it from text or bytes, dropping what is not a focus', () => {
    const v = '{"pl": {"key": "endings", "label": "Endings", "week": "2026-11-30"}, "es": {"key": 3}}';
    expect(weekFocusFromConfig(v)).toEqual({ pl: ENDINGS });
    expect(weekFocusFromConfig(utf8Encode(v))).toEqual({ pl: ENDINGS });
    for (const bad of [undefined, null, '', 'nope']) expect(weekFocusFromConfig(bad)).toEqual({});
  });

  it("saves a language's where a sync sends it, changes only that language, and with null removes it", async () => {
    const db = await kept();
    await setAnkiWeekFocus(db, 'pl', ENDINGS, ENDINGS.week, NOW);
    await setAnkiWeekFocus(db, 'th', { key: 'tone', label: 'Tones', week: '2026-11-30' }, ENDINGS.week, NOW);
    expect(await read(db)).toEqual({ pl: ENDINGS, th: { key: 'tone', label: 'Tones', week: '2026-11-30' } });
    expect((await db.first<{ usn: number }>('SELECT usn FROM config WHERE KEY = ?', WEEK_FOCUS_KEY))?.usn).toBe(-1);
    await setAnkiWeekFocus(db, 'th', null, ENDINGS.week, NOW);
    expect(await read(db)).toEqual({ pl: ENDINGS });
    db.close();
  });

  it("keeps this week's when next week's is chosen", async () => {
    const db = await kept();
    const next = { key: 'aspect', label: 'Aspect', week: '2026-12-07' };
    await setAnkiWeekFocus(db, 'pl', ENDINGS, ENDINGS.week, NOW);
    await setAnkiWeekFocus(db, 'pl', next, ENDINGS.week, NOW);
    expect(await read(db)).toEqual({ pl: { ...ENDINGS, next } });
    db.close();
  });

  it('writes nothing when the entry already says it', async () => {
    const db = await kept();
    await setAnkiWeekFocus(db, 'pl', ENDINGS, ENDINGS.week, NOW);
    const before = await db.first<{ mtime_secs: number }>('SELECT mtime_secs FROM config WHERE KEY = ?', WEEK_FOCUS_KEY);
    await setAnkiWeekFocus(db, 'pl', ENDINGS, ENDINGS.week, new Date(2026, 11, 1, 12));
    await setAnkiWeekFocus(db, 'de', null, ENDINGS.week, new Date(2026, 11, 1, 12));
    expect((await db.first<{ mtime_secs: number }>('SELECT mtime_secs FROM config WHERE KEY = ?', WEEK_FOCUS_KEY))?.mtime_secs).toBe(before?.mtime_secs);
    db.close();
  });
});
