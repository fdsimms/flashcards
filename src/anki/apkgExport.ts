import { Refusal } from '../core/failure';
import { mediaNamesIn } from './apkgMerge';
import { readDeckKind } from './collection';
import { utf8Decode, utf8Encode } from './protobuf';
import type { SqlValue, SyncDb } from './sync/collectionSync';
import { parseJson, stringifyJson } from './sync/json';
import { decodeEntities } from './sync/noteFields';
import { queueForType } from './writeback';

/**
 * A deck, with its subdecks, as a deck package (.apkg) for Anki, AnkiMobile or AnkiDroid to import, made
 * from the kept collection as Anki's own "Anki Deck Package" export makes one (rslib/src/import_export/
 * package/apkg/export): the deck's notes and cards, the note types and presets they use, the decks above
 * it so its name holds, and Anki's default collection settings. With `withScheduling`, every card keeps
 * its schedule and review log; without, every card is new again at its original position and the notes
 * lose their leech and marked tags, for giving the deck to someone else.
 *
 * It's made by copying the collection (`VACUUM INTO`, which also takes the answers still in its
 * write-ahead log) and deleting everything else from the copy, then vacuuming it, so nothing of another
 * deck is left in its free pages. What Anki's export holds for the same deck:
 * tests/fixtures/anki/make-apkg-export.py; verify-deck-package.py imports Franki's with Anki itself.
 *
 * One difference, on purpose: a card a filtered deck has borrowed is exported in its home deck, with its
 * own due, as Anki's Empty would send it back. Anki's export leaves such a card out, and with it its note,
 * which would take a word out of the deck for as long as a filtered deck held it.
 */

/** A deck that can't be exported as a package, with what to do about it. */
export class DeckExportRefused extends Refusal {}

export interface DeckExport {
  notes: number;
  cards: number;
  /** The media files the deck's notes and note types use that are here, to pack with it. */
  media: string[];
}

type Row = Record<string, SqlValue>;
const n = (v: SqlValue): number => Number(v);
const fold = (s: string) => s.toLowerCase();

/** The collection settings Anki's export writes into a new package (its defaults), but for `creationOffset`, which is the source's. */
const PACKAGE_CONFIG: [string, unknown][] = [
  ['activeDecks', [1]], ['addToCur', true], ['collapseTime', 1200], ['curDeck', 1], ['dayLearnFirst', false], ['dueCounts', true],
  ['estTimes', true], ['newSpread', 0], ['nextPos', 1], ['sched2021', true], ['schedVer', 2], ['sortBackwards', false],
  ['sortType', 'noteFld'], ['timeLim', 0],
];

/** Tags Anki's export takes off a note when it leaves the scheduling behind. */
const SCHEDULING_TAGS = new Set(['leech', 'marked']);

/** The collection's decks that are `deck` ("A::B") or under it, as the export takes them. */
function deckTree<T extends { name: string }>(decks: T[], deck: string): T[] {
  const wanted = fold(deck.split('::').join('\x1f'));
  return decks.filter((d) => fold(d.name) === wanted || fold(d.name).startsWith(`${wanted}\x1f`));
}

/** Whether the collection has `deck`, so it can be exported as a deck package (`writeDeckCollection`'s own test). */
export async function collectionHasDeck(db: SyncDb, deck: string): Promise<boolean> {
  return deckTree(await db.all<{ name: string }>('SELECT name FROM main.decks NOT INDEXED'), deck).length > 0;
}

/**
 * Writes `deck` (an "A::B" name) and its subdecks from the collection on `db` into a new collection file
 * at `outPath`, ready to be packed with `writePackage`. Refused when the collection has no such deck or
 * it holds no cards. `hasMedia` says whether a media file is here, so only those are listed.
 */
