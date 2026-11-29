import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readDeckKind } from '../../src/anki/collection';
import { addAnkiPreset, ankiDefaultConfig, DEFAULT_PRESET_ID, moveDecksToPreset, readAnkiPresets, remainingStepsAfter, removeAnkiPreset, renameAnkiPreset } from '../../src/anki/presetEdits';
import { utf8Encode } from '../../src/anki/protobuf';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURES = join(__dirname, '..', 'fixtures', 'anki');
const NOW = new Date(2026, 10, 11, 12);
const THAI_PRESET = 1794408857993;

/** What Anki 26.09 wrote for each case (make-preset-vectors.py). */
interface Vector {
  name: string; target: number; preset: number; reschedule: boolean; setup: string[]; subdecks: boolean; remove: number | null;
  today: number; nextDayAt: number;
  rows: Record<string, any>[]; revlog: Record<string, number>[];
  decks: Record<string, { preset: number; newLimit: number | null; reviewLimit: number | null; desiredRetention: number | null }>;
  presets: number[]; schemaChanged: boolean;
}
const VECTORS: { defaultConfig: string; cases: Vector[] } = JSON.parse(readFileSync(join(FIXTURES, 'preset-vectors.json'), 'utf8'));

async function kept(setup: string[] = []) {
  const dir = mkdtempSync(join(tmpdir(), 'presetedits-'));
  copyFileSync(join(FIXTURES, 'collection.anki2'), join(dir, 'collection.anki2'));
  const db = await nodeSyncDb(join(dir, 'collection.anki2'), { unicase: true });
  for (const sql of setup) await db.run(sql);
  await db.run("INSERT OR REPLACE INTO config (KEY, usn, mtime_secs, val) VALUES ('loadBalancerEnabled', 0, 0, ?)", utf8Encode('true'));
  return db;
}
type Db = Awaited<ReturnType<typeof kept>>;

// Card data is compared as JSON, not text: Anki writes 1.0 where JavaScript writes 1.
const comparable = (r: any) => ({ ...r, data: JSON.parse(r.data || '{}') });
const decksOf = async (db: Db) => {
  const out: Record<string, { preset: number; newLimit: number | null; reviewLimit: number | null; desiredRetention: number | null }> = {};
  for (const d of await db.all<{ id: number; kind: Uint8Array }>('SELECT id, kind FROM decks NOT INDEXED')) {
    const k = readDeckKind(d.kind);
    if (!k) continue;
    // Anki's legacy deck keeps its retention as a whole percentage.
    out[String(d.id)] = { preset: k.configId, newLimit: k.newLimit ?? null, reviewLimit: k.reviewLimit ?? null, desiredRetention: k.desiredRetention === undefined ? null : Math.round(k.desiredRetention * 100) };
  }
  return out;
};

/** A deck's id and its subdecks'. */
async function withSubdecks(db: Db, id: number): Promise<number[]> {
  const all = await db.all<{ id: number; name: string }>('SELECT id, name FROM decks NOT INDEXED');
  const name = all.find((d) => d.id === id)!.name;
  return all.filter((d) => d.name === name || d.name.startsWith(`${name}\x1f`)).map((d) => d.id);
}

