import * as SQLite from 'expo-sqlite';
import type { AnkiLockState } from '../anki/ankiLock';
import type { OwedRefresh } from '../anki/sync/collectionSync';
import { inSchema, keptSql, stripUnicaseIn } from '../anki/attachedSql';
import { deckAndParents, studiedDelta, studiedOn, withStudied, type DeckStatsRow } from '../anki/deckStats';
import type { AnkiDeckStudied } from '../core/queue';
import { queryCollectionRows, type CollectionRows } from '../anki/collection';
import type { GoalFit, GoalUnit } from '../core/dailyGoal';
import { dailyGoalAverageDecks, dailyGoalMinutesByName, dailyGoalsByName, goalReplacedByName, setAnkiDailyGoal, setAnkiGoalAverage, setAnkiGoalReplaced } from '../anki/dailyGoals';
import { gatesByName, setAnkiProgressGate } from '../anki/progressGates';
import { changeAnkiTimeBudget, timeBudgetByName } from '../anki/timeBudget';
import type { TimeBudget } from '../core/timeBudget';
import { audioVoicesFromConfig, setAnkiAudioVoice, type AudioVoice } from '../anki/audioVoices';
import { setAnkiUserFrames, userFramesFromConfig } from '../anki/userFrames';
import { cramsFromConfig, writeAnkiCrams } from '../anki/crams';
import type { Cram } from '../core/cram';
import type { UserFrames } from '../tools/userFrames';
import { setAnkiWeekFocus, weekFocusFromConfig } from '../anki/weekFocus';
import { fsrsAutoFromConfig } from '../anki/fsrsAuto';
import type { FsrsAuto } from '../core/fsrsFit';
import type { WeekFocus } from '../core/week';
import { formsFillFromValue, setAnkiFormsFill, type FormsFillConfig } from '../anki/formsFill';
import { NATIVE_OFF, nativeConfigFromValue, setAnkiNativeRecordings, type NativeRecordingsConfig } from '../anki/nativeRecordings';
import { maintainingFromConfig, maintainingText, setAnkiMaintaining, withMaintaining } from '../anki/maintaining';
import { NONE_MAINTAINED, type Maintaining } from '../core/maintaining';
import type { Language } from '../reader/api';
import { setAnkiSpeaker, speakerFromValue } from '../anki/speaker';
import { parseSpeaker, type Speaker } from '../core/speaker';
import { setAnkiSkillSettings, skillSettingsByName, type SkillSettings } from '../anki/skillSettings';
import { ankiFolder, keptCollectionFile, pathOf, workFolder } from '../anki/files';
import {
  cardRestoreParams, cardStateParams, cardUpdate, cardUpdateParams, ankiDayNumber, nextRevlogId, previewAgain, previewReturn, previewRevlogEntry, revlogEntry, revlogParams, type AnkiCardRow, type AnkiUndo,
} from '../anki/writeback';
import type { SqlValue, SyncDb } from '../anki/sync/collectionSync';
import type { MediaState } from '../anki/sync/mediaSync';
import type { RevlogRow } from '../core/stats';
import type { CardState } from '../core/cardState';
import type { CollectionSettings } from '../core/types';
import { File } from 'expo-file-system';
import { attachDatabase, detachDatabase } from './attached';
import { fileUriToPath } from './backup';
import { decodeOwed, encodeOwed, type AnkiAnswer, type OwedAnswer } from '../anki/owedAnswers';
import { transact } from './transact';
import { Refusal } from '../core/failure';
import { NO_COLLECTION } from '../anki/noteService';

/**
 * The Anki collection Franki keeps (Documents/anki/collection.anki2), attached to the app's one
 * SQLite connection as `anki`. Imported from Anki whole, written to on every answer, and packed
 * back up for Anki on "Send to Anki". Franki itself edits it only through `cards` and `revlog`,
 * whose columns use no custom collation, so it stays exactly the file Anki wrote plus Franki's
 * answers. A sync with an Anki server (src/anki/sync) sends the rows these writes mark unsynced
 * (usn -1) and writes what Anki's own sync writes, on a connection of its own to the same file.
 */

export interface AnkiStatus {
  /** Whether Franki holds an Anki collection at all. */
  linked: boolean;
  /**
   * Answers given in Franki and not yet in Anki: neither synced (a sync marks them sent) nor
   * handed back by file since (`markSentToAnki`).
   */
  unsent: number;
  lastSentAt: string | null;
}

export type { AnkiUndo };

/** Sync with an Anki server: off until set up. The sign-in key itself is in the Keychain, not here. */
export interface SyncSettings {
  enabled: boolean;
  server: string;
  user: string;
  lastSyncAt: string | null;
  /** The last sync's failure, as shown to the person, or null when it worked. */
  lastError: string | null;
}

