import { File } from 'expo-file-system';
import * as SQLite from 'expo-sqlite';
import { registerUnicase } from '../../modules/anki-unicase';
import { parseAnswerButtons } from '../core/answerButtons';
import { parseAnswerFirstOff } from '../core/answerFirst';
import { DEFAULT_COLLECTION_SETTINGS } from '../core/config';
import { parseCram, type Cram } from '../core/cram';
import { mergeCrams } from '../anki/crams';
import type { CollectionSettings } from '../core/types';
import { parseFontSettings } from '../core/fonts';
import { parseThaiTextSize } from '../core/script';
import { parseFuriganaMode } from '../core/furigana';
import { parseVoiceSettings } from '../core/voices';
import type { Card, DeckParams, DeckSettings, Note, NoteType, ReviewLogEntry } from '../core/types';
import { clearMedia, listMedia, writeMedia } from '../media/mediaFiles';
import { ankiFolder, fileSink, fileSource, keptCollectionFile } from '../anki/files';
import { makeAnkiLink, type AnkiLink } from './ankiLink';
import { withCollectionGoals } from '../anki/dailyGoals';
import { withCollectionBudget } from '../anki/timeBudget';
import { withCollectionGates } from '../anki/progressGates';
import { attachDatabase, checkRowsKept, detachDatabase } from './attached';
import { restorePlan, restoresSetting, sqliteFileKind, type BackupInfo, type BackupProgress } from './backup';
import type { Repo } from './repo';
import { transact } from './transact';
import { readRows, writeRows, type RowDb } from './rowSnapshot';
import { ankiCollectionPlan, CARD_COLUMNS, CARD_RETIRE_SQL, CARD_STATE_SAVE_SQL, CARD_ROWS_SQL, CARD_UPSERT_SQL, NOTE_COLUMNS, NOTE_ROWS_SQL, NOTE_UPSERT_SQL, rowValues, type SqlValue, cardStateSaveParams } from './ankiApply';
import { SETTLED_IN_LOG_SQL } from './settledSql';

const SCHEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY, deck TEXT NOT NULL, model TEXT NOT NULL, fields TEXT NOT NULL, tags TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cards (
  id TEXT PRIMARY KEY, note_id TEXT NOT NULL, kind TEXT NOT NULL, suspended INTEGER NOT NULL DEFAULT 0,
  sched TEXT NOT NULL, state INTEGER NOT NULL, due TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS cards_due ON cards(state, due);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT, card_id TEXT NOT NULL, rating INTEGER NOT NULL,
  reviewed_at TEXT NOT NULL, state INTEGER NOT NULL, due TEXT NOT NULL, stability REAL NOT NULL, difficulty REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS deck_params (deck TEXT PRIMARY KEY, params TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS note_types (name TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS deck_settings (deck TEXT PRIMARY KEY, data TEXT NOT NULL);
-- Forms practice (src/core/forms.ts): one row per answered prompt. Franki's own, never sent to Anki.
CREATE TABLE IF NOT EXISTS form_practice (
  id INTEGER PRIMARY KEY AUTOINCREMENT, note_id TEXT NOT NULL, form_key TEXT NOT NULL,
  correct INTEGER NOT NULL, practiced_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS form_practice_at ON form_practice(practiced_at);
-- Grammar drills (src/core/grammarDrills.ts): one row per answered question. Franki's own, never
-- sent to Anki; each point's next drill is worked out from these, never stored.
CREATE TABLE IF NOT EXISTS grammar_answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, point_id TEXT NOT NULL, drill_id TEXT NOT NULL,
  kind TEXT NOT NULL, correct INTEGER NOT NULL, answered_at TEXT NOT NULL
);
-- Words the learner linked as ones they mix up (src/core/confusedPairs.ts), the smaller note id
-- first. Franki's own, never sent to Anki.
CREATE TABLE IF NOT EXISTS confused_pairs (
  note_a TEXT NOT NULL, note_b TEXT NOT NULL, linked_at TEXT NOT NULL,
  PRIMARY KEY (note_a, note_b)
);
-- Crams (src/core/cram.ts), each as JSON. Franki's own: the words are the notes with the cram's tag,
-- which is in the collection; the date, rounds and checklist stay here.
CREATE TABLE IF NOT EXISTS crams (id TEXT PRIMARY KEY, data TEXT NOT NULL);
-- Each media file's SHA-1 as of the last sync (src/anki/sync/mediaSync.ts). Not in a backup:
-- a restore clears it, so the next sync checks the restored files again.
CREATE TABLE IF NOT EXISTS anki_media (name TEXT PRIMARY KEY, sha1 TEXT NOT NULL);
-- Media files made here (a recording) and not yet sent to the sync server, with their SHA-1 when
-- made (src/anki/sync/mediaSync.ts, pushMedia). Not in a backup either.
CREATE TABLE IF NOT EXISTS anki_media_pending (name TEXT PRIMARY KEY, sha1 TEXT NOT NULL);
-- Answers given in Review and not yet written into the kept Anki collection (src/anki/owedAnswers.ts).
CREATE TABLE IF NOT EXISTS anki_owed (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL);
`;

/**
 * Columns added after a table first shipped. Append here; never edit the CREATE TABLE above,
 * which only runs on a fresh install, so a column added there never reaches an existing one.
 *
 * Each entry is skipped when its column already exists, judged by reading the table's real
 * columns (`PRAGMA table_info`). A `user_version` counter was the alternative and is
 * deliberately not used: it has to be kept in step with the schema by hand, and anything that
 * drops and recreates tables without resetting it skips migrations on a schema that lacks them.
 */
const MIGRATIONS: { table: string; column: string; sql: string }[] = [
  { table: 'cards', column: 'retired', sql: 'ALTER TABLE cards ADD COLUMN retired INTEGER NOT NULL DEFAULT 0' },
  { table: 'cards', column: 'anki_id', sql: 'ALTER TABLE cards ADD COLUMN anki_id TEXT' },
  { table: 'cards', column: 'buried_at', sql: 'ALTER TABLE cards ADD COLUMN buried_at TEXT' },
  { table: 'cards', column: 'deck', sql: 'ALTER TABLE cards ADD COLUMN deck TEXT' },
  { table: 'cards', column: 'filtered_deck', sql: 'ALTER TABLE cards ADD COLUMN filtered_deck TEXT' },
  { table: 'cards', column: 'position', sql: 'ALTER TABLE cards ADD COLUMN position INTEGER' },
  { table: 'cards', column: 'anki_mod', sql: 'ALTER TABLE cards ADD COLUMN anki_mod INTEGER' },
  { table: 'cards', column: 'filtered_due', sql: 'ALTER TABLE cards ADD COLUMN filtered_due INTEGER' },
  { table: 'cards', column: 'preview_due', sql: 'ALTER TABLE cards ADD COLUMN preview_due TEXT' },
  { table: 'cards', column: 'flag', sql: 'ALTER TABLE cards ADD COLUMN flag INTEGER' },
  { table: 'form_practice', column: 'given', sql: 'ALTER TABLE form_practice ADD COLUMN given TEXT' },
  { table: 'reviews', column: 'interday', sql: 'ALTER TABLE reviews ADD COLUMN interday INTEGER NOT NULL DEFAULT 0' },
  { table: 'reviews', column: 'deck', sql: 'ALTER TABLE reviews ADD COLUMN deck TEXT' },
  { table: 'reviews', column: 'miss', sql: 'ALTER TABLE reviews ADD COLUMN miss TEXT' },
];

/** The repo's connection as rowSnapshot.ts reads and writes it. */
function rowDb(db: SQLite.SQLiteDatabase): RowDb {
  return {
    all: (sql, params) => db.getAllAsync<Record<string, unknown>>(sql, params as SQLite.SQLiteBindValue[]),
    run: async (sql, params) => { await db.runAsync(sql, params as SQLite.SQLiteBindValue[]); },
  };
}

async function migrate(db: SQLite.SQLiteDatabase) {
  const columns = new Map<string, Set<string>>();
  for (const m of MIGRATIONS) {
    if (!columns.has(m.table)) {
      const rows = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${m.table})`);
      columns.set(m.table, new Set(rows.map((r) => r.name)));
    }
    const have = columns.get(m.table)!;
    if (have.has(m.column)) continue;
    await db.execAsync(m.sql);
    have.add(m.column);
  }
}

