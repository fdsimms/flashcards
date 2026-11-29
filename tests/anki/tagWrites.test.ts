import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { clearUnusedAnkiTags, removeAnkiTags, renameAnkiTag, unusedAnkiTags } from '../../src/anki/tagWrites';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURES = join(__dirname, '..', 'fixtures', 'anki');
const NOW = new Date(2026, 10, 11, 12);
/** What Anki 26.09 does to the same notes and tag list (make-upkeep-vectors.py). */
const V = JSON.parse(readFileSync(join(FIXTURES, 'upkeep-vectors.json'), 'utf8'));

async function kept() {
  const dir = mkdtempSync(join(tmpdir(), 'tagwrites-'));
  copyFileSync(join(FIXTURES, 'collection.anki2'), join(dir, 'collection.anki2'));
  const db = await nodeSyncDb(join(dir, 'collection.anki2'), { unicase: true });
  for (const sql of V.setup) await db.run(sql);
  return db;
}
type Db = Awaited<ReturnType<typeof kept>>;
const tagsOf = async (db: Db) => Promise.all((V.nids as number[]).map(async (nid) => (await db.first<{ tags: string }>('SELECT tags FROM notes WHERE id = ?', nid))!.tags.split(' ').filter(Boolean)));
const registered = async (db: Db) => (await db.all<{ tag: string }>('SELECT tag FROM tags')).map((r) => r.tag).sort();

describe('tag upkeep in the kept collection, as Anki writes it', () => {
  for (const c of V.cases.filter((x: { kind: string }) => ['rename', 'remove', 'clearUnused'].includes(x.kind))) {
    it(c.name, async () => {
      const db = await kept();
      const count = c.kind === 'rename' ? await renameAnkiTag(db, c.old, c.new, NOW)
        : c.kind === 'remove' ? await removeAnkiTags(db, c.tags, NOW)
          : await clearUnusedAnkiTags(db, NOW);
      expect(count).toBe(c.count);
      expect(await tagsOf(db)).toEqual(c.notes.map((n: { tags: string[] }) => n.tags));
      expect(await registered(db)).toEqual([...c.registered].sort());
      if (c.kind !== 'clearUnused') {
        const changed = await db.all<{ usn: number }>(`SELECT usn FROM notes WHERE id IN (${V.nids.join(',')}) AND mod = ?`, Math.floor(NOW.getTime() / 1000));
        expect(changed.length).toBe(c.count);
        expect(changed.every((r) => r.usn === -1)).toBe(true);
      }
      db.close();
    });
  }

  it('lists the tags no note has before clearing them', async () => {
    const db = await kept();
    expect((await unusedAnkiTags(db)).sort()).toEqual(['orphan::child', 'stale']);
    db.close();
  });
});