export interface AnkiLink {
  ankiStatus(): Promise<AnkiStatus>;
  /**
   * Changes in the kept collection that a sync hasn't sent yet (notes, deletions, cards, decks, presets,
   * note types, settings, a change only a full sync carries), besides answers (`ankiStatus().unsent`): what a full download would also lose. Read only for sync,
   * which marks them sent; without sync ("Send to Anki"), nothing does.
   */
  ankiUnsentEdits(): Promise<number>;
  /** A collection's rows for the importer, read from a scratch copy (the original is untouched). */
  readAnkiRows(collection: File): Promise<CollectionRows>;
  /** Makes `collection` the one Franki keeps (it's moved, not copied), replacing any before it. */
  keepAnkiCollection(collection: File): Promise<void>;
  /** Writes an answer into the kept collection. Undefined when the card isn't from it. */
  /**
   * `owedId`: the answer's row in `anki_owed` (`oweAnkiAnswer`), deleted in the write's own
   * transaction. If the row is already gone the answer was written before, and nothing is written.
   */
  writeAnkiAnswer(a: AnkiAnswer & { owedId?: number }): Promise<AnkiUndo | undefined>;
  /** Keeps an answer as owed to the kept collection (src/anki/owedAnswers.ts), and returns its id. */
  oweAnkiAnswer(owed: OwedAnswer): Promise<number>;
  /** The answers still owed, oldest first. One that can't be read back is dropped. */
  owedAnkiAnswers(): Promise<{ id: number; owed: OwedAnswer }[]>;
  forgetOwedAnkiAnswer(id: number): Promise<void>;
  /**
   * Takes an answer back out of the kept collection. False, changing nothing, when it was already
   * synced (or the collection was replaced since): it's in the server's history, so as in Anki,
   * undo stops at the last sync.
   */
  undoAnkiAnswer(u: AnkiUndo): Promise<boolean>;
  /** Suspends, buries or flags cards in the kept collection, as Anki writes it (`cardStateParams`). */
  setAnkiCardStates(changes: { ankiId: string; state: CardState }[], now: Date): Promise<void>;
  /** The kept collection's file, ready to pack, or null without one. */
  keptCollection(): Promise<File | null>;
  markSentToAnki(): Promise<void>;
  /** The kept collection's review log from `since` on: Anki's whole history plus Franki's answers (for stats). */
  ankiReviewLog(since: Date): Promise<RevlogRow[]>;
  /** Anki's ids of the cards its review log says have settled at least once (`hasSettled`, src/core/progress.ts); undefined without a collection. */
  ankiSettledOnce(): Promise<Set<string> | undefined>;
  /** Every deck in the kept collection, named as Franki names them ("A::B"); none without one. */
  ankiDecks(): Promise<{ id: number; name: string }[]>;
  /**
   * Each of the kept collection's decks with its "studied today" counts on Anki's day `today`, as Anki
   * keeps them (deckStats.ts): every device's answers, each counted on the deck it was given in and
   * every deck above it. None without a collection.
   */
  ankiDeckStudied(today: number): Promise<AnkiDeckStudied[]>;
  /**
   * The progress gates kept in the collection, by deck name (`src/anki/progressGates.ts`); none
   * without one. Read from the attached collection, so it doesn't wait for a sync.
   */
  ankiProgressGates(): Promise<Map<string, number>>;
  /** Sets or, with no cap, removes a deck's gate in the collection, which a sync carries. False when Anki has no such deck. Waits for the lock. */
  setAnkiProgressGate(deck: string, cap: number | undefined, now?: Date): Promise<boolean>;
  /** Each deck's daily goal kept in the collection (`src/anki/dailyGoals.ts`), by deck name; none without one. Read without the lock. */
  ankiDailyGoals(): Promise<Map<string, number>>;
  /** Each deck's daily goal in minutes kept in the collection (`src/anki/dailyGoals.ts`), by deck name; none without one. Read without the lock. */
  ankiDailyGoalMinutes(): Promise<Map<string, number>>;
  /** Sets or, with none, removes a deck's daily goal in the collection, in the value for its unit, which a sync carries. False when Anki has no such deck. Waits for the lock. */
  setAnkiDailyGoal(deck: string, goal: number | undefined, unit: GoalUnit, now?: Date): Promise<boolean>;
  /** The decks whose goal holds to the average of the days, kept in the collection (`src/anki/dailyGoals.ts`). Read without the lock. */
  ankiDailyGoalAverage(): Promise<Set<string>>;
  /** Marks or, with false, unmarks a deck's goal as holding to the average, which a sync carries. False when Anki has no such deck. Waits for the lock. */
  setAnkiGoalAverage(deck: string, average: boolean, now?: Date): Promise<boolean>;
  /** The daily time budget kept in the collection (`src/anki/timeBudget.ts`), by deck name; undefined without one. Read without the lock. */
  ankiTimeBudget(): Promise<TimeBudget | undefined>;
  /** Turns the budget on at a total (keeping the decks it has) or, with undefined, off; which a sync carries. Waits for the lock. */
  setAnkiTimeBudgetTotal(minutes: number | undefined, now?: Date): Promise<void>;
  /** Sets what the budget's total holds to, every day or the average of the days. Nothing when there is no budget. Waits for the lock. */
  setAnkiTimeBudgetFit(fit: GoalFit, now?: Date): Promise<void>;
  /** Sets a deck's weight in the budget or, with undefined, takes it out. False when Anki has no such deck or there is no budget. Waits for the lock. */
  setAnkiBudgetWeight(deck: string, weight: number | undefined, now?: Date): Promise<boolean>;
  /** What each deck's goal replaced, kept in the collection (`src/anki/dailyGoals.ts`), by deck name (null: none of its own). Read without the lock. */
  ankiGoalReplaced(): Promise<Map<string, number | null>>;
  /** Sets or, with undefined, removes what a deck's goal replaced, which a sync carries. False when Anki has no such deck. Waits for the lock. */
  setAnkiGoalReplaced(deck: string, value: number | null | undefined, now?: Date): Promise<boolean>;
  /** Each deck's skill card settings kept in the collection (`src/anki/skillSettings.ts`), by deck name; a deck with none has the defaults. Read without a sync. */
  ankiSkillSettings(): Promise<Map<string, SkillSettings>>;
  /** Saves a deck's skill card settings in the collection, which a sync carries. False when Anki has no such deck. Waits for the lock. */
  setAnkiSkillSettings(deck: string, settings: SkillSettings, now?: Date): Promise<boolean>;
  /**
   * Sets, or with none removes, the Azure voice the MCP records a language's new notes with (`src/anki/audioVoices.ts`) in the
   * collection, which a sync carries. Only that language changes. Does nothing while Franki has no Anki collection, since
   * there is nothing yet for the MCP to read. Waits for the lock.
   */
  setAnkiAudioVoice(language: string, voice: AudioVoice | null, now?: Date): Promise<void>;
  /** Those voices, by language code; none without a collection. Read without the lock. */
  ankiAudioVoices(): Promise<Map<string, AudioVoice>>;
  /**
   * The frames the owner adds (`src/anki/userFrames.ts`) in the collection, with what was left out of them; none without a
   * collection. Read without the lock.
   */
  ankiUserFrames(): Promise<{ frames: UserFrames; problems: string[] }>;
  /** Saves the owner's frames in the collection, which a sync carries; refuses a frame that isn't valid. Does nothing while Franki has no Anki collection. Waits for the lock. */
  setAnkiUserFrames(frames: UserFrames, now?: Date): Promise<void>;
  /** The crams kept in the collection (`src/anki/crams.ts`), oldest first; null without a collection. Read without the lock. */
  ankiCrams(): Promise<Cram[] | null>;
  /**
   * Writes these crams into the collection and takes out the `removed` ids, which a sync carries; returns the finished
   * crams moved out of it to keep on the phone (`archived`), or null without a collection. Waits for the lock.
   */
  writeAnkiCrams(crams: Cram[], removed: string[], now?: Date): Promise<{ archived: Cram[] } | null>;
  /** Each language's focus for the week (`src/anki/weekFocus.ts`), by language; null without a collection. Read without the lock. */
  ankiWeekFocuses(): Promise<Record<string, WeekFocus> | null>;
  /** Sets, or with null removes, a language's focus for the week in the collection, which a sync carries. False without a collection. Waits for the lock. */
  setAnkiWeekFocus(language: string, focus: WeekFocus | null, now?: Date): Promise<boolean>;
  /** What the server's monthly FSRS check found and each preset's last change of weights (`src/anki/fsrsAuto.ts`), by preset id; empty without a collection. Read without the lock. */
  ankiFsrsAuto(): Promise<Map<number, FsrsAuto>>;
  /** Whether words get native speakers' recordings (`src/anki/nativeRecordings.ts`); off without a collection. Read without the lock. */
  ankiNativeRecordings(): Promise<NativeRecordingsConfig>;
  /** Saves that setting in the kept collection; nothing without one. */
  setAnkiNativeRecordings(config: NativeRecordingsConfig, now?: Date): Promise<void>;
  /** Which languages the server fills in new words' forms for (`src/anki/formsFill.ts`); null without a collection. Read without the lock. */
  ankiFormsFill(): Promise<FormsFillConfig | null>;
  /** Saves a language's choice of that in the kept collection, or with `ifUndecided` only where none was made; nothing without a collection. */
  setAnkiFormsFill(language: Language, on: boolean, ifUndecided?: boolean, now?: Date): Promise<void>;
  /**
   * Speaking about yourself (`src/core/speaker.ts`): the collection's value, or this phone's own
   * when the collection has none (none is kept, or it was chosen before one was); null until chosen.
   * Read without the lock.
   */
  ankiSpeaker(): Promise<Speaker | null>;
  /** Saves that choice on this phone and, when there is a kept collection, in it, where a sync carries it. */
  setAnkiSpeaker(speaker: Speaker, now?: Date): Promise<void>;
  /**
   * The languages being maintained rather than learned (`src/core/maintaining.ts`), each since the study day it was set:
   * the collection's value, or this phone's own when the collection has never held one. Read without the lock.
   */
  ankiMaintaining(): Promise<Maintaining>;
  /**
   * Sets a language to Maintaining since a study day, or with null to Learning, on this phone and, when there is a kept
   * collection, in it, where a sync carries it. Only that language changes. Returns the choices as saved.
   */
  setAnkiMaintaining(language: Language, since: string | null, now?: Date): Promise<Maintaining>;
  /** For backup and restore, which carry the kept collection: let go of the file, and take it back. */
  detachAnki(): Promise<void>;
  attachAnki(): Promise<void>;

