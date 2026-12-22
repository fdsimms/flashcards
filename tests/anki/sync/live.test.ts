import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { keptSql } from '../../../src/anki/attachedSql';
import { buildExport } from '../../../src/anki/collection';
import { deckAndParents, studiedDelta, withStudied, type DeckStatsRow } from '../../../src/anki/deckStats';
import { decodeMessage, int, uint } from '../../../src/anki/protobuf';
import { SyncClient } from '../../../src/anki/sync/client';
import {
  downloadCollection, markDownloaded, prepareForUpload, syncCollection, uploadCollection,
} from '../../../src/anki/sync/collectionSync';
import { PENDING_DELETION, pullMedia, syncMedia, type MediaState } from '../../../src/anki/sync/mediaSync';
import { sha1Hex } from '../../../src/anki/sha1';
import { addAnkiNote, ankiDeckId, ankiNoteType, deleteAnkiNotes, editAnkiNote, moveAnkiNote } from '../../../src/anki/noteWrites';
import {
  CARD_ROW_SQL, CARD_STATE_SQL, CARD_STATE_UPDATE_SQL, CARD_UPDATE_SQL, COL_MODIFIED_SQL, REVLOG_INSERT_SQL, ankiDayNumber, cardStateParams, cardUpdate, cardUpdateParams, nextRevlogId, revlogEntry, revlogParams,
} from '../../../src/anki/writeback';
import { ankiCollapsedDecks, setAnkiDeckCollapsed } from '../../../src/anki/deckWrites';
import { setAnkiNoteTypeLook } from '../../../src/anki/notetypeWrites';
import { readAnkiDeckRef, setAnkiPresetMore } from '../../../src/anki/presetWrites';
import { addAnkiPresetFor } from '../../../src/anki/presetEdits';
import { cardRequirements } from '../../../src/core/noteTypeEdits';
import { addAnkiDeck, removeAnkiDeck, renameAnkiDeck } from '../../../src/anki/deckEdits';
import { review } from '../../../src/core/scheduler';
import type { Card, NoteType } from '../../../src/core/types';
import { importAnkiJson } from '../../../src/import/ankiJson';
import { ANKI_PYTHON, ankiDevice, ankiIntegrity, startAnkiServer, type AnkiServer } from '../../support/ankiServer';
import { readCollectionRows } from '../../support/ankiRows';
import { comparable } from '../../support/protoCompare';
import { nodePost, nodeSyncDb } from '../../support/syncDb';
import { sqliteWithUnicase, unicaseExtension } from '../../support/unicase';

/**
 * Franki's sync against Anki's real sync server, with Anki's own client (sync-device.py) on two
 * more devices: "desktop", where changes are made, and "phone", which takes them in by sync as
 * Franki does. After each step Franki has to hold exactly the rows Anki's own merge left on the
 * phone, every table, and its collection has to pass Anki's integrity check.
 *
 * Twice: with Anki's collation (a build with modules/anki-unicase), where decks, deck options,
 * note types and tags are merged in place, and without it (an older build), where those changes
 * end in a full download.
 *
 * Needs the `anki` Python package: FRANKI_ANKI_PYTHON=<venv>/bin/python npx vitest run
 * tests/anki/sync/live.test.ts. Skipped otherwise (CI doesn't have it).
 */

const FIXTURE = join(__dirname, '..', '..', 'fixtures', 'anki', 'collection.anki2');