export async function writeDeckCollection(
  db: SyncDb,
  outPath: string,
  deck: string,
  opts: { withScheduling: boolean; now: Date; hasMedia: (name: string) => boolean },
): Promise<DeckExport> {
  const decks = await db.all<{ id: number; name: string; kind: Uint8Array }>('SELECT id, name, kind FROM main.decks NOT INDEXED');
  const tree = deckTree(decks, deck);
  if (!tree.length) throw new DeckExportRefused(`"${deck}" isn't in your Anki collection, so it can't go into a deck package. Export its notes as text instead.`);
  // A filtered deck in the tree holds borrowed cards, which go home: only the normal decks are the deck's own.
  const own = tree.filter((d) => readDeckKind(d.kind));
  const ownIds = own.map((d) => n(d.id));
  // The decks above it, so "A::B" comes in under A, as Anki's export includes them; and Default, which every collection has.
  const parts = deck.split('::');
  const above = parts.slice(0, -1).map((_, i) => fold(parts.slice(0, i + 1).join('\x1f')));
  const keepDecks = [...new Set([1, ...ownIds, ...decks.filter((d) => above.includes(fold(d.name))).map((d) => n(d.id))])];

  await db.run('VACUUM main INTO ?', outPath);
  await db.run('ATTACH DATABASE ? AS out', outPath);
  try {
    const inList = (ids: number[]) => `(${ids.map(Number).join(',')})`;
    // ---- cards: the deck's own, by home deck; one a filtered deck borrowed comes home ----
    await db.run(`DELETE FROM out.cards WHERE (CASE WHEN odid != 0 THEN odid ELSE did END) NOT IN ${inList(ownIds)}`);
    const borrowed = await db.all<Row>('SELECT id, type, odue, due, odid, queue FROM out.cards WHERE odid != 0');
    for (const c of borrowed) {
      const due = n(c.odue) !== 0 ? n(c.odue) : n(c.due);
      const queue = n(c.queue) >= 0 ? queueForType(n(c.type), due) : n(c.queue);
      await db.run('UPDATE out.cards SET did = ?, due = ?, queue = ?, odid = 0, odue = 0 WHERE id = ?', c.odid, due, queue, c.id);
    }
    const cardCount = n((await db.first<{ c: number }>('SELECT COUNT(*) AS c FROM out.cards'))!.c);
    if (!cardCount) throw new DeckExportRefused(`"${deck}" has no cards to export.`);
    await db.run('DELETE FROM out.notes WHERE id NOT IN (SELECT nid FROM out.cards)');
    await db.run(opts.withScheduling ? 'DELETE FROM out.revlog WHERE cid NOT IN (SELECT id FROM out.cards)' : 'DELETE FROM out.revlog');
    await db.run('DELETE FROM out.graves');
    await db.run('DELETE FROM out.tags');

    // ---- without scheduling: every card new again, as Anki's export resets it ----
    if (!opts.withScheduling) await resetScheduling(db);

    // ---- decks, their presets, and the note types the notes use ----
    await db.run(`DELETE FROM out.decks WHERE id NOT IN ${inList(keepDecks)}`);
    const configIds = new Set([1]);
    for (const d of decks.filter((x) => keepDecks.includes(n(x.id)))) {
      const kind = readDeckKind(d.kind);
      if (kind) configIds.add(kind.configId);
    }
    await db.run(`DELETE FROM out.deck_config WHERE id NOT IN ${inList([...configIds])}`);
    const usedTypes = (await db.all<{ mid: number }>('SELECT DISTINCT mid FROM out.notes')).map((r) => n(r.mid));
    await db.run(`DELETE FROM out.notetypes WHERE id NOT IN ${inList(usedTypes)}`);
    await db.run(`DELETE FROM out.fields WHERE ntid NOT IN ${inList(usedTypes)}`);
    await db.run(`DELETE FROM out.templates WHERE ntid NOT IN ${inList(usedTypes)}`);

    // ---- the collection's settings: Anki's defaults, not this one's ----
    const offset = await db.first<{ val: Uint8Array }>("SELECT val FROM main.config WHERE KEY = 'creationOffset'");
    await db.run('DELETE FROM out.config');
    const config: [string, Uint8Array][] = [
      ...PACKAGE_CONFIG.map(([k, v]) => [k, utf8Encode(JSON.stringify(v))] as [string, Uint8Array]),
      ['creationOffset', offset?.val ?? utf8Encode('0')],
      ['curModel', utf8Encode(String(usedTypes[0] ?? 1))],
    ];
    for (const [key, val] of config) await db.run('INSERT INTO out.config (KEY, usn, mtime_secs, val) VALUES (?, 0, 0, ?)', key, val);
    const nowMs = opts.now.getTime();
    await db.run('UPDATE out.col SET mod = ?, scm = ?, usn = 0, ls = 0', nowMs, nowMs);

    // ---- media: what the notes and their note types name ----
    const names = new Set<string>();
    for (const r of await db.all<{ flds: string }>('SELECT flds FROM out.notes')) {
      for (const name of mediaNamesIn(r.flds)) names.add(name);
    }
    // A note type's own files (a font in its styling) start with "_", as Anki's export gathers them.
    for (const r of await db.all<{ config: Uint8Array }>('SELECT config FROM out.notetypes UNION ALL SELECT config FROM out.templates')) {
      for (const m of utf8Decode(r.config).matchAll(/\b_[^\s"'()<>\\/]+\.[A-Za-z0-9]+/g)) names.add(m[0]);
    }
    const media = [...names].map((name) => (opts.hasMedia(name) ? name : opts.hasMedia(decodeEntities(name)) ? decodeEntities(name) : '')).filter(Boolean);

    const notes = n((await db.first<{ c: number }>('SELECT COUNT(*) AS c FROM out.notes'))!.c);
    // Deleted rows stay in the file's free pages until it's rebuilt: nothing of another deck goes with it.
    await db.run('VACUUM out');
    return { notes, cards: cardCount, media: [...new Set(media)].sort() };
  } finally {
    await db.run('DETACH DATABASE out');
  }
}

/**
 * Every card new again as Anki's export without scheduling leaves it: at its original position (`pos` in
 * its data) or, for one with none kept, the next of the collection's positions; no ease, interval, reps,
 * lapses or flag; the memory state (`s`, `d`) and position taken out of its data. Notes lose their leech
 * and marked tags.
 */
async function resetScheduling(db: SyncDb): Promise<void> {
  const next = await db.first<{ val: Uint8Array }>("SELECT val FROM main.config WHERE KEY = 'nextPos'");
  let nextPos = next ? Number(utf8Decode(next.val)) || 1 : 1;
  for (const c of await db.all<{ id: number; type: number; due: number; data: string }>('SELECT id, type, due, data FROM out.cards ORDER BY id')) {
    let data: Record<string, unknown> = {};
    try { const parsed = c.data ? parseJson(c.data) : {}; if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed as Record<string, unknown>; } catch { /* unreadable: left out */ }
    const pos = typeof data.pos === 'number' ? data.pos : undefined;
    const due = pos ?? (n(c.type) === 0 ? n(c.due) : nextPos++);
    delete data.pos; delete data.s; delete data.d;
    await db.run(
      'UPDATE out.cards SET type = 0, queue = 0, due = ?, ivl = 0, factor = 0, reps = 0, lapses = 0, left = 0, odue = 0, odid = 0, flags = 0, data = ? WHERE id = ?',
      due, stringifyJson(data), c.id,
    );
  }
  for (const r of await db.all<{ id: number; tags: string }>('SELECT id, tags FROM out.notes')) {
    const tags = r.tags.split(' ').filter(Boolean);
    const kept = tags.filter((t) => !SCHEDULING_TAGS.has(t.toLowerCase()));
    if (kept.length !== tags.length) await db.run('UPDATE out.notes SET tags = ? WHERE id = ?', kept.length ? ` ${kept.join(' ')} ` : '', r.id);
  }
}