describe('presets in the kept collection, as Anki writes them', () => {
  for (const v of VECTORS.cases) {
    it(v.name, async () => {
      const db = await kept(v.setup);
      const scm = (await db.first<{ scm: number }>('SELECT scm FROM col'))!.scm;
      const move = { reschedule: v.reschedule, today: v.today, nextDayStartSecs: v.nextDayAt };
      const result = v.remove
        ? await removeAnkiPreset(db, v.remove, move, NOW)
        : await moveDecksToPreset(db, v.subdecks ? await withSubdecks(db, v.target) : [v.target], v.preset, move, NOW, v.subdecks ? { ownFrom: v.target } : {});
      expect(result).not.toBeNull();
      const rows = await db.all<any>('SELECT id, did, odid, odue, type, queue, due, ivl, left, reps, data FROM cards ORDER BY id');
      expect(rows.map(comparable)).toEqual(v.rows.map(comparable));
      expect(await db.all<any>('SELECT cid, usn, ease, ivl, lastIvl, factor, time, type FROM revlog WHERE type = 5 ORDER BY id')).toEqual(v.revlog);
      const decks = await decksOf(db);
      for (const [id, d] of Object.entries(v.decks)) {
        // Removing a preset in Anki also copies the open deck's own limits onto the decks it moves; Franki keeps theirs.
        if (v.remove) expect(decks[id].preset).toBe(d.preset);
        else expect(decks[id]).toEqual(d);
      }
      expect((await db.all<{ id: number }>('SELECT id FROM deck_config ORDER BY id')).map((r) => r.id)).toEqual(v.presets);
      expect((await db.first<{ scm: number }>('SELECT scm FROM col'))!.scm !== scm).toBe(v.schemaChanged);
      db.close();
    });
  }
});

describe('making, renaming and listing presets', () => {
  it("adds Anki's own new preset, or a copy of another, under a new id, marked unsent", async () => {
    const db = await kept();
    expect(Buffer.from(ankiDefaultConfig()).toString('hex')).toBe(VECTORS.defaultConfig);
    const added = (await addAnkiPreset(db, 'Verbs', null, NOW))!;
    const cloned = (await addAnkiPreset(db, 'Thai copy', THAI_PRESET, NOW))!;
    expect(added).toBe(NOW.getTime());
    expect(cloned).toBe(NOW.getTime() + 1);
    const row = (id: number) => db.first<{ name: string; usn: number; config: Uint8Array }>('SELECT name, usn, config FROM deck_config WHERE id = ?', id);
    expect(await row(added)).toMatchObject({ name: 'Verbs', usn: -1 });
    expect(Buffer.from((await row(added))!.config).toString('hex')).toBe(VECTORS.defaultConfig);
    expect((await row(cloned))!.config).toEqual((await row(THAI_PRESET))!.config);
    expect((await db.first<{ mod: number }>('SELECT mod FROM col'))!.mod).toBe(NOW.getTime());
    expect(await addAnkiPreset(db, 'Gone', 12345, NOW)).toBeNull();
    db.close();
  });

  it('renames a preset, and lists each with the decks on it', async () => {
    const db = await kept();
    expect(await renameAnkiPreset(db, THAI_PRESET, 'Thai', NOW)).toBe(true);
    expect(await renameAnkiPreset(db, 12345, 'x', NOW)).toBe(false);
    expect(await readAnkiPresets(db)).toEqual([
      { id: DEFAULT_PRESET_ID, name: 'Default', decks: ['👅 Languages', '🧠 Trivia', 'Default'] },
      { id: THAI_PRESET, name: 'Thai', decks: ['👅 Languages::🐘 ภาษาไทย'] },
    ]);
    db.close();
  });

  it("refuses to remove Anki's Default preset", async () => {
    const db = await kept();
    await expect(removeAnkiPreset(db, DEFAULT_PRESET_ID, { reschedule: false, today: 0, nextDayStartSecs: 0 }, NOW)).rejects.toThrow("can't be removed");
    db.close();
  });
});

describe("a learning card's steps left when the steps change (rslib's new_remaining_steps)", () => {
  it('keeps the card at the step it had reached', () => {
    // One step left of 1m 10m, the 1m step passed: on 1m 5m 10m 30m, the three after 1m are left (as Anki's vector has it).
    expect(remainingStepsAfter(1, [1, 10], [1, 5, 10, 30])).toBe(3);
    expect(remainingStepsAfter(2, [1, 10], [1, 5, 10, 30])).toBe(4);
    expect(remainingStepsAfter(1, [1, 10], [1, 10])).toBeUndefined();
    // At least one step stays, and Anki's old "today" thousands are read past.
    expect(remainingStepsAfter(1001, [1, 10], [30])).toBeUndefined();
    expect(remainingStepsAfter(3, [], [1, 10])).toBeUndefined();
  });
});