function franki(server: AnkiServer, collated: boolean) {
  const dir = mkdtempSync(join(tmpdir(), 'franki-'));
  const kept = join(dir, 'collection.anki2');
  copyFileSync(FIXTURE, kept);
  const mediaDir = join(dir, 'media');
  let hkey = '';
  const media = new Map<string, string>();
  const pending = new Map<string, string>();
  let mediaUsn = 0;
  const client = () => new SyncClient(server.url, hkey, nodePost);
  const withDb = async <T,>(fn: (db: Awaited<ReturnType<typeof nodeSyncDb>>) => Promise<T>) => {
    const db = await nodeSyncDb(kept, { unicase: collated });
    try { return await fn(db); } finally { db.close(); }
  };
  return {
    kept,
    async login() { hkey = await SyncClient.login(server.url, 'user', 'pass', nodePost); },
    sync: () => withDb((db) => syncCollection(db, client())),
    async download() {
      const parts: Uint8Array[] = [];
      await downloadCollection(client(), (c) => { parts.push(c); });
      writeFileSync(kept, Buffer.concat(parts));
      await withDb(markDownloaded);
    },
    async upload() {
      await withDb((db) => prepareForUpload(db));
      await uploadCollection(client(), new Uint8Array(readFileSync(kept)));
    },
    /** Answers one card the way the Review screen does (writeback.ts), on the kept collection. */
    async answer(pick: (c: Card) => boolean, rating: 1 | 2 | 3 | 4, now = new Date()) {
      const cards = importAnkiJson(buildExport(await readCollectionRows(kept))).cards;
      const before = cards.find(pick)!;
      const after: Card = { ...before, sched: review(before.sched, rating, now).sched };
      const cid = Number(before.ankiId);
      return withDb(async (db) => {
        const row = (await db.first<any>(CARD_ROW_SQL, cid))!;
        const crt = (await db.first<{ crt: number }>('SELECT crt FROM col'))!.crt;
        const id = nextRevlogId(now.getTime(), (await db.first<{ m: number }>('SELECT MAX(id) AS m FROM revlog'))!.m);
        const clock = { crt, dayStartsAtHour: 4 };
        const decks = deckAndParents(await db.all<DeckStatsRow>('SELECT id, name, mtime_secs, usn, common FROM decks NOT INDEXED'), row.did);
        await db.transaction(async () => {
          await db.run(CARD_UPDATE_SQL, ...cardUpdateParams(cardUpdate(after, row, { clock, now }), cid));
          await db.run(REVLOG_INSERT_SQL, ...revlogParams(revlogEntry(before, after, rating, { id, cid, previousIvl: row.ivl, now, takenMs: 4000 })));
          // Stamped with the clock, as Anki's set_modified does, even for an answer dated earlier.
          const today = ankiDayNumber(Math.floor(now.getTime() / 1000), clock);
          for (const d of decks) {
            await db.run('UPDATE decks SET common = ?, mtime_secs = ?, usn = -1 WHERE id = ?', withStudied(d.common, today, studiedDelta(row, 4000)), Math.floor(Date.now() / 1000), d.id);
          }
          await db.run(COL_MODIFIED_SQL, now.getTime());
        });
        return { cid, revlogId: id, did: Number(row.did), today: ankiDayNumber(Math.floor(now.getTime() / 1000), clock) };
      });
    },
    /** Collapses or expands a deck as the deck list does (setAnkiDeckCollapsed), and reads them back. */
    collapse: (name: string, collapsed: boolean) => withDb((db) => setAnkiDeckCollapsed(db, name, collapsed, new Date())),
    collapsed: () => withDb(ankiCollapsedDecks),
    /** Sets a preset's new card order as Anki options' Display order does (setAnkiPresetMore). */
    setNewMix: (preset: number, mix: number) => withDb((db) => setAnkiPresetMore(db, preset, { newMix: mix }, new Date())),
    /** Makes a preset with Anki's defaults and moves a deck to it, as the Presets page's New preset does (addAnkiPresetFor). */
    addPresetFor: (name: string, deck: string) => withDb(async (db) => {
      const ref = (await readAnkiDeckRef(db, deck))!;
      return addAnkiPresetFor(db, name, null, ref.id, { reschedule: false, today: 0, nextDayStartSecs: Math.floor(Date.now() / 1000) }, new Date());
    }),
    /** Changes a note type's templates and styling as the Note type screen does (setAnkiNoteTypeLook). */
    async editNoteType(name: string, edit: (nt: NoteType) => NoteType) {
      const nt = edit(importAnkiJson(buildExport(await readCollectionRows(kept))).noteTypes!.find((t) => t.name === name)!);
      return withDb((db) => setAnkiNoteTypeLook(db, name, { templates: nt.templates, css: nt.css, reqs: cardRequirements(nt) }, new Date()));
    },
    /** Suspends, buries and flags cards as the review menu does (setAnkiCardStates). */
    async setStates(changes: { pick: (c: Card) => boolean; state: { suspended: boolean; buried: boolean; flag: number } }[], now = new Date()) {
      const cards = importAnkiJson(buildExport(await readCollectionRows(kept))).cards;
      const cids: number[] = [];
      await withDb(async (db) => db.transaction(async () => {
        for (const { pick, state } of changes) {
          const cid = Number(cards.find((c) => pick(c) && !cids.includes(Number(c.ankiId)))!.ankiId);
          await db.run(CARD_STATE_UPDATE_SQL, ...cardStateParams((await db.first<any>(CARD_STATE_SQL, cid))!, state, now, cid));
          cids.push(cid);
        }
        await db.run(COL_MODIFIED_SQL, now.getTime());
      }));
      return cids;
    },
    mediaState(): MediaState {
      return {
        lastUsn: async () => mediaUsn,
        setLastUsn: async (u) => { mediaUsn = u; },
        recorded: async (n) => media.get(n),
        record: async (n, s) => { if (s) media.set(n, s); else media.delete(n); },
        pending: async () => new Map(pending),
        setPending: async (n, s) => { if (s) pending.set(n, s); else pending.delete(n); },
      };
    },
    mediaFolder() {
      mkdirSync(mediaDir, { recursive: true });
      return {
        exists: (n: string) => existsSync(join(mediaDir, n)),
        write: async (n: string, b: Uint8Array) => writeFileSync(join(mediaDir, n), b),
        remove: (n: string) => rmSync(join(mediaDir, n)),
        read: async (n: string) => (existsSync(join(mediaDir, n)) ? new Uint8Array(readFileSync(join(mediaDir, n))) : undefined),
      };
    },
    async pullMedia(serverMediaUsn: number) {
      return pullMedia(client(), this.mediaState(), this.mediaFolder(), serverMediaUsn);
    },
    async syncMedia(serverMediaUsn: number) {
      return syncMedia(client(), this.mediaState(), this.mediaFolder(), serverMediaUsn);
    },
    /** A file made here, as a recording is: written, and waiting to be sent. */
    async addMedia(name: string, text: string) {
      const bytes = new TextEncoder().encode(text);
      await this.mediaFolder().write(name, bytes);
      pending.set(name, sha1Hex(bytes));
    },
    pendingMedia: () => [...pending.keys()],
    /** A file Check Media found unused, deleted as it deletes one: gone here, its deletion waiting to be sent. */
    deleteMedia(name: string) {
      this.mediaFolder().remove(name);
      pending.set(name, PENDING_DELETION);
    },
    mediaFile: (n: string) => readFileSync(join(mediaDir, n), 'utf8'),
    /** Adds, edits and deletes notes as the note editor does (noteWrites.ts). */
    async editNotes() {
      return withDb(async (db) => {
        const now = new Date();
        const reversed = (await ankiNoteType(db, 'Basic (and reversed card)', ['Front', 'Back']))!;
        const deckId = (await ankiDeckId(db, '🧠 Trivia'))!;
        const added = await addAnkiNote(db, { noteType: reversed, deckId, fields: { Front: 'Capital of Uruguay?', Back: 'Montevideo' }, tags: ['geo::south-america', 'franki'], ords: [0, 1], now });
        const grown = await addAnkiNote(db, { noteType: reversed, deckId, fields: { Front: 'Capital of Paraguay?', Back: '' }, tags: [], ords: [0], now });
        await editAnkiNote(db, { nid: grown.nid, noteType: reversed, fields: { Front: 'Capital of Paraguay?', Back: 'Asunción' }, tags: ['geo'], ords: [0, 1], now });
        const victim = (await db.first<{ id: number }>("SELECT id FROM notes WHERE flds LIKE 'Capital of Bolivia?%'"))!.id;
        await deleteAnkiNotes(db, [victim], now);
        const moved = (await db.first<{ id: number }>("SELECT id FROM notes WHERE flds LIKE 'Capital of Chile?%'"))!.id;
        await moveAnkiNote(db, moved, (await ankiDeckId(db, '👅 Languages'))!, now);
        return { added: added.nid, grown: grown.nid, deleted: victim };
      });
    },
    /** Makes, renames and deletes decks as the deck list does (deckEdits.ts): one with a note in it, and one Anki had. */
    async editDecks() {
      return withDb(async (db) => {
        const now = new Date();
        await addAnkiDeck(db, 'Made::Here::Deck', now);
        await addAnkiDeck(db, 'Doomed', now);
        const reversed = (await ankiNoteType(db, 'Basic (and reversed card)', ['Front', 'Back']))!;
        const doomed = await addAnkiNote(db, { noteType: reversed, deckId: (await ankiDeckId(db, 'Doomed'))!, fields: { Front: 'gone', Back: 'soon' }, tags: [], ords: [0, 1], now });
        await renameAnkiDeck(db, 'Made', 'Remade::Inner', now);
        await removeAnkiDeck(db, 'Doomed', now);
        await removeAnkiDeck(db, '🧠 Trivia', now);
        return { doomedNote: doomed.nid };
      });
    },
    /** What the app would say a full download loses (ankiUnsentEdits), on a connection without the collation, as the app's own is. */
    async unsentEdits() {
      const db = await nodeSyncDb(kept);
      try { return Number((await db.first<{ n: number }>(keptSql('main').unsentEdits))!.n); } finally { db.close(); }
    },
    /** The rows sync-device.py's dump returns, read with Node's SQLite and Anki's collation. */
    async dump() {
      const db = await sqliteWithUnicase(kept);
      try {
        const rows = (sql: string) => db.prepare(sql).all() as Record<string, any>[];
        const b64 = (v: Uint8Array) => Buffer.from(v).toString('base64');
        return {
          cards: rows('SELECT * FROM cards ORDER BY id').map((r) => Object.values(r)),
          notes: rows('SELECT id, guid, mid, mod, usn, tags, flds, sfld, csum FROM notes ORDER BY id').map((r) => Object.values(r)),
          revlog: rows('SELECT * FROM revlog ORDER BY id').map((r) => Object.values(r)),
          decks: rows('SELECT id, name, mtime_secs, usn, common, kind FROM decks ORDER BY id').map((r) => [r.id, r.name, r.mtime_secs, r.usn, b64(r.common), b64(r.kind)]),
          deck_config: rows('SELECT id, name, mtime_secs, usn, config FROM deck_config ORDER BY id').map((r) => [r.id, r.name, r.mtime_secs, r.usn, b64(r.config)]),
          notetypes: rows('SELECT id, name, mtime_secs, usn, config FROM notetypes ORDER BY id').map((r) => [r.id, r.name, r.mtime_secs, r.usn, b64(r.config)]),
          fields: rows('SELECT ntid, ord, name, config FROM fields ORDER BY ntid, ord').map((r) => [r.ntid, r.ord, r.name, b64(r.config)]),
          templates: rows('SELECT ntid, ord, name, mtime_secs, usn, config FROM templates ORDER BY ntid, ord').map((r) => [r.ntid, r.ord, r.name, r.mtime_secs, r.usn, b64(r.config)]),
          tags: rows('SELECT tag, usn, collapsed FROM tags ORDER BY tag').map((r) => [r.tag, r.usn, r.collapsed]),
        };
      } finally {
        db.close();
      }
    },
  };
}

