import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { writeDeckCollection } from '../../src/anki/apkgExport';
import { mergeDeckPackage } from '../../src/anki/apkgMerge';
import { readPackage, writePackage } from '../../src/anki/package';
import { bytesSource, fileSource, memorySink, writeBytes } from '../support/bytes';
import { nodeSyncDb } from '../support/syncDb';
import { unicaseExtension } from '../support/unicase';

const DIR = join(__dirname, '..', 'fixtures', 'anki');
/** A copy of the fixture with studied, suspended and leech-tagged cards and a subdeck, and Anki's export of "🧠 Trivia" from it (make-apkg-export.py). */
const SOURCE = join(DIR, 'export-source.anki2');
const VECTORS = JSON.parse(readFileSync(join(DIR, 'apkg-export-vectors.json'), 'utf8'));
const MEDIA = join(DIR, 'collection.media');
const NOW = new Date(2026, 10, 28, 12);
/**
 * The notes Anki's export holds. Franki's holds one more: Peru, whose card "Filtered Deck 1" borrowed from 🧠 Trivia.
 * Anki's export leaves it out; Franki's brings it home.
 */
const ANKI_GUIDS = new Set(Object.keys(VECTORS.withScheduling.notes));

const opened: { close(): void }[] = [];
afterEach(() => { while (opened.length) opened.pop()!.close(); });

async function exportTrivia(withScheduling: boolean, deck = '🧠 Trivia') {
  const dir = mkdtempSync(join(tmpdir(), 'apkg-export-'));
  const kept = join(dir, 'collection.anki2');
  copyFileSync(SOURCE, kept);
  const db = await nodeSyncDb(kept, { unicase: true });
  opened.push(db);
  const outPath = join(dir, 'deck.anki2');
  const result = await writeDeckCollection(db, outPath, deck, { withScheduling, now: NOW, hasMedia: (name) => ['flag.svg', 'hello.mp3', 'unused.png'].includes(name) });
  const out = await nodeSyncDb(outPath, { unicase: true });
  opened.push(out);
  return { db, out, outPath, result, dir };
}

type Card = { guid: string; ord: number; deck: string; type: number; queue: number; due: number; ivl: number; factor: number; reps: number; lapses: number; left: number; flags: number; data: string };

async function cardsOf(out: Awaited<ReturnType<typeof exportTrivia>>['out']): Promise<Card[]> {
  return out.all<Card>(
    "SELECT n.guid, c.ord, replace(d.name, char(31), '::') AS deck, c.type, c.queue, c.due, c.ivl, c.factor, c.reps, c.lapses, c.left, c.flags, c.data "
    + 'FROM cards c JOIN notes n ON n.id = c.nid JOIN decks d ON d.id = c.did ORDER BY n.guid, c.ord',
  );
}