/**
 * Backup and restore, which only the SQLite repo can do: they work on database files, and carry
 * the media folder and the kept Anki collection in and out with them.
 */
export interface BackupStore {
  /** Writes a consistent copy of the whole database, media included, to `path` (a file path, not a URI). */
  backupTo(path: string, onProgress?: (p: BackupProgress) => void): Promise<{ media: number; cards: number }>;
  /**
   * An automatic backup (src/db/autoBackup.ts): `backupTo` without the media table, and not counted
   * as the last backup, since a copy kept on the phone is lost with it.
   */
  autoBackupTo(path: string): Promise<void>;
  /** Replaces everything here, media included, with the backup at `path`. Throws `NotABackupError` for another kind of file. */
  restoreFrom(path: string): Promise<{ notes: number; cards: number; media: number }>;
  /** What the SQLite file at `path` is: one of our backups, or something else. */
  sqliteFileKind(path: string): Promise<'backup' | 'other'>;
  /** When `backupTo` last succeeded (ISO), or null. Kept outside what a restore replaces. */
  lastBackupAt(): Promise<string | null>;
  /** When the last backup was made and what it held, or null. Kept outside what a restore replaces. */
  lastBackupInfo(): Promise<BackupInfo | null>;
  /** The deck list as last loaded (`encodeDeckSnapshot`), for the next cold start to show at once. Not in a backup. */
  deckListSnapshot(): Promise<string | null>;
  saveDeckListSnapshot(json: string): Promise<void>;
}