type Dump = Record<string, unknown[][]>;

/**
 * Card data JSON compared as values: Anki rewrites it with its own key order and number format.
 * A tag's usn is left out: a device registers a new tag with the server's usn at its own sync,
 * so it differs from one device to the next by Anki's own rule.
 */
function normalized(d: Dump, tables: string[]) {
  const out: Record<string, unknown> = {};
  for (const t of tables) {
    out[t] = t === 'cards' ? d.cards.map((c) => [...c.slice(0, 17), c[17] ? JSON.parse(String(c[17])) : {}])
      : t === 'tags' ? d.tags.map(([tag, , collapsed]) => [tag, collapsed])
        : d[t];
  }
  return out;
}

const ALL = ['cards', 'notes', 'revlog', 'decks', 'deck_config', 'notetypes', 'fields', 'templates', 'tags'];

for (const collated of [true, false]) {
  const run = !!ANKI_PYTHON && !!unicaseExtension();
  // In order: each step builds on the last. CI runs the suite shuffled, but skips this file.
  describe.skipIf(!run)(`sync with a real Anki server, ${collated ? 'with' : 'without'} Anki's collation`, { shuffle: false }, () => {
    let server: AnkiServer;
    let desktop: ReturnType<typeof ankiDevice>;
    let phone: ReturnType<typeof ankiDevice>;
    let me: ReturnType<typeof franki>;
    /** The phone takes in the same changes; Franki then holds exactly its rows, and passes Anki's check. */
    const expectSame = async (tables = ALL) => {
      phone.run('sync');
      expect(normalized(await me.dump(), tables)).toEqual(normalized(phone.run('dump').dump as Dump, tables));
      expect(ankiIntegrity(me.kept)).toEqual(['ok']);
      // All of it is on the server, so a download would lose nothing.
      expect(await me.unsentEdits()).toBe(0);
    };

    beforeAll(async () => {
      server = await startAnkiServer();
      desktop = ankiDevice(server, 'desktop');
      desktop.run('upload');
      phone = ankiDevice(server, 'phone');
      phone.run('download');
      me = franki(server, collated);
      await me.login();
    }, 60000);
    afterAll(() => server?.stop());

    it('refuses a wrong password', async () => {
      await expect(SyncClient.login(server.url, 'user', 'nope', nodePost)).rejects.toMatchObject({ kind: 'auth' });
    });

    it('asks for a full sync the first time, and the download is the server\'s collection', async () => {
      expect(await me.sync()).toMatchObject({ kind: 'fullSyncRequired', reason: 'schema', downloadOk: true });
      await me.download();
      expect(await me.sync()).toMatchObject({ kind: 'noChanges' });
      await expectSame();
    });

    it('takes in reviews, a new note and deck counts from Anki', async () => {
      const out = desktop.run('study', '2', '+', 'add-note', 'Default', '<b>caf&eacute;</b> &amp; more', 'back', '+', 'sync');
      expect(out.studied.length).toBeGreaterThan(0);
      expect(await me.sync()).toMatchObject({ kind: 'synced', received: true, sent: 0 });
      await expectSame();
    });

    it('sends its own answers, which Anki then has exactly, counted in its deck for the day', async () => {
      const { revlogId, did, today } = await me.answer((c) => c.sched.state === 0 && !c.suspended, 3);
      expect(await me.sync()).toMatchObject({ kind: 'synced', sent: 1 });
      desktop.run('sync');
      await expectSame();
      const dump = desktop.run('dump').dump;
      expect((dump.revlog as number[][]).map((r) => r[0])).toContain(revlogId);
      // Anki's daily limits read the deck's counts, so Anki doesn't offer the new card's place again.
      const common = decodeMessage(Buffer.from((dump.decks as any[][]).find((d) => d[0] === did)![4], 'base64'));
      expect([uint(common, 3), int(common, 4)]).toEqual([today, expect.any(Number)]);
      expect(int(common, 4)).toBeGreaterThanOrEqual(1);
    });

    it('when both answered, keeps both reviews and the newer card', async () => {
      await me.answer((c) => c.sched.state !== 0 && !c.suspended, 1, new Date(Date.now() - 60_000));
      desktop.run('study', '1', '+', 'sync');
      expect((await me.sync()).kind).toBe('synced');
      desktop.run('sync');
      await expectSame();
    });

    it('sends a suspend, a bury and a flag set in Franki, which Anki then has exactly', async () => {
      const none = { suspended: false, buried: false, flag: 0 };
      const [suspended, buried, flagged] = await me.setStates([
        { pick: (c) => c.sched.state === 2 && !c.suspended, state: { ...none, suspended: true } },
        { pick: (c) => c.sched.state === 0 && !c.suspended, state: { ...none, buried: true } },
        { pick: (c) => !c.suspended, state: { ...none, flag: 3 } },
      ]);
      expect(await me.sync()).toMatchObject({ kind: 'synced' });
      desktop.run('sync');
      await expectSame();
      // Anki's cards columns: queue is 7, flags 16.
      const theirs = new Map((desktop.run('dump').dump.cards as number[][]).map((c) => [c[0], c]));
      expect(theirs.get(suspended)![7]).toBe(-1);
      expect(theirs.get(buried)![7]).toBe(-3);
      expect(theirs.get(flagged)![16]).toBe(3);
      // And taken back off, as the note editor's Unsuspend, Unbury and Remove flag do.
      await me.setStates([
        { pick: (c) => c.ankiId === String(suspended), state: none },
        { pick: (c) => c.ankiId === String(buried), state: none },
        { pick: (c) => c.ankiId === String(flagged), state: none },
      ]);
      expect(await me.sync()).toMatchObject({ kind: 'synced' });
      desktop.run('sync');
      await expectSame();
      const back = new Map((desktop.run('dump').dump.cards as number[][]).map((c) => [c[0], c]));
      expect([back.get(suspended)![7], back.get(buried)![7], back.get(flagged)![16]]).toEqual([2, 0, 0]);
    });

    it('shares collapsed decks with Anki both ways, without a full sync', async () => {
      // Every deck Anki makes starts collapsed; expanding one here reaches Anki as a changed deck.
      expect(await me.collapse('🧠 Trivia', false)).toBe(true);
      expect(await me.sync()).toMatchObject({ kind: 'synced' });
      desktop.run('sync');
      await expectSame();
      // And one Anki expands comes here, written in place whether or not the collation is there.
      desktop.run('collapse-deck', '👅 Languages', '0', '+', 'sync');
      expect(await me.sync()).toMatchObject({ kind: 'synced', received: true });
      const mine = await me.collapsed();
      expect([mine.has('🧠 Trivia'), mine.has('👅 Languages'), mine.has('Default')]).toEqual([false, false, true]);
      await expectSame();
    });

    it("sends a preset's new card order set in Franki, which Anki then has exactly, with its other options", async () => {
      const before = (desktop.run('dump').dump as Dump).deck_config.find((r) => r[0] === 1)!;
      expect(await me.setNewMix(1, 1)).toBe(true);
      expect(await me.sync()).toMatchObject({ kind: 'synced' });
      desktop.run('sync');
      await expectSame();
      const after = (desktop.run('dump').dump as Dump).deck_config.find((r) => r[0] === 1)!;
      const was = comparable(before[4] as string);
      expect(comparable(after[4] as string)).toEqual({ ...was, 30: ['1'] });
    });

    it('sends a preset made in Franki and the deck moved to it, which Anki then has exactly', async () => {
      const deck = (desktop.run('dump').dump as Dump).decks.map((r) => String(r[1])).find((n) => n.includes('Trivia'))!.split('\x1f').join('::');
      const added = await me.addPresetFor('Made in Franki', deck);
      expect(added).not.toBeNull();
      expect(await me.sync()).toMatchObject({ kind: 'synced' });
      desktop.run('sync');
      await expectSame();
      const theirs = desktop.run('dump').dump as Dump;
      expect(theirs.deck_config.some((r) => r[0] === added!.id && r[1] === 'Made in Franki')).toBe(true);
    });

    it(collated
      ? "sends a note type's templates and styling changed in Franki, which Anki then has exactly, without a full sync"
      : "refuses to change a note type's templates, which it couldn't send without a full upload", async () => {
      const result = await me.editNoteType('Basic (and reversed card)', (nt) => ({
        ...nt,
        css: `${nt.css}\n.card { color: navy; }`,
        templates: nt.templates.map((t) => (t.ord === 1 ? { ...t, front: `<i>${t.front}</i>`, back: `${t.back}<br>{{Front}}` } : t)),
      }));
      if (!collated) {
        expect(result).toBe('noCollation');
        return;
      }
      expect(result).toBe('saved');
      expect(await me.sync()).toMatchObject({ kind: 'synced' });
      desktop.run('sync');
      await expectSame();
      const theirs = (desktop.run('dump').dump as Dump).templates.filter((r) => r[2] === 'Card 2');
      expect(theirs.some((r) => Buffer.from(String(r[5]), 'base64').toString('utf8').includes('<i>{{Back}}</i>'))).toBe(true);
    });

    it('removes what Anki deleted', async () => {
      desktop.run('add-note', 'Default', 'short-lived', 'x', '+', 'sync');
      await me.sync();
      const gone = desktop.run('delete-note', 'short-lived', '+', 'sync').deleted as number[];
      expect(gone).toHaveLength(1);
      expect(await me.sync()).toMatchObject({ kind: 'synced', received: true });
      await expectSame();
      expect((await me.dump()).notes.map((n) => n[0])).not.toContain(gone[0]);
    });

    it('sends notes added, edited, moved and deleted in Franki, which Anki then has exactly', async () => {
      const { added, grown, deleted } = await me.editNotes();
      expect(await me.sync()).toMatchObject({ kind: 'synced', sent: 0 });
      desktop.run('sync');
      await expectSame();
      const theirs = phone.run('dump').dump as Dump;
      const nids = theirs.notes.map((n) => n[0]);
      expect(nids).toContain(added);
      expect(nids).not.toContain(deleted);
      expect(theirs.cards.filter((c) => c[1] === grown).map((c) => c[3])).toEqual([0, 1]);
      if (collated) expect(theirs.tags.map((t) => t[0])).toEqual(expect.arrayContaining(['franki', 'geo::south-america']));
    });

    it(collated
      ? 'merges new, renamed and deleted decks, deck options, note types and tags in place'
      : 'sends its answers first, then downloads, when Anki changed decks, options, note types or tags', async () => {
      const { revlogId } = await me.answer((c) => c.sched.state === 0 && !c.suspended, 3);
      desktop.run(
        'rename-deck', 'Default', 'Renamed', '+', 'add-deck', 'Polski::Odmiana', '+',
        'add-note', 'Polski::Odmiana', 'kot', 'cat', 'polski Polski::rzeczowniki', '+',
        'set-new-per-day', 'Renamed', '7', '+', 'edit-template', 'Basic', '<hr>', '+',
        'delete-deck', 'Filtered Deck 1', '+', 'sync',
      );
      const r = await me.sync();
      if (collated) {
        expect(r).toMatchObject({ kind: 'synced', received: true, sent: 1 });
      } else {
        expect(r).toMatchObject({ kind: 'downloadNeeded', sent: 1 });
        await me.download();
      }
      expect(await me.sync()).toMatchObject({ kind: 'noChanges' });
      desktop.run('sync');
      await expectSame();
      expect((await me.dump()).revlog.map((row) => row[0])).toContain(revlogId);
    });

    it('asks which collection to keep after a note type gained a field, as Anki does', async () => {
      // Adding a field is a schema change: Anki makes that device upload, and every other one
      // then has to replace its collection one way or the other.
      await me.answer((c) => c.sched.state === 0 && !c.suspended, 3);
      expect(desktop.run('add-field', 'Basic', 'Notes', '+', 'sync').sync.required).not.toBe(0);
      desktop.run('upload');
      expect(await me.sync()).toMatchObject({ kind: 'fullSyncRequired', reason: 'schema', uploadOk: true, downloadOk: true });
      await me.download();
      phone.run('download');
      await expectSame();
    });

    it('can replace the server\'s collection with its own', async () => {
      await me.answer((c) => c.sched.state === 0 && !c.suspended, 4);
      await me.upload();
      expect(desktop.run('sync').sync.required).not.toBe(0);
      desktop.run('download');
      phone.run('download');
      // The server opens and re-stamps an uploaded collection, so one ordinary sync may follow.
      const after = await me.sync();
      expect(after.kind === 'noChanges' || (after.kind === 'synced' && after.sent === 0)).toBe(true);
      await expectSame();
    });

    it('downloads media Anki added', async () => {
      const name = desktop.run('add-media', 'franki-test.txt', 'hello from anki', '+', 'sync', '+', 'media-sync').media;
      const r = await me.sync();
      if (r.kind === 'downloadNeeded') await me.download();
      expect(r.kind === 'synced' || r.kind === 'downloadNeeded').toBe(true);
      const pulled = await me.pullMedia(r.mediaUsn);
      expect(pulled.downloaded).toBeGreaterThan(0);
      expect(me.mediaFile(name)).toBe('hello from anki');
    });

    it('sends media made in Franki, which Anki then has, and takes in what Anki added meanwhile', async () => {
      await me.addMedia('franki-recording.txt', 'hello from franki');
      const fromAnki = desktop.run('add-media', 'anki-meanwhile.txt', 'meanwhile', '+', 'sync', '+', 'media-sync').media;
      const r = await me.sync();
      if (r.kind === 'downloadNeeded') await me.download();
      const synced = await me.syncMedia(r.mediaUsn);
      expect(synced.uploaded).toBe(1);
      expect(me.mediaFile(fromAnki)).toBe('meanwhile');
      expect(me.pendingMedia()).toEqual([]);
      expect(desktop.run('media-sync', '+', 'read-media', 'franki-recording.txt').read).toBe('hello from franki');
      // Nothing left either way: Franki's own upload isn't pulled back as a change.
      const again = await me.sync();
      if (again.kind === 'downloadNeeded') await me.download();
      expect(await me.syncMedia(again.mediaUsn)).toEqual({ downloaded: 0, deleted: 0, skipped: [], uploaded: 0 });
    });

    it('sends the deletion of a file Check Media found unused, which Anki then no longer has', async () => {
      await me.addMedia('franki-unused.txt', 'nobody uses this');
      let r = await me.sync();
      if (r.kind === 'downloadNeeded') await me.download();
      await me.syncMedia(r.mediaUsn);
      expect(desktop.run('media-sync', '+', 'read-media', 'franki-unused.txt').read).toBe('nobody uses this');
      me.deleteMedia('franki-unused.txt');
      r = await me.sync();
      if (r.kind === 'downloadNeeded') await me.download();
      expect((await me.syncMedia(r.mediaUsn)).uploaded).toBe(1);
      expect(me.pendingMedia()).toEqual([]);
      expect(desktop.run('media-sync', '+', 'read-media', 'franki-unused.txt').read).toBeNull();
    });

    it(collated
      ? 'sends decks made, renamed and deleted in Franki, which Anki then has exactly'
      : 'refuses to make a deck without the collation', async () => {
      if (!collated) {
        await expect(me.editDecks()).rejects.toThrow(/can't add a deck/);
        return;
      }
      const { doomedNote } = await me.editDecks();
      expect(await me.sync()).toMatchObject({ kind: 'synced', sent: 0 });
      desktop.run('sync');
      await expectSame();
      const theirs = phone.run('dump').dump as Dump;
      const names = theirs.decks.map((d) => String(d[1]).split('\x1f').join('::'));
      expect(names).toEqual(expect.arrayContaining(['Remade', 'Remade::Inner', 'Remade::Inner::Here', 'Remade::Inner::Here::Deck']));
      expect(names.filter((n) => /Made|Doomed|Trivia/.test(n))).toEqual([]);
      expect(theirs.notes.map((n) => n[0])).not.toContain(doomedNote);
    });
  });
}