describe.skipIf(!unicaseExtension())("exporting a deck as Anki's deck package export does", () => {
  for (const withScheduling of [true, false]) {
    const want = withScheduling ? VECTORS.withScheduling : VECTORS.withoutScheduling;
    it(`holds what Anki's export holds, ${withScheduling ? 'with' : 'without'} scheduling`, async () => {
      const { out, result } = await exportTrivia(withScheduling);
      const cards = (await cardsOf(out)).map((c) => ({ ...c }));
      // Every card Anki's export has, as Anki wrote it; plus the borrowed card, home in 🧠 Trivia.
      const ours = cards.filter((c) => ANKI_GUIDS.has(c.guid));
      expect(ours).toEqual(want.cards);
      const extra = cards.filter((c) => !ANKI_GUIDS.has(c.guid));
      expect(extra).toHaveLength(1);
      expect(extra[0]).toMatchObject({ deck: '🧠 Trivia', ...(withScheduling ? { type: 2, queue: 2 } : { type: 0, queue: 0, reps: 0 }) });
      const notes = await out.all<{ guid: string; tags: string; mod: number }>('SELECT guid, tags, mod FROM notes');
      expect(Object.fromEntries(notes.filter((r) => ANKI_GUIDS.has(r.guid)).map((r) => [r.guid, { tags: r.tags, mod: r.mod }]))).toEqual(want.notes);
      const revlog = (await out.first<{ c: number }>('SELECT COUNT(*) AS c FROM revlog WHERE cid IN (SELECT c.id FROM cards c JOIN notes n ON n.id = c.nid)'))!.c;
      // The borrowed card's own past answers come with it, with scheduling.
      const borrowedRevlog = withScheduling ? (await out.first<{ c: number }>('SELECT COUNT(*) AS c FROM revlog r JOIN cards c ON c.id = r.cid JOIN notes n ON n.id = c.nid WHERE n.guid NOT IN (' + [...ANKI_GUIDS].map(() => '?').join(',') + ')', ...ANKI_GUIDS))!.c : 0;
      expect(revlog - borrowedRevlog).toBe(want.revlog);
      expect((await out.all<{ name: string }>('SELECT name FROM decks NOT INDEXED')).map((d) => d.name.split('\x1f').join('::')).sort()).toEqual(want.decks);
      expect((await out.all<{ name: string }>('SELECT name FROM notetypes NOT INDEXED')).map((t) => t.name).sort()).toEqual(want.noteTypes);
      const config = Object.fromEntries((await out.all<{ KEY: string; val: Uint8Array }>("SELECT KEY, val FROM config WHERE KEY != 'curModel'")).map((r) => [r.KEY, JSON.parse(new TextDecoder().decode(r.val))]));
      expect(config).toEqual(want.config);
      expect(result.media).toEqual(want.media);
      expect(result).toMatchObject({ notes: notes.length, cards: cards.length });
    });
  }

  it("takes a subdeck with the decks above it, and nothing of any other deck", async () => {
    const { out, outPath, result } = await exportTrivia(false, '🧠 Trivia::Capitals');
    expect((await out.all<{ name: string }>('SELECT name FROM decks NOT INDEXED')).map((d) => d.name.split('\x1f').join('::')).sort())
      .toEqual(['Default', '🧠 Trivia', '🧠 Trivia::Capitals']);
    expect(result).toMatchObject({ notes: 1, cards: 1, media: [] });
    out.close();
    opened.pop();
    // Vacuumed: no other deck's words are left in the file's free pages.
    const bytes = readFileSync(outPath);
    for (const word of ['หนังสือ', 'Capital of Chile', 'Santiago']) expect(bytes.includes(Buffer.from(word))).toBe(false);
  });

  it("refuses a deck the collection doesn't have", async () => {
    await expect(exportTrivia(true, 'Nowhere')).rejects.toThrow("isn't in your Anki collection");
  });

  it('comes back unchanged when Franki imports its own package into the collection it came from', async () => {
    const { db, out, outPath, result } = await exportTrivia(true);
    out.close();
    opened.pop();
    const before = await db.all('SELECT * FROM notes ORDER BY id');
    const plan = await mergeDeckPackage(db, outPath, { now: NOW, dayStartsAtHour: 4 });
    expect(plan).toMatchObject({ newNotes: 0, updated: 0, cardsForNotesHere: 0, updatedNoteTypes: [], alreadyHere: result.notes });
    expect(await db.all('SELECT * FROM notes ORDER BY id')).toEqual(before);
    // Packed for Anki. FRANKI_VERIFY_OUT keeps it for tests/fixtures/anki/verify-deck-package.py.
    const sink = memorySink();
    await writePackage(sink, async () => fileSource(outPath), result.media.map((name) => ({ name, open: async () => bytesSource(readFileSync(join(MEDIA, name)), 64 * 1024) })));
    const back = await readPackage(bytesSource(sink.bytes(), 64 * 1024), { collection: async () => memorySink(), media: async () => memorySink() });
    expect(back.hasCollection).toBe(true);
    expect([...back.mediaNames].sort()).toEqual(result.media);
    if (process.env.FRANKI_VERIFY_OUT) {
      writeBytes(process.env.FRANKI_VERIFY_OUT, sink.bytes());
      const pkgDb = await nodeSyncDb(outPath, { unicase: true });
      const expectJson = { notes: result.notes, cards: await cardsOf(pkgDb), revlog: (await pkgDb.first<{ c: number }>('SELECT COUNT(*) AS c FROM revlog'))!.c, media: result.media };
      pkgDb.close();
      writeBytes(`${process.env.FRANKI_VERIFY_OUT}.expect.json`, new TextEncoder().encode(JSON.stringify(expectJson)));
    }
  });
});