  /**
   * Runs `fn` with the kept collection to itself: answer and undo writes wait until it's done.
   * A sync and an import of a whole collection hold it.
   */
  lockAnki<T>(fn: () => Promise<T>): Promise<T>;
  /**
   * What the lock has done so far: how many times it was taken, and whether it's held now. A caller
   * that reads it before and after its own `lockAnki` call knows whether anyone else (a sync, an
   * import) held the collection in between, or still did when it first looked.
   */
  ankiLockState(): AnkiLockState;
  /** A connection of its own to the kept collection, for a sync; closed after `fn`. Call inside `lockAnki`. */
  withSyncConnection<T>(fn: (db: SyncDb) => Promise<T>): Promise<T>;
  /** What the last sync left owed to Franki's decks (`OwedRefresh`), or null. In Franki's own settings, so it's never uploaded. */
  owedRefresh(): Promise<OwedRefresh | null>;
  setOwedRefresh(owed: OwedRefresh | null): Promise<void>;
  /** What the media pull remembers between syncs. */
  mediaSyncState(): MediaState;
  /** Forgets it, after a restore puts back a backup's media folder: the next sync checks every file again. */
  forgetMediaSync(): Promise<void>;
  syncSettings(): Promise<SyncSettings>;
  saveSyncSettings(patch: Partial<SyncSettings>): Promise<void>;
}