// The file keeps its first name: renaming it would leave an installed copy's data behind.
export async function openRepo(name = 'flashcards.db'): Promise<Repo & BackupStore & AnkiLink> {
  // Before any connection opens: every one opened after this has Anki's collation, so a sync
  // can write Anki's decks, deck options, note types and tags (modules/anki-unicase). A build
  // without the module returns false, and a sync downloads whole collections for those instead.
  registerUnicase();
  const db = await SQLite.openDatabaseAsync(name);
  // A sync writes the kept Anki collection on a connection of its own; reads of it here wait out
  // that sync's commit instead of failing with "database is locked".
  await db.execAsync('PRAGMA busy_timeout = 5000');
  await db.execAsync(SCHEMA);
  await migrate(db);
  const collectionSettings = async (): Promise<CollectionSettings> => {
    const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'collection_settings'");
    try { return { ...DEFAULT_COLLECTION_SETTINGS, ...(r ? JSON.parse(r.value) : {}) }; } catch { return DEFAULT_COLLECTION_SETTINGS; }
  };
  const anki = makeAnkiLink(db, collectionSettings);

  // Gates saved on the phone before they moved into the collection: written there once, then
  // dropped from the phone's row. In the background and retried by the next read if it fails
  // (a sync holding the collection), so no screen waits on it.
  let movingGates = false;
  const moveLocalGates = async (gates: Map<string, number>) => {
    try {
      for (const [deck, cap] of gates) {
        if (!(await anki.setAnkiProgressGate(deck, cap))) continue;
        const row = await db.getFirstAsync<{ data: string }>('SELECT data FROM deck_settings WHERE deck = ?', deck);
        if (!row) continue;
        const { gateCap: _moved, ...rest } = JSON.parse(row.data) as DeckSettings;
        await db.runAsync('INSERT OR REPLACE INTO deck_settings (deck, data) VALUES (?, ?)', deck, JSON.stringify(rest));
      }
    } catch { /* the next read tries again */ }
  };

  // Crams are kept in the collection (src/anki/crams.ts) when there is one, so a sync and the MCP reach them; on the
  // phone alone are the ones saved before that, and the finished ones moved out of it (`archived`). The first are
  // written there once, in the background, and retried by the next read if that fails (a sync holding the collection).
  const localCrams = async (): Promise<Cram[]> => {
    const rows = await db.getAllAsync<{ data: string }>('SELECT data FROM crams');
    return rows.map((r) => parseCram(r.data)).filter((c): c is Cram => !!c);
  };
  const keepOnPhone = async (crams: Cram[]) => {
    for (const c of crams) await db.runAsync('INSERT OR REPLACE INTO crams (id, data) VALUES (?, ?)', c.id, JSON.stringify(c));
  };
  let movingCrams = false;
  const moveLocalCrams = async (unmoved: Cram[]) => {
    try {
      const written = await anki.writeAnkiCrams(unmoved, []);
      if (!written) return;
      for (const c of unmoved) await db.runAsync('DELETE FROM crams WHERE id = ?', c.id);
      await keepOnPhone(written.archived);
    } catch { /* the next read tries again */ }
  };

  /** The copy itself, for `backupTo` and `autoBackupTo`; the caller holds the Anki lock. */
  const writeBackup = async (path: string, withMedia: boolean, onProgress?: (p: BackupProgress) => void): Promise<{ media: number }> => {
    onProgress?.({ phase: 'database', done: 0, total: 1 });
    // VACUUM INTO writes a self-contained copy, WAL pages included, without closing anything.
    await db.runAsync('VACUUM INTO ?', path);
    // Media lives in files, not the database, so it's added to the copy as a table: a backup
    // without it would restore cards whose images and sounds are gone.
    // An automatic backup leaves it out (no table at all, so a restore keeps the files here).
    const files = withMedia ? listMedia() : [];
    if (withMedia) {
      await attachDatabase(db, 'backup', path);
      try {
        await db.execAsync('CREATE TABLE backup.media (name TEXT PRIMARY KEY, data BLOB NOT NULL)');
        for (const [i, f] of files.entries()) {
          await db.runAsync('INSERT INTO backup.media (name, data) VALUES (?, ?)', f.name, await f.bytes());
          // Every 25th file: a screen updating per file would cost more than the copy.
          if ((i + 1) % 25 === 0 || i + 1 === files.length) onProgress?.({ phase: 'media', done: i + 1, total: files.length });
        }
        await checkRowsKept(db, 'backup.media', files.length);
      } finally {
        await detachDatabase(db, 'backup');
      }
    }
    // The kept Anki collection too, in 1 MB pieces so it never has to be in memory whole: a
    // backup without it would restore answers that can no longer be sent to Anki.
    const kept = await anki.keptCollection();
    if (kept) {
      onProgress?.({ phase: 'anki', done: 0, total: 1 });
      await attachDatabase(db, 'backup', path);
      try {
        await db.execAsync('CREATE TABLE backup.anki_collection (seq INTEGER PRIMARY KEY, data BLOB NOT NULL)');
        const src = fileSource(kept);
        let pieces = 0;
        for (; ; pieces++) {
          const chunk = await src.read(1024 * 1024);
          if (chunk === null) break;
          await db.runAsync('INSERT INTO backup.anki_collection (seq, data) VALUES (?, ?)', pieces, chunk);
        }
        await checkRowsKept(db, 'backup.anki_collection', pieces);
      } finally {
        await detachDatabase(db, 'backup');
      }
    }
    return { media: files.length };
  };

  const rowToCard = (r: any): Card => ({
    id: r.id, noteId: r.note_id, kind: r.kind, suspended: !!r.suspended, retired: !!r.retired, ankiId: r.anki_id ?? undefined,
    buriedAt: r.buried_at ?? undefined, deck: r.deck ?? undefined, filteredDeck: r.filtered_deck ?? undefined,
    position: r.position ?? undefined, ankiMod: r.anki_mod ?? undefined, filteredDue: r.filtered_due ?? undefined,
    previewDue: r.preview_due ?? undefined, flag: r.flag || undefined, sched: JSON.parse(r.sched),
  });
  const rowToNote = (r: any): Note => ({
    id: r.id, deck: r.deck, model: r.model, fields: JSON.parse(r.fields), tags: JSON.parse(r.tags),
  });

  return {
    async upsertNotesAndCards(notes, cards) {
      await transact(db, async () => {
        for (const n of notes) {
          await db.runAsync(
            'INSERT OR REPLACE INTO notes (id, deck, model, fields, tags) VALUES (?, ?, ?, ?, ?)',
            n.id, n.deck, n.model, JSON.stringify(n.fields), JSON.stringify(n.tags),
          );
        }
        // Retire the cards a note no longer generates (a Generate* field turned off in Anki).
        const idsByNote = new Map<string, string[]>(notes.map((n) => [n.id, []]));
        for (const c of cards) idsByNote.get(c.noteId)?.push(c.id);
        for (const [noteId, ids] of idsByNote) {
          await db.runAsync(
            `UPDATE cards SET retired = 1 WHERE note_id = ? AND id NOT IN (${ids.map(() => '?').join(', ')})`,
            noteId, ...ids,
          );
        }
        for (const c of cards) {
          // Re-importing the same note must not wipe existing review progress: scheduling is
          // overwritten only on a card still New. Every card here is generated again, so it is
          // never retired. Suspension, a flag and a bury are kept as they are: neither a TSV nor
          // the note editor carries one (an Anki import goes through applyAnkiCollection).
          await db.runAsync(
            'INSERT INTO cards (id, note_id, kind, suspended, retired, anki_id, buried_at, deck, filtered_deck, position, anki_mod, filtered_due, preview_due, flag, sched, state, due) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ' +
              'ON CONFLICT(id) DO UPDATE SET retired = 0, anki_id = COALESCE(excluded.anki_id, cards.anki_id), ' +
              'deck = excluded.deck, filtered_deck = excluded.filtered_deck, position = excluded.position, ' +
              'anki_mod = excluded.anki_mod, filtered_due = excluded.filtered_due, preview_due = excluded.preview_due, ' +
              'sched = CASE WHEN cards.state = 0 THEN excluded.sched ELSE cards.sched END, ' +
              'due = CASE WHEN cards.state = 0 THEN excluded.due ELSE cards.due END, ' +
              'state = CASE WHEN cards.state = 0 THEN excluded.state ELSE cards.state END',
            c.id, c.noteId, c.kind, c.suspended ? 1 : 0, c.ankiId ?? null, c.buriedAt ?? null, c.deck ?? null, c.filteredDeck ?? null, c.position ?? null,
            c.ankiMod ?? null, c.filteredDue ?? null, c.previewDue ?? null, c.flag ?? 0,
            JSON.stringify(c.sched), c.sched.state, c.sched.due,
          );
        }
      });
    },
    async applyAnkiCollection(notes, cards) {
      // Only the rows that change (ankiApply.ts), each through one prepared statement: rewriting
      // every row, one async call each, was most of a refresh after a sync.
      await transact(db, async () => {
        const [noteRows, cardRows] = await Promise.all([
          db.getAllAsync<Record<string, unknown>>(NOTE_ROWS_SQL), db.getAllAsync<Record<string, unknown>>(CARD_ROWS_SQL),
        ]);
        const plan = ankiCollectionPlan(
          { notes: noteRows.map((r) => rowValues(r, NOTE_COLUMNS)), cards: cardRows.map((r) => rowValues(r, CARD_COLUMNS)) },
          notes, cards,
        );
        const runAll = async (sql: string, rows: SqlValue[][]) => {
          if (!rows.length) return;
          const statement = await db.prepareAsync(sql);
          try {
            for (const r of rows) await statement.executeAsync(r);
          } finally {
            await statement.finalizeAsync();
          }
        };
        await runAll(NOTE_UPSERT_SQL, plan.notes);
        // Anki's cards no longer in the collection: retired, keeping their history here.
        await runAll(CARD_RETIRE_SQL, plan.retire.map((id) => [id]));
        // Anki's copy is the record: everything is overwritten, studied here or not.
        await runAll(CARD_UPSERT_SQL, plan.cards);
      });
    },
    async listNotes() {
      return (await db.getAllAsync('SELECT * FROM notes')).map(rowToNote);
    },
    async deleteNote(id) {
      await transact(db, async () => {
        await db.runAsync('DELETE FROM reviews WHERE card_id IN (SELECT id FROM cards WHERE note_id = ?)', id);
        await db.runAsync('DELETE FROM form_practice WHERE note_id = ?', id);
        await db.runAsync('DELETE FROM confused_pairs WHERE note_a = ? OR note_b = ?', id, id);
        await db.runAsync('DELETE FROM cards WHERE note_id = ?', id);
        await db.runAsync('DELETE FROM notes WHERE id = ?', id);
      });
    },
    async getNote(id) {
      const r = await db.getFirstAsync('SELECT * FROM notes WHERE id = ?', id);
      return r ? rowToNote(r) : undefined;
    },
    async deleteNotesAndCards(noteIds, cardIds) {
      await transact(db, async () => {
        for (const id of noteIds) {
          await db.runAsync('DELETE FROM reviews WHERE card_id IN (SELECT id FROM cards WHERE note_id = ?)', id);
          await db.runAsync('DELETE FROM form_practice WHERE note_id = ?', id);
          await db.runAsync('DELETE FROM confused_pairs WHERE note_a = ? OR note_b = ?', id, id);
          await db.runAsync('DELETE FROM cards WHERE note_id = ?', id);
          await db.runAsync('DELETE FROM notes WHERE id = ?', id);
        }
        for (const id of cardIds) {
          await db.runAsync('DELETE FROM reviews WHERE card_id = ?', id);
          await db.runAsync('DELETE FROM cards WHERE id = ?', id);
        }
      });
    },
    async snapshotRows(scope) {
      return readRows(rowDb(db), scope);
    },
    async restoreRows(scope, rows) {
      await transact(db, () => writeRows(rowDb(db), scope, rows));
    },
    async renameDeck(from, to) {
      // The deck and those under it, in each column: "A" takes "A" and "A::...", not "AB".
      const under = (col: string) => `(${col} = ? OR substr(${col}, 1, length(?)) = ?)`;
      const args = [from, `${from}::`, `${from}::`];
      const renamed = (col: string) => `? || substr(${col}, length(?) + 1)`;
      await transact(db, async () => {
        await db.runAsync(`UPDATE notes SET deck = ${renamed('deck')} WHERE ${under('deck')}`, to, from, ...args);
        await db.runAsync(`UPDATE cards SET deck = ${renamed('deck')} WHERE ${under('deck')}`, to, from, ...args);
        await db.runAsync(`UPDATE cards SET filtered_deck = ${renamed('filtered_deck')} WHERE ${under('filtered_deck')}`, to, from, ...args);
        // The answers too, or the renamed deck would offer today's limit again.
        await db.runAsync(`UPDATE reviews SET deck = ${renamed('deck')} WHERE ${under('deck')}`, to, from, ...args);
        // Settings kept by deck: any left under the new name by a deck deleted in Anki give way.
        for (const table of ['deck_params', 'deck_settings']) {
          await db.runAsync(`UPDATE OR REPLACE ${table} SET deck = ${renamed('deck')} WHERE ${under('deck')}`, to, from, ...args);
        }
      });
    },
    async forgetDeck(deck) {
      await transact(db, async () => {
        for (const table of ['deck_params', 'deck_settings']) {
          await db.runAsync(`DELETE FROM ${table} WHERE deck = ? OR substr(deck, 1, length(?)) = ?`, deck, `${deck}::`, `${deck}::`);
        }
      });
    },
    async listCards(deck) {
      // The deck and its subdecks: "A" takes "A" and "A::...", not "AB". length() counts
      // characters, as substr() does; a JS string's length counts UTF-16 units, so with an emoji
      // in the name ("👅 Languages") the prefix came out short and every subdeck was missed.
      const rows = deck
        ? await db.getAllAsync(
            'SELECT c.* FROM cards c JOIN notes n ON n.id = c.note_id WHERE n.deck = ? OR substr(n.deck, 1, length(?)) = ?',
            deck, `${deck}::`, `${deck}::`,
          )
        : await db.getAllAsync('SELECT * FROM cards');
      return rows.map(rowToCard);
    },
    async saveCard(c) {
      await db.runAsync(
        'UPDATE cards SET suspended = ?, retired = ?, buried_at = ?, deck = ?, filtered_deck = ?, position = ?, anki_mod = ?, filtered_due = ?, preview_due = ?, flag = ?, ' +
          'sched = ?, state = ?, due = ? WHERE id = ?',
        c.suspended ? 1 : 0, c.retired ? 1 : 0, c.buriedAt ?? null, c.deck ?? null, c.filteredDeck ?? null, c.position ?? null,
            c.ankiMod ?? null, c.filteredDue ?? null, c.previewDue ?? null, c.flag ?? 0,
        JSON.stringify(c.sched), c.sched.state, c.sched.due, c.id,
      );
    },
    async saveCardState(c) {
      await db.runAsync(CARD_STATE_SAVE_SQL, ...cardStateSaveParams(c));
    },
    async addReview(e: ReviewLogEntry) {
      const r = await db.runAsync(
        'INSERT INTO reviews (card_id, rating, reviewed_at, state, due, stability, difficulty, interday, deck, miss) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        e.cardId, e.rating, e.reviewedAt, e.state, e.due, e.stability, e.difficulty, e.interday ? 1 : 0, e.deck ?? null, e.miss ?? null,
      );
      return r.lastInsertRowId;
    },
    async deleteReview(id) {
      await db.runAsync('DELETE FROM reviews WHERE id = ?', id);
    },
    async addPractice(p) {
      await db.runAsync(
        'INSERT INTO form_practice (note_id, form_key, correct, practiced_at, given) VALUES (?, ?, ?, ?, ?)',
        p.noteId, p.key, p.correct ? 1 : 0, p.practicedAt, p.given ?? null,
      );
    },
    async markPractice(p, correct) {
      await db.runAsync(
        'UPDATE form_practice SET correct = ? WHERE note_id = ? AND form_key = ? AND practiced_at = ?',
        correct ? 1 : 0, p.noteId, p.key, p.practicedAt,
      );
    },
    async listPractice(since) {
      // ISO strings are all UTC, so comparing them as text compares the instants.
      const rows = await db.getAllAsync<{ note_id: string; form_key: string; correct: number; practiced_at: string; given: string | null }>(
        'SELECT note_id, form_key, correct, practiced_at, given FROM form_practice WHERE practiced_at >= ? ORDER BY practiced_at',
        since ? since.toISOString() : '',
      );
      return rows.map((r) => ({ noteId: r.note_id, key: r.form_key, correct: !!r.correct, practicedAt: r.practiced_at, ...(r.given != null ? { given: r.given } : {}) }));
    },
    async addGrammarAnswer(a) {
      await db.runAsync(
        'INSERT INTO grammar_answers (point_id, drill_id, kind, correct, answered_at) VALUES (?, ?, ?, ?, ?)',
        a.pointId, a.drillId, a.kind, a.correct ? 1 : 0, a.answeredAt,
      );
    },
    async markGrammarAnswer(a, correct) {
      await db.runAsync('UPDATE grammar_answers SET correct = ? WHERE point_id = ? AND drill_id = ? AND answered_at = ?', correct ? 1 : 0, a.pointId, a.drillId, a.answeredAt);
    },
    async listGrammarAnswers() {
      const rows = await db.getAllAsync<{ point_id: string; drill_id: string; kind: string; correct: number; answered_at: string }>(
        'SELECT point_id, drill_id, kind, correct, answered_at FROM grammar_answers ORDER BY answered_at',
      );
      return rows.map((r) => ({ pointId: r.point_id, drillId: r.drill_id, kind: r.kind === 'which' ? 'which' : r.kind === 'card' ? 'card' : 'gap', correct: !!r.correct, answeredAt: r.answered_at }));
    },
    async listConfusedPairs() {
      const rows = await db.getAllAsync<{ note_a: string; note_b: string; linked_at: string }>('SELECT note_a, note_b, linked_at FROM confused_pairs ORDER BY linked_at');
      return rows.map((r) => ({ a: r.note_a, b: r.note_b, linkedAt: r.linked_at }));
    },
    async saveConfusedPair(pair) {
      await db.runAsync('INSERT OR IGNORE INTO confused_pairs (note_a, note_b, linked_at) VALUES (?, ?, ?)', pair.a, pair.b, pair.linkedAt);
    },
    async deleteConfusedPair(x, y) {
      const [a, b] = x < y ? [x, y] : [y, x];
      await db.runAsync('DELETE FROM confused_pairs WHERE note_a = ? AND note_b = ?', a, b);
    },
    async listCrams() {
      const local = await localCrams();
      const kept = await anki.ankiCrams();
      if (!kept) return local.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const { crams, unmoved } = mergeCrams(kept, local);
      if (unmoved.length && !movingCrams) { movingCrams = true; moveLocalCrams(unmoved).finally(() => { movingCrams = false; }); }
      return crams;
    },
    async saveCram(cram) {
      const written = await anki.writeAnkiCrams([cram], []);
      if (!written) {
        await db.runAsync('INSERT OR REPLACE INTO crams (id, data) VALUES (?, ?)', cram.id, JSON.stringify(cram));
        return;
      }
      // In the collection now, unless it was a finished one moved straight back out.
      await db.runAsync('DELETE FROM crams WHERE id = ?', cram.id);
      await keepOnPhone(written.archived);
    },
    async deleteCram(id) {
      await anki.writeAnkiCrams([], [id]);
      await db.runAsync('DELETE FROM crams WHERE id = ?', id);
    },
    async formsAnswerMode() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'forms_answer_mode'");
      return r?.value === 'type' ? 'type' : 'pick';
    },
    async saveFormsAnswerMode(mode) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('forms_answer_mode', ?)", mode);
    },
    async formTablesDone() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'form_tables_done'");
      try {
        const parsed: unknown = r ? JSON.parse(r.value) : [];
        return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
      } catch {
        return [];
      }
    },
    async saveFormTableDone(key) {
      // One statement, so two tables finishing at once can't write over each other.
      await db.runAsync(
        "INSERT INTO settings (key, value) VALUES ('form_tables_done', json_array(?)) ON CONFLICT(key) DO UPDATE SET value = CASE WHEN EXISTS (SELECT 1 FROM json_each(settings.value) WHERE json_each.value = ?) THEN settings.value ELSE json_insert(settings.value, '$[#]', ?) END",
        key, key, key,
      );
    },
    async formTableDays() {
      const rows = await db.getAllAsync<{ key: string; value: string }>("SELECT key, value FROM settings WHERE key IN ('form_table_day', 'form_table_day_noun')");
      const of = (key: string) => rows.find((r) => r.key === key)?.value;
      const [verb, noun] = [of('form_table_day'), of('form_table_day_noun')];
      return { ...(verb ? { verb } : {}), ...(noun ? { noun } : {}) };
    },
    async saveFormTableDay(kind, day) {
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', kind === 'verb' ? 'form_table_day' : 'form_table_day_noun', day);
    },
    async grammarHintsDismissed() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'grammar_hints_dismissed'");
      try {
        const parsed: unknown = r ? JSON.parse(r.value) : {};
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
      } catch {
        return {};
      }
    },
    async saveGrammarHintsDismissed(dismissed) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('grammar_hints_dismissed', ?)", JSON.stringify(dismissed));
    },
    async voiceSettings() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'voices'");
      return parseVoiceSettings(r?.value);
    },
    async saveVoiceSettings(settings) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('voices', ?)", JSON.stringify(settings));
    },
    async answerButtons() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'answer_buttons'");
      return parseAnswerButtons(r?.value);
    },
    async saveAnswerButtons(choice) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('answer_buttons', ?)", choice);
    },
    collectionSettings,
    async saveCollectionSettings(settings) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('collection_settings', ?)", JSON.stringify(settings));
    },
    async swipeToRate() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'swipe_to_rate'");
      return r?.value === '1';
    },
    async gestures() {
      return (await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'gestures'"))?.value ?? null;
    },
    async saveGestures(json) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('gestures', ?)", json);
    },
    async saveSwipeToRate(on) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('swipe_to_rate', ?)", on ? '1' : '0');
    },
    async showCardHints() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'show_card_hints'");
      return r?.value === '1';
    },
    async saveShowCardHints(on) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('show_card_hints', ?)", on ? '1' : '0');
    },
    async showAnswerReading() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'show_answer_reading'");
      return r?.value !== '0';
    },
    async saveShowAnswerReading(on) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('show_answer_reading', ?)", on ? '1' : '0');
    },
    async askOwnHook() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'ask_own_hook'");
      return r?.value !== '0';
    },
    async saveAskOwnHook(on) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('ask_own_hook', ?)", on ? '1' : '0');
    },
    async answerFirst() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'answer_first'");
      return r?.value !== '0';
    },
    async saveAnswerFirst(on) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('answer_first', ?)", on ? '1' : '0');
    },
    async answerFirstOff() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'answer_first_off'");
      return parseAnswerFirstOff(r?.value);
    },
    async saveAnswerFirstOff(languages) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('answer_first_off', ?)", JSON.stringify(languages));
    },
    async listenByItself() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'listen_by_itself'");
      return r?.value === '1';
    },
    async saveListenByItself(on) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('listen_by_itself', ?)", on ? '1' : '0');
    },
    async showSenseCount() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'show_sense_count'");
      return r?.value !== '0';
    },
    async saveShowSenseCount(on) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('show_sense_count', ?)", on ? '1' : '0');
    },
    async showGenderCue() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'show_gender_cue'");
      return r?.value === '1';
    },
    async saveShowGenderCue(on) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('show_gender_cue', ?)", on ? '1' : '0');
    },
    async answerBySpeaking() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'answer_by_speaking'");
      return r?.value === '1';
    },
    async saveAnswerBySpeaking(on) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('answer_by_speaking', ?)", on ? '1' : '0');
    },
    async thaiTextSize() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'thai_text_size'");
      return parseThaiTextSize(r?.value);
    },
    async saveThaiTextSize(size) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('thai_text_size', ?)", size);
    },
    async furiganaMode() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'furigana'");
      return parseFuriganaMode(r?.value);
    },
    async saveFuriganaMode(mode) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('furigana', ?)", mode);
    },
    async fontSettings() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'app_font'");
      return parseFontSettings(r?.value);
    },
    async saveFontSettings(settings) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('app_font', ?)", JSON.stringify(settings));
    },
    async listReviews(since) {
      // ISO strings are all UTC, so comparing them as text compares the instants.
      const rows = await db.getAllAsync<{ card_id: string; rating: number; reviewed_at: string; state: number; due: string; stability: number; difficulty: number; interday: number; deck: string | null }>(
        'SELECT card_id, rating, reviewed_at, state, due, stability, difficulty, interday, deck FROM reviews WHERE reviewed_at >= ? ORDER BY reviewed_at', since.toISOString(),
      );
      return rows.map((r) => ({
        cardId: r.card_id, rating: r.rating as ReviewLogEntry['rating'], reviewedAt: r.reviewed_at,
        state: r.state, due: r.due, stability: r.stability, difficulty: r.difficulty, interday: !!r.interday, deck: r.deck ?? undefined,
      }));
    },
    async listSettledOnce() {
      const rows = await db.getAllAsync<{ card_id: string }>(SETTLED_IN_LOG_SQL);
      return new Set(rows.map((r) => r.card_id));
    },
    async listMissAnswers() {
      // Every answer on a card that has had a reason chosen, oldest first: the reminder counts the
      // answers that came after it. The id orders them, as a review's time can repeat to the second.
      const rows = await db.getAllAsync<{ card_id: string; reviewed_at: string; miss: string | null }>(
        'SELECT card_id, reviewed_at, miss FROM reviews WHERE card_id IN (SELECT card_id FROM reviews WHERE miss IS NOT NULL) ORDER BY id',
      );
      return rows.map((r) => ({ cardId: r.card_id, reviewedAt: r.reviewed_at, ...(r.miss != null ? { miss: r.miss } : {}) }));
    },
    async saveDeckParams(params) {
      await transact(db, async () => {
        for (const [deck, p] of params) {
          await db.runAsync('INSERT OR REPLACE INTO deck_params (deck, params) VALUES (?, ?)', deck, JSON.stringify(p));
        }
      });
    },
    async saveNoteTypes(types) {
      await transact(db, async () => {
        for (const t of types) {
          await db.runAsync('INSERT OR REPLACE INTO note_types (name, data) VALUES (?, ?)', t.name, JSON.stringify(t));
        }
      });
    },
    async listNoteTypes() {
      const rows = await db.getAllAsync<{ name: string; data: string }>('SELECT * FROM note_types');
      return new Map(rows.map((r) => [r.name, JSON.parse(r.data) as NoteType]));
    },
    async listDeckSettings() {
      const rows = await db.getAllAsync<{ deck: string; data: string }>('SELECT * FROM deck_settings');
      const local = new Map(rows.map((r) => [r.deck, JSON.parse(r.data) as DeckSettings]));
      // Progress gates live in the kept collection (src/anki/progressGates.ts): read without the lock,
      // so a sync in progress never holds up a screen's settings. Unreadable, the phone's own apply.
      try {
        const names = new Set((await anki.ankiDecks()).map((d) => d.name));
        if (!names.size) return local;
        const { settings, unmoved } = withCollectionGates(local, await anki.ankiProgressGates(), names);
        if (unmoved.size && !movingGates) { movingGates = true; moveLocalGates(unmoved).finally(() => { movingGates = false; }); }
        // Daily goals are kept there the same way (src/anki/dailyGoals.ts).
        const withGoals = withCollectionGoals(settings, await anki.ankiDailyGoals(), await anki.ankiDailyGoalMinutes(), await anki.ankiDailyGoalAverage(), await anki.ankiGoalReplaced(), names);
        // So is the daily time budget, which a deck in it replaces its own goal for (src/anki/timeBudget.ts).
        return withCollectionBudget(withGoals, await anki.ankiTimeBudget(), names);
      } catch { return local; }
    },
    async saveDeckSettings(deck, settings) {
      // A deck Anki has keeps its gate in the collection, not here. A failed write throws, so the
      // screen says so and reads back what's stored.
      // So does its daily goal (src/anki/dailyGoals.ts).
      // And what the goal replaced, so whichever device turns it off puts that back.
      const { gateCap, dailyGoal, goalUnit, goalFit, budgetWeight, goalReplaced, ...rest } = settings;
      let keep = settings;
      if ((await anki.ankiDecks()).some((d) => d.name === deck)) {
        if ((await anki.ankiProgressGates()).get(deck) !== gateCap) await anki.setAnkiProgressGate(deck, gateCap);
        const inCards = (await anki.ankiDailyGoals()).get(deck);
        const inMinutes = (await anki.ankiDailyGoalMinutes()).get(deck);
        const unit = goalUnit ?? 'cards';
        // The goal is in the value for its unit and in no other.
        if ((unit === 'cards' ? inCards : inMinutes) !== dailyGoal || (unit === 'cards' ? inMinutes : inCards) !== undefined) await anki.setAnkiDailyGoal(deck, dailyGoal, unit);
        // Whether it holds to the average of the days or to every day, in a value of its own.
        if ((await anki.ankiDailyGoalAverage()).has(deck) !== (dailyGoal !== undefined && goalFit === 'average')) await anki.setAnkiGoalAverage(deck, dailyGoal !== undefined && goalFit === 'average');
        // And its weight in the daily time budget, which exists before any deck joins it (a weight with no budget is kept nowhere).
        const budget = await anki.ankiTimeBudget();
        if (budget && budget.decks.get(deck) !== budgetWeight) await anki.setAnkiBudgetWeight(deck, budgetWeight);
        if ((await anki.ankiGoalReplaced()).get(deck) !== goalReplaced) await anki.setAnkiGoalReplaced(deck, goalReplaced);
        keep = rest;
      }
      await db.runAsync('INSERT OR REPLACE INTO deck_settings (deck, data) VALUES (?, ?)', deck, JSON.stringify(keep));
    },
    async listDeckParams() {
      const rows = await db.getAllAsync<{ deck: string; params: string }>('SELECT * FROM deck_params');
      return new Map(rows.map((r) => [r.deck, JSON.parse(r.params) as DeckParams]));
    },
    // Under the Anki lock, so a sync or an answer can't write the kept collection while it's copied.
    backupTo: (path, onProgress) => anki.lockAnki(async () => {
      const { media } = await writeBackup(path, true, onProgress);
      const cards = (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM cards'))?.n ?? 0;
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('last_backup_info', ?)", JSON.stringify({ cards, media }));
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('last_backup_at', ?)", new Date().toISOString());
      return { media, cards };
    }),
    autoBackupTo: (path) => anki.lockAnki(async () => {
      await writeBackup(path, false);
    }),
    async lastBackupInfo() {
      const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'last_backup_at'");
      const at = row?.value;
      if (!at) return null;
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'last_backup_info'");
      let held: { cards?: unknown; media?: unknown } = {};
      try { held = r ? JSON.parse(r.value) : {}; } catch { /* kept before counts were: show the time alone */ }
      const n = (v: unknown) => (typeof v === 'number' ? v : null);
      return { at, cards: n(held.cards), media: n(held.media) };
    },
    async lastBackupAt() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'last_backup_at'");
      return r?.value ?? null;
    },
    async deckListSnapshot() {
      const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'deck_list_snapshot'");
      return r?.value ?? null;
    },
    async saveDeckListSnapshot(json) {
      await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('deck_list_snapshot', ?)", json);
    },
    // Under the Anki lock: the kept collection is swapped, which a sync's own connection mustn't be holding.
    restoreFrom: (path) => anki.lockAnki(async () => {
      const columnsOf = async (schema: 'main' | 'backup') => {
        const tables = await db.getAllAsync<{ name: string }>(
          `SELECT name FROM ${schema}.sqlite_master WHERE type = 'table'`,
        );
        const out = new Map<string, string[]>();
        for (const { name } of tables) {
          const cols = await db.getAllAsync<{ name: string }>(`PRAGMA ${schema}.table_info(${JSON.stringify(name)})`);
          out.set(name, cols.map((c) => c.name));
        }
        return out;
      };
      // ATTACH can't run inside a transaction, so it brackets the one that does the work.
      let media = 0;
      const incoming = new File(ankiFolder(), 'restoring.anki2');
      await attachDatabase(db, 'backup', path);
      try {
        const plan = restorePlan(await columnsOf('main'), await columnsOf('backup'));
        // The kept Anki collection, and the settings that go with it, are the backup's: replaced
        // by its copy, or removed when the backup has none. Its copy is written beside the current
        // one before anything changes, so a failure reading it leaves the rows and the collection
        // as they were, never the backup's cards with this phone's collection.
        const hasAnki = await db.getFirstAsync("SELECT 1 FROM backup.sqlite_master WHERE type = 'table' AND name = 'anki_collection'");
        if (hasAnki) {
          const sink = fileSink(incoming);
          for await (const row of db.getEachAsync<{ data: Uint8Array }>('SELECT data FROM backup.anki_collection ORDER BY seq')) {
            await sink.write(row.data);
          }
          await sink.close();
        }
        await transact(db, async () => {
          for (const { table, columns } of plan) {
            await db.execAsync(`DELETE FROM main.${table}`);
            if (columns.length === 0) continue;
            const cols = columns.join(', ');
            await db.execAsync(`INSERT INTO main.${table} (${cols}) SELECT ${cols} FROM backup.${table}`);
          }
        });
        // Media after the rows, so a backup that fails to read leaves the cards and their files
        // as they were. A backup made before media was backed up has no table and keeps the files.
        await anki.detachAnki();
        const kept = keptCollectionFile();
        // The current collection is copied aside until the backup's is in place, so a failed move
        // puts it back instead of leaving this phone with no collection (and its unsent answers gone).
        const aside = new File(ankiFolder(), 'restoring-previous.anki2');
        if (aside.exists) aside.delete();
        const hadKept = kept.exists;
        if (hadKept) {
          await kept.copy(aside);
          kept.delete();
        }
        try {
          if (hasAnki) await incoming.move(kept);
        } catch (e) {
          if (hadKept && aside.exists) {
            if (kept.exists) kept.delete();
            await aside.copy(kept);
          }
          throw e;
        } finally {
          if (aside.exists) aside.delete();
        }
        // Every setting but this phone's own (`restoresSetting`): the preferences, and the collection's
        // own settings (its day start, what of it was sent), go with it. A key the backup doesn't have
        // goes back to its default, as a table the backup doesn't have is emptied.
        const here = await db.getAllAsync<{ key: string }>('SELECT key FROM main.settings');
        for (const { key } of here) {
          if (restoresSetting(key)) await db.runAsync('DELETE FROM main.settings WHERE key = ?', key);
        }
        const backedUp = await db.getAllAsync<{ key: string }>('SELECT key FROM backup.settings');
        for (const { key } of backedUp) {
          if (restoresSetting(key)) await db.runAsync('INSERT INTO main.settings (key, value) SELECT key, value FROM backup.settings WHERE key = ?', key);
        }
        const hasMedia = await db.getFirstAsync("SELECT 1 FROM backup.sqlite_master WHERE type = 'table' AND name = 'media'");
        if (hasMedia) {
          clearMedia();
          for await (const row of db.getEachAsync<{ name: string; data: Uint8Array }>('SELECT name, data FROM backup.media')) {
            await writeMedia(row.name, row.data);
            media++;
          }
          await anki.forgetMediaSync();
        }
      } finally {
        if (incoming.exists) incoming.delete(); // left by a failure before it was moved into place
        await detachDatabase(db, 'backup');
        await anki.attachAnki();
      }
      const n = await db.getFirstAsync<{ notes: number; cards: number }>(
        'SELECT (SELECT COUNT(*) FROM notes) AS notes, (SELECT COUNT(*) FROM cards) AS cards',
      );
      return { notes: n?.notes ?? 0, cards: n?.cards ?? 0, media };
    }),
    async sqliteFileKind(path) {
      await attachDatabase(db, 'picked', path);
      try {
        const rows = await db.getAllAsync<{ name: string }>("SELECT name FROM picked.sqlite_master WHERE type = 'table'");
        return sqliteFileKind(rows.map((r) => r.name));
      } finally {
        await detachDatabase(db, 'picked');
      }
    },
    ...anki,
  };
}