/** The settings that belong to the kept collection, and so travel with it in a backup (`restoresSetting`). */
const SETTING = { lastSentId: 'anki_last_sent_revlog_id', lastSentAt: 'anki_last_sent_at', owedRefresh: 'anki_refresh_owed' };

/**
 * This phone's own: not put back by a restore, which shouldn't turn sync on or off or move it to
 * another server. A restore leaves out every key starting `sync_` (`restoresSetting`), so a new one
 * here needs that prefix too.
 */
const SYNC = {
  enabled: 'sync_enabled', server: 'sync_server', user: 'sync_user', lastSyncAt: 'sync_last_at',
  lastError: 'sync_last_error', mediaUsn: 'sync_media_usn',
};

const SQL = keptSql('anki');

/** `collectionSettings` reads the collection's settings as the repo keeps them, so Anki's day numbers are counted as the rest of the app counts them. */
export function makeAnkiLink(db: SQLite.SQLiteDatabase, collectionSettings: () => Promise<CollectionSettings>): AnkiLink {
  let attached = false;
  // One holder of the kept collection at a time, in the order they asked.
  let queue: Promise<unknown> = Promise.resolve();
  let lockRuns = 0;
  let lockHeld = false;
  const lockAnki = <T,>(fn: () => Promise<T>): Promise<T> => {
    const counted = async () => {
      lockRuns++;
      lockHeld = true;
      try { return await fn(); } finally { lockHeld = false; }
    };
    const run = queue.then(counted, counted);
    queue = run.catch(() => undefined);
    return run;
  };

  const getSetting = async (key: string) =>
    (await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key))?.value ?? null;
  const setSetting = (key: string, value: string) =>
    db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, value);

  // The deck list's load reads several things at once, and each one attaches first. Without this
  // the second ATTACH ran while the first was awaiting and failed with "database anki is already
  // in use", shown as "Couldn't load your decks" on every cold start. Callers share one attach.
  let attaching: Promise<void> | null = null;
  const attach = async () => {
    if (attached || !keptCollectionFile().exists) return;
    attaching ??= (async () => {
      try {
        await attachDatabase(db, 'anki', pathOf(keptCollectionFile()));
        // A rollback journal rather than WAL: after every write the file on disk is complete, so it
        // can be packed or backed up without a checkpoint. Anki turns WAL back on when it opens it.
        await db.execAsync('PRAGMA anki.journal_mode = DELETE');
        attached = true;
      } finally {
        attaching = null;
      }
    })();
    await attaching;
  };
  const detach = async () => {
    if (!attached) return;
    await detachDatabase(db, 'anki');
    attached = false;
  };

  // Not `lockAnki`: the callers (a deck move's refresh, a sync's download) already hold that. But
  // two reads can overlap (a sync's refresh runs outside the lock), and they share the `scratch`
  // name and file on this connection: the second one's attach or detach failed with "database
  // scratch is locked". So reads wait for each other.
  let scratchQueue: Promise<unknown> = Promise.resolve();
  const readRows = async (collection: File): Promise<CollectionRows> => {
    const scratch = new File(workFolder('anki-read'), 'scratch.anki2');
    // Before the copy: a scratch file an earlier failure left attached mustn't be written over.
    await detachDatabase(db, 'scratch');
    await collection.copy(scratch);
    const p = pathOf(scratch);
    await attachDatabase(db, 'scratch', p);
    try {
      await db.execAsync('PRAGMA scratch.journal_mode = DELETE');
      // Only on the scratch copy: Anki's own collation removed so its three collated tables
      // can be read at all (see collection.ts).
      await db.execAsync('PRAGMA writable_schema = ON');
      await db.execAsync(stripUnicaseIn('scratch'));
      await db.execAsync('PRAGMA writable_schema = OFF');
    } finally {
      await detachDatabase(db, 'scratch');
    }
    // Attached again so SQLite reads the edited schema.
    await attachDatabase(db, 'scratch', p);
    try {
      return await queryCollectionRows((sql) => db.getAllAsync(inSchema(sql, 'scratch')));
    } finally {
      await detachDatabase(db, 'scratch');
      scratch.delete();
    }
  };

  const link: AnkiLink = {
    async ankiStatus() {
      await attach();
      if (!attached) return { linked: false, unsent: 0, lastSentAt: null };
      const since = Number(await getSetting(SETTING.lastSentId) ?? 0);
      const r = await db.getFirstAsync<{ n: number }>(SQL.unsentSince, since);
      return { linked: true, unsent: r?.n ?? 0, lastSentAt: await getSetting(SETTING.lastSentAt) };
    },

    async ankiUnsentEdits() {
      await attach();
      if (!attached) return 0;
      return (await db.getFirstAsync<{ n: number }>(SQL.unsentEdits))?.n ?? 0;
    },

    readAnkiRows: (collection) => {
      const run = scratchQueue.then(() => readRows(collection), () => readRows(collection));
      scratchQueue = run.then(() => undefined, () => undefined);
      return run;
    },

    async keepAnkiCollection(collection) {
      await detach();
      ankiFolder();
      const kept = keptCollectionFile();
      for (const name of ['collection.anki2', 'collection.anki2-wal', 'collection.anki2-shm', 'collection.anki2-journal']) {
        const f = new File(ankiFolder(), name);
        if (f.exists) f.delete();
      }
      await collection.move(kept);
      await attach();
      // Everything in the collection as it arrived is Anki's own: nothing in it is unsent.
      const max = await db.getFirstAsync<{ m: number | null }>(SQL.maxRevlogId);
      await setSetting(SETTING.lastSentId, String(max?.m ?? 0));
    },

    writeAnkiAnswer: ({ before, after, rating, now, takenMs, desiredRetention, steps, weights, preview, bury = [], owedId }) => lockAnki(async () => {
      // Checked under the lock: an owed answer whose row is gone is already in the collection
      // (written by this session's own job, or by the catch-up at launch, whichever came first).
      if (owedId !== undefined && !(await db.getFirstAsync('SELECT 1 FROM anki_owed WHERE id = ?', owedId))) return undefined;
      const nothingOwed = async () => { if (owedId !== undefined) await db.runAsync('DELETE FROM anki_owed WHERE id = ?', owedId); };
      await attach();
      if (!attached || !before.ankiId) { await nothingOwed(); return undefined; }
      const cid = Number(before.ankiId);
      const row = await db.getFirstAsync<AnkiCardRow & { mod: number; usn: number }>(SQL.cardRow, cid);
      if (!row) { await nothingOwed(); return undefined; } // the card isn't in this collection (it came from an older one)
      const crt = (await db.getFirstAsync<{ crt: number }>(SQL.crt))!.crt;
      const cs = await collectionSettings();
      const clock = { crt, dayStartsAtHour: cs.dayStartsAtHour, creationOffset: cs.creationOffset };
      const latest = await db.getFirstAsync<{ m: number | null }>(SQL.maxRevlogId);
      const revlogId = nextRevlogId(now.getTime(), latest?.m ?? null);
      const buried: AnkiUndo['buried'] = [];
      for (const s of bury) {
        const sibling = s.ankiId ? await db.getFirstAsync<AnkiCardRow & { mod: number; usn: number }>(SQL.cardRow, Number(s.ankiId)) : null;
        if (sibling) buried.push({ cid: Number(s.ankiId), row: sibling });
      }
      const deckRows = await db.getAllAsync<DeckStatsRow>(SQL.deckStats);
      const decks = deckAndParents(deckRows, row.did).map(({ id, common, mtime_secs, usn }) => ({ id, common, mtime_secs, usn }));
      await transact(db, async () => {
        const update = !preview ? cardUpdate(after, row, { clock, now, desiredRetention, steps, rating, weights })
          : preview.again ? previewAgain(row, Math.floor(preview.again.getTime() / 1000), now)
          : previewReturn(row, now);
        await db.runAsync(SQL.cardUpdate, ...cardUpdateParams(update, cid));
        const entry = revlogEntry(before, after, rating, { id: revlogId, cid, previousIvl: row.ivl, now, takenMs, clock });
        await db.runAsync(SQL.revlogInsert, ...revlogParams(preview ? previewRevlogEntry(entry, row, preview.again, now) : entry));
        for (const b of buried) await db.runAsync(SQL.buryCard, Math.floor(now.getTime() / 1000), b.cid);
        // Counted on the deck the card is studied in and those above it, from the queue it was answered from.
        const today = ankiDayNumber(Math.floor(now.getTime() / 1000), clock);
        const delta = studiedDelta(row, entry.time);
        // Stamped with the clock, as Anki's set_modified does: sync keeps the deck row stamped later.
        for (const d of decks) await db.runAsync(SQL.deckStatsUpdate, withStudied(d.common, today, delta), Math.floor(Date.now() / 1000), -1, d.id);
        await db.runAsync(SQL.colModified, now.getTime());
        if (owedId !== undefined) await db.runAsync('DELETE FROM anki_owed WHERE id = ?', owedId);
      });
      return { cid, row, revlogId, buried, decks };
    }),

    async oweAnkiAnswer(owed) {
      return (await db.runAsync('INSERT INTO anki_owed (data) VALUES (?)', encodeOwed(owed))).lastInsertRowId;
    },
    async owedAnkiAnswers() {
      const rows = await db.getAllAsync<{ id: number; data: string }>('SELECT id, data FROM anki_owed ORDER BY id');
      const out: { id: number; owed: OwedAnswer }[] = [];
      for (const r of rows) {
        const owed = decodeOwed(r.data);
        if (owed) out.push({ id: r.id, owed });
        else await db.runAsync('DELETE FROM anki_owed WHERE id = ?', r.id);
      }
      return out;
    },
    async forgetOwedAnkiAnswer(id) {
      await db.runAsync('DELETE FROM anki_owed WHERE id = ?', id);
    },

    undoAnkiAnswer: (u) => lockAnki(async () => {
      await attach();
      if (!attached) return false;
      // Checked under the lock, so a sync can't send the answer between this check and the undo.
      const r = await db.getFirstAsync<{ usn: number }>(SQL.revlogUsn, u.revlogId);
      if (!r || r.usn !== -1) return false;
      await transact(db, async () => {
        await db.runAsync(SQL.cardUpdate, ...cardRestoreParams(u.row, u.cid));
        for (const b of u.buried) await db.runAsync(SQL.cardUpdate, ...cardRestoreParams(b.row, b.cid));
        for (const d of u.decks ?? []) await db.runAsync(SQL.deckStatsUpdate, d.common, d.mtime_secs, d.usn, d.id);
        await db.runAsync(SQL.revlogDelete, u.revlogId);
        await db.runAsync(SQL.colModified, Date.now());
      });
      return true;
    }),

    setAnkiCardStates: (changes, now) => lockAnki(async () => {
      await attach();
      if (!attached || !changes.length) return;
      await transact(db, async () => {
        for (const { ankiId, state } of changes) {
          const row = await db.getFirstAsync<{ type: number; queue: number; due: number; flags: number }>(SQL.cardState, Number(ankiId));
          if (row) await db.runAsync(SQL.cardStateUpdate, ...cardStateParams(row, state, now, Number(ankiId)));
        }
        await db.runAsync(SQL.colModified, now.getTime());
      });
    }),

    async keptCollection() {
      await attach();
      return attached ? keptCollectionFile() : null;
    },

    async markSentToAnki() {
      await attach();
      if (!attached) return;
      const max = await db.getFirstAsync<{ m: number | null }>(SQL.maxRevlogId);
      await setSetting(SETTING.lastSentId, String(max?.m ?? 0));
      await setSetting(SETTING.lastSentAt, new Date().toISOString());
    },

    async ankiReviewLog(since) {
      await attach();
      if (!attached) return [];
      return db.getAllAsync<RevlogRow>(SQL.revlogSince, since.getTime());
    },

    async ankiSettledOnce() {
      await attach();
      if (!attached) return undefined;
      return new Set((await db.getAllAsync<{ cid: number }>(SQL.settledOnce)).map((r) => String(r.cid)));
    },

    async ankiDeckStudied(today) {
      await attach();
      if (!attached) return [];
      const rows = await db.getAllAsync<DeckStatsRow>(SQL.deckStats);
      return rows.map((r) => {
        const s = studiedOn(r.common, today);
        return { deck: r.name.split('\x1f').join('::'), introduced: s.new, reviewed: s.review };
      });
    },

    async ankiDecks() {
      await attach();
      if (!attached) return [];
      const rows = await db.getAllAsync<{ id: number; name: string }>(SQL.decks);
      return rows.map((r) => ({ id: Number(r.id), name: r.name.split('\x1f').join('::') }));
    },

    async ankiProgressGates() {
      await attach();
      if (!attached) return new Map();
      const decks = (await db.getAllAsync<{ id: number; name: string }>(SQL.decks)).map((r) => ({ id: Number(r.id), name: r.name.split('\x1f').join('::') }));
      const row = await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.gates);
      return gatesByName(decks, row?.val);
    },

    setAnkiProgressGate: (deck, cap, now = new Date()) => lockAnki(() => link.withSyncConnection((c) => setAnkiProgressGate(c, deck, cap, now))),

    async ankiDailyGoals() {
      await attach();
      if (!attached) return new Map();
      const decks = (await db.getAllAsync<{ id: number; name: string }>(SQL.decks)).map((r) => ({ id: Number(r.id), name: r.name.split('\x1f').join('::') }));
      const row = await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.dailyGoals);
      return dailyGoalsByName(decks, row?.val);
    },

    async ankiDailyGoalMinutes() {
      await attach();
      if (!attached) return new Map();
      const decks = (await db.getAllAsync<{ id: number; name: string }>(SQL.decks)).map((r) => ({ id: Number(r.id), name: r.name.split('\x1f').join('::') }));
      const row = await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.dailyGoalMinutes);
      return dailyGoalMinutesByName(decks, row?.val);
    },

    setAnkiDailyGoal: (deck, goal, unit, now = new Date()) => lockAnki(() => link.withSyncConnection((c) => setAnkiDailyGoal(c, deck, goal, unit, now))),

    async ankiDailyGoalAverage() {
      await attach();
      if (!attached) return new Set();
      const decks = (await db.getAllAsync<{ id: number; name: string }>(SQL.decks)).map((r) => ({ id: Number(r.id), name: r.name.split('\x1f').join('::') }));
      const row = await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.dailyGoalAverage);
      return dailyGoalAverageDecks(decks, row?.val);
    },

    setAnkiGoalAverage: (deck, average, now = new Date()) => lockAnki(() => link.withSyncConnection((c) => setAnkiGoalAverage(c, deck, average, now))),

    async ankiTimeBudget() {
      await attach();
      if (!attached) return undefined;
      const decks = (await db.getAllAsync<{ id: number; name: string }>(SQL.decks)).map((r) => ({ id: Number(r.id), name: r.name.split('\x1f').join('::') }));
      const row = await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.timeBudget);
      return timeBudgetByName(decks, row?.val);
    },

    async setAnkiTimeBudgetTotal(minutes, now = new Date()) {
      await lockAnki(() => link.withSyncConnection((c) => changeAnkiTimeBudget(c, (cur) => (minutes === undefined ? undefined : { minutes, decks: cur?.decks ?? new Map(), ...(cur?.fit ? { fit: cur.fit } : {}) }), now)));
    },

    async setAnkiTimeBudgetFit(fit, now = new Date()) {
      await lockAnki(() => link.withSyncConnection((c) => changeAnkiTimeBudget(c, (cur) => {
        if (!cur) return undefined;
        const { fit: _old, ...rest } = cur;
        return fit === 'average' ? { ...rest, fit } : rest;
      }, now)));
    },

    setAnkiBudgetWeight: (deck, weight, now = new Date()) => lockAnki(() => link.withSyncConnection(async (c) => {
      let done = false;
      await changeAnkiTimeBudget(c, (cur) => {
        if (!cur) return undefined;
        const decks = new Map(cur.decks);
        if (weight === undefined) decks.delete(deck);
        else decks.set(deck, weight);
        done = true;
        return { minutes: cur.minutes, decks, ...(cur.fit ? { fit: cur.fit } : {}) };
      }, now);
      return done;
    })),

    async ankiGoalReplaced() {
      await attach();
      if (!attached) return new Map();
      const decks = (await db.getAllAsync<{ id: number; name: string }>(SQL.decks)).map((r) => ({ id: Number(r.id), name: r.name.split('\x1f').join('::') }));
      const row = await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.goalReplaced);
      return goalReplacedByName(decks, row?.val);
    },

    setAnkiGoalReplaced: (deck, value, now = new Date()) => lockAnki(() => link.withSyncConnection((c) => setAnkiGoalReplaced(c, deck, value, now))),

    async ankiSkillSettings() {
      await attach();
      if (!attached) return new Map();
      const decks = (await db.getAllAsync<{ id: number; name: string }>(SQL.decks)).map((r) => ({ id: Number(r.id), name: r.name.split('\x1f').join('::') }));
      const row = await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.skillSettings);
      return skillSettingsByName(decks, row?.val);
    },

    setAnkiSkillSettings: (deck, settings, now = new Date()) => lockAnki(() => link.withSyncConnection((c) => setAnkiSkillSettings(c, deck, settings, now))),

    setAnkiAudioVoice: async (language, voice, now = new Date()) => {
      if (!keptCollectionFile().exists) return;
      await lockAnki(() => link.withSyncConnection((c) => setAnkiAudioVoice(c, language, voice, now)));
    },

    async ankiAudioVoices() {
      await attach();
      if (!attached) return new Map();
      const row = await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.audioVoices);
      return audioVoicesFromConfig(row?.val);
    },

    async ankiUserFrames() {
      await attach();
      if (!attached) return { frames: { frames: [], patterns: {} }, problems: [] };
      const row = await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.userFrames);
      return userFramesFromConfig(row?.val);
    },

    async ankiCrams() {
      await attach();
      if (!attached) return null;
      const row = await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.crams);
      return cramsFromConfig(row?.val);
    },

    writeAnkiCrams: async (crams, removed, now = new Date()) => {
      if (!keptCollectionFile().exists) return null;
      return lockAnki(() => link.withSyncConnection((c) => writeAnkiCrams(c, crams, removed, now)));
    },

    setAnkiUserFrames: async (frames, now = new Date()) => {
      if (!keptCollectionFile().exists) return;
      await lockAnki(() => link.withSyncConnection((c) => setAnkiUserFrames(c, frames, now)));
    },

    async ankiWeekFocuses() {
      await attach();
      if (!attached) return null;
      const row = await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.weekFocus);
      return weekFocusFromConfig(row?.val);
    },

    setAnkiWeekFocus: async (language, focus, now = new Date()) => {
      if (!keptCollectionFile().exists) return false;
      await lockAnki(() => link.withSyncConnection((c) => setAnkiWeekFocus(c, language, focus, now)));
      return true;
    },

    async ankiFsrsAuto() {
      await attach();
      if (!attached) return new Map();
      const row = await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.fsrsAuto);
      return fsrsAutoFromConfig(row?.val);
    },

    async ankiNativeRecordings() {
      await attach();
      if (!attached) return NATIVE_OFF;
      const row = await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.nativeRecordings);
      return nativeConfigFromValue(row?.val);
    },

    setAnkiNativeRecordings: async (config, now = new Date()) => {
      if (!keptCollectionFile().exists) return;
      await lockAnki(() => link.withSyncConnection((c) => setAnkiNativeRecordings(c, config, now)));
    },

    async ankiFormsFill() {
      await attach();
      if (!attached) return null;
      const row = await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.formsFill);
      return formsFillFromValue(row?.val);
    },

    setAnkiFormsFill: async (language, on, ifUndecided = false, now = new Date()) => {
      if (!keptCollectionFile().exists) return;
      await lockAnki(() => link.withSyncConnection((c) => setAnkiFormsFill(c, language, on, now, ifUndecided)));
    },

    async ankiSpeaker() {
      await attach();
      const row = attached ? await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.speaker) : null;
      const own = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'speaker'");
      return speakerFromValue(row?.val) ?? parseSpeaker(own?.value);
    },

    setAnkiSpeaker: async (speaker, now = new Date()) => {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('speaker', ?)", speaker);
      if (!keptCollectionFile().exists) return;
      await lockAnki(() => link.withSyncConnection((c) => setAnkiSpeaker(c, speaker, now)));
    },

    async ankiMaintaining() {
      await attach();
      const row = attached ? await db.getFirstAsync<{ val: Uint8Array | string }>(SQL.maintaining) : null;
      const own = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'maintaining'");
      return maintainingFromConfig(row?.val) ?? maintainingFromConfig(own?.value) ?? NONE_MAINTAINED;
    },

    setAnkiMaintaining: (language, since, now = new Date()) => lockAnki(async () => {
      const next = withMaintaining(await link.ankiMaintaining(), language, since);
      // The collection first: it's the one read back, and the phone's own row stands in only without it.
      if (keptCollectionFile().exists) await link.withSyncConnection((c) => setAnkiMaintaining(c, next, now));
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('maintaining', ?)", maintainingText(next));
      return next;
    }),

    detachAnki: detach,
    attachAnki: attach,

    lockAnki,
    ankiLockState: () => ({ runs: lockRuns, held: lockHeld }),

    async withSyncConnection(fn) {
      if (!keptCollectionFile().exists) throw new Refusal(NO_COLLECTION);
      const conn = await SQLite.openDatabaseAsync(keptCollectionFile().name, {}, fileUriToPath(ankiFolder().uri));
      try {
        // Waits out the main connection's brief reads rather than failing; and a rollback journal,
        // as the main connection keeps it (see `attach`).
        await conn.execAsync('PRAGMA busy_timeout = 5000');
        await conn.execAsync('PRAGMA journal_mode = DELETE');
        // A big write that outgrows SQLite's cache would otherwise spill into the file mid-transaction
        // and lock out every read until it commits, long past the main connection's busy_timeout
        // ("database is locked" on opening a deck during a sync). Kept in memory, reads carry on.
        await conn.execAsync('PRAGMA cache_spill = OFF');
        const p = (params: SqlValue[]) => params as SQLite.SQLiteBindValue[];
        return await fn({
          all: (sql, ...params) => conn.getAllAsync(sql, p(params)),
          first: (sql, ...params) => conn.getFirstAsync(sql, p(params)),
          run: async (sql, ...params) => { await conn.runAsync(sql, p(params)); },
          transaction: (work) => conn.withTransactionAsync(work),
        });
      } finally {
        await conn.closeAsync();
      }
    },

    async owedRefresh() {
      const owed = await getSetting(SETTING.owedRefresh);
      return owed === 'refresh' || owed === 'download' ? owed : null;
    },
    // In a transaction of its own, so another's rollback on this connection can't take it back.
    setOwedRefresh: (owed) => transact(db, async () => {
      if (owed) await setSetting(SETTING.owedRefresh, owed);
      else await db.runAsync('DELETE FROM settings WHERE key = ?', SETTING.owedRefresh);
    }),

    mediaSyncState() {
      return {
        lastUsn: async () => Number(await getSetting(SYNC.mediaUsn) ?? 0),
        setLastUsn: (usn) => setSetting(SYNC.mediaUsn, String(usn)).then(() => undefined),
        recorded: async (name) => (await db.getFirstAsync<{ sha1: string }>('SELECT sha1 FROM anki_media WHERE name = ?', name))?.sha1,
        record: async (name, sha1) => {
          if (sha1) await db.runAsync('INSERT OR REPLACE INTO anki_media (name, sha1) VALUES (?, ?)', name, sha1);
          else await db.runAsync('DELETE FROM anki_media WHERE name = ?', name);
        },
        pending: async () => new Map((await db.getAllAsync<{ name: string; sha1: string }>('SELECT name, sha1 FROM anki_media_pending')).map((r) => [r.name, r.sha1])),
        setPending: async (name, sha1) => {
          if (sha1) await db.runAsync('INSERT OR REPLACE INTO anki_media_pending (name, sha1) VALUES (?, ?)', name, sha1);
          else await db.runAsync('DELETE FROM anki_media_pending WHERE name = ?', name);
        },
      };
    },

    async forgetMediaSync() {
      await db.runAsync('DELETE FROM anki_media');
      await db.runAsync('DELETE FROM settings WHERE key = ?', SYNC.mediaUsn);
    },

    async syncSettings() {
      return {
        enabled: (await getSetting(SYNC.enabled)) === '1',
        server: (await getSetting(SYNC.server)) ?? '',
        user: (await getSetting(SYNC.user)) ?? '',
        lastSyncAt: await getSetting(SYNC.lastSyncAt),
        lastError: await getSetting(SYNC.lastError),
      };
    },

    async saveSyncSettings(patch) {
      for (const [k, v] of Object.entries(patch) as [keyof SyncSettings, SyncSettings[keyof SyncSettings]][]) {
        const key = SYNC[k];
        if (v === null) await db.runAsync('DELETE FROM settings WHERE key = ?', key);
        else await setSetting(key, typeof v === 'boolean' ? (v ? '1' : '0') : v);
      }
    },
  };
  return link;
}
