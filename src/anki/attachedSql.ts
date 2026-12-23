import { STRIP_UNICASE_SQL } from './collection';
import { BLOB_PARAM } from './protobuf';
import { DAILY_GOAL_AVERAGE_KEY, DAILY_GOAL_MINUTES_KEY, DAILY_GOALS_KEY, GOAL_REPLACED_KEY } from './dailyGoals';
import { TIME_BUDGET_KEY } from './timeBudget';
import { PROGRESS_GATES_KEY } from './progressGates';
import { AUDIO_VOICES_KEY } from './audioVoices';
import { USER_FRAMES_KEY } from './userFrames';
import { CRAMS_KEY } from './crams';
import { WEEK_FOCUS_KEY } from './weekFocus';
import { FSRS_AUTO_KEY } from './fsrsAuto';
import { NATIVE_RECORDINGS_KEY } from './nativeRecordings';
import { FORMS_FILL_KEY } from './formsFill';
import { SKILL_CARDS_KEY } from './skillSettings';
import { MAINTAINING_KEY } from './maintaining';
import { SPEAKER_KEY } from './speaker';
import { GURU_INTERVAL_DAYS } from '../core/progress';
import { BURY_CARD_SQL, CARD_ROW_SQL, CARD_STATE_SQL, CARD_STATE_UPDATE_SQL, CARD_UPDATE_SQL, COL_MODIFIED_SQL, REVLOG_INSERT_SQL } from './writeback';

/**
 * The SQL the app runs against an Anki collection attached to its own connection under a schema
 * name (`anki` for the kept one, `scratch` for a copy being read): the same statements as
 * collection.ts and writeback.ts, pointed at that schema. Pure, so tests run exactly these
 * strings with Node's SQLite.
 */

/** A read (`SELECT ... FROM table`) against an attached schema. */
export function inSchema(sql: string, schema: string): string {
  return sql.replace(/\bFROM (\w+)/g, `FROM ${schema}.$1`);
}

/** Strips Anki's collation from an attached scratch copy; run between writable_schema ON and OFF. */
export function stripUnicaseIn(schema: string): string {
  return STRIP_UNICASE_SQL.replace('UPDATE sqlite_master', `UPDATE ${schema}.sqlite_master`);
}

export const keptSql = (schema = 'anki') => ({
  cardRow: inSchema(CARD_ROW_SQL, schema),
  cardUpdate: CARD_UPDATE_SQL.replace('UPDATE cards', `UPDATE ${schema}.cards`),
  buryCard: BURY_CARD_SQL.replace('UPDATE cards', `UPDATE ${schema}.cards`),
  cardState: inSchema(CARD_STATE_SQL, schema),
  cardStateUpdate: CARD_STATE_UPDATE_SQL.replace('UPDATE cards', `UPDATE ${schema}.cards`),
  revlogInsert: REVLOG_INSERT_SQL.replace('INSERT INTO revlog', `INSERT INTO ${schema}.revlog`),
  revlogDelete: `DELETE FROM ${schema}.revlog WHERE id = ?`,
  maxRevlogId: `SELECT MAX(id) AS m FROM ${schema}.revlog`,
  crt: `SELECT crt FROM ${schema}.col`,
  colModified: COL_MODIFIED_SQL.replace('UPDATE col', `UPDATE ${schema}.col`),
  unsentSince: `SELECT COUNT(*) AS n FROM ${schema}.revlog WHERE id > ? AND usn = -1`,
  // Changes made here and not on the server yet, besides answers: notes added, edited or deleted,
  // cards suspended, buried, flagged or deleted, decks made, renamed, collapsed or studied in, presets, note
  // types, settings kept in the config, and a change only a full sync carries (`SCHEMA_CHANGED_SQL`). A sync sets their
  // usn; only a full download drops them. (NOT INDEXED: the name indexes need Anki's collation.) Left out: tags,
  // which can't be read without it and are only added with a note that's counted, and the next new card's
  // position, which moves with a note or card that's counted.
  unsentEdits: `SELECT (SELECT COUNT(*) FROM ${schema}.notes WHERE usn = -1)`
    + ` + (SELECT COUNT(*) FROM ${schema}.graves WHERE usn = -1)`
    + ` + (SELECT COUNT(*) FROM ${schema}.decks NOT INDEXED WHERE usn = -1)`
    + ` + (SELECT COUNT(*) FROM ${schema}.cards WHERE usn = -1 AND id NOT IN (SELECT cid FROM ${schema}.revlog WHERE usn = -1))`
    + ` + (SELECT COUNT(*) FROM ${schema}.deck_config NOT INDEXED WHERE usn = -1)`
    + ` + (SELECT COUNT(*) FROM ${schema}.notetypes NOT INDEXED WHERE usn = -1)`
    + ` + (SELECT COUNT(*) FROM ${schema}.config WHERE usn = -1 AND KEY <> 'nextPos')`
    + ` + (SELECT scm > ls FROM ${schema}.col) AS n`,
  revlogUsn: `SELECT usn FROM ${schema}.revlog WHERE id = ?`,
  revlogSince: `SELECT id, cid, ease, ivl, lastIvl, time, type FROM ${schema}.revlog WHERE id >= ? ORDER BY id`,
  // The cards an answer has put a week or more out since they were last forgotten on purpose (Forget writes a Manual row with no ease factor).
  settledOnce: `SELECT cid FROM ${schema}.revlog WHERE ivl >= ${GURU_INTERVAL_DAYS} OR (type = 4 AND factor = 0) GROUP BY cid`
    + ` HAVING MAX(CASE WHEN ivl >= ${GURU_INTERVAL_DAYS} THEN id END) > COALESCE(MAX(CASE WHEN type = 4 AND factor = 0 THEN id END), 0)`,
  // Every deck, for the deck list, which shows a deck with no cards too. Read by scanning, so no collation is needed.
  decks: `SELECT id, name FROM ${schema}.decks NOT INDEXED`,
  // Franki's progress gates (progressGates.ts), a config value Anki keeps without knowing it.
  gates: `SELECT val FROM ${schema}.config WHERE KEY = '${PROGRESS_GATES_KEY}'`,
  // Each deck's daily goal (dailyGoals.ts), kept the same way.
  dailyGoals: `SELECT val FROM ${schema}.config WHERE KEY = '${DAILY_GOALS_KEY}'`,
  // Each deck's daily goal in minutes (dailyGoals.ts), its own config value so an older app never reads it as cards.
  dailyGoalMinutes: `SELECT val FROM ${schema}.config WHERE KEY = '${DAILY_GOAL_MINUTES_KEY}'`,
  // The decks whose goal holds to the average of the days rather than every day (dailyGoals.ts).
  dailyGoalAverage: `SELECT val FROM ${schema}.config WHERE KEY = '${DAILY_GOAL_AVERAGE_KEY}'`,
  // The daily time budget: its total and each deck's weight (timeBudget.ts), kept the same way.
  timeBudget: `SELECT val FROM ${schema}.config WHERE KEY = '${TIME_BUDGET_KEY}'`,
  // What each deck's goal replaced, to put back when it's turned off (dailyGoals.ts), kept the same way.
  goalReplaced: `SELECT val FROM ${schema}.config WHERE KEY = '${GOAL_REPLACED_KEY}'`,
  // Each deck's skill card settings (skillSettings.ts), kept the same way.
  skillSettings: `SELECT val FROM ${schema}.config WHERE KEY = '${SKILL_CARDS_KEY}'`,
  // Whether words get native speakers' recordings (nativeRecordings.ts), kept the same way.
  nativeRecordings: `SELECT val FROM ${schema}.config WHERE KEY = '${NATIVE_RECORDINGS_KEY}'`,
  // Which languages the server fills in new words' forms for (formsFill.ts), kept the same way.
  formsFill: `SELECT val FROM ${schema}.config WHERE KEY = '${FORMS_FILL_KEY}'`,
  // Speaking about yourself (speaker.ts), kept the same way.
  speaker: `SELECT val FROM ${schema}.config WHERE KEY = '${SPEAKER_KEY}'`,
  // The languages being maintained rather than learned (maintaining.ts), kept the same way.
  maintaining: `SELECT val FROM ${schema}.config WHERE KEY = '${MAINTAINING_KEY}'`,
  // Each language's focus for the week (weekFocus.ts), kept the same way.
  weekFocus: `SELECT val FROM ${schema}.config WHERE KEY = '${WEEK_FOCUS_KEY}'`,
  // What the server's monthly FSRS check found, and each preset's last change of weights (fsrsAuto.ts), kept the same way.
  fsrsAuto: `SELECT val FROM ${schema}.config WHERE KEY = '${FSRS_AUTO_KEY}'`,
  // The Azure voice each language's new notes are recorded with (audioVoices.ts), kept the same way.
  audioVoices: `SELECT val FROM ${schema}.config WHERE KEY = '${AUDIO_VOICES_KEY}'`,
  // The frames the owner adds (userFrames.ts), kept the same way.
  userFrames: `SELECT val FROM ${schema}.config WHERE KEY = '${USER_FRAMES_KEY}'`,
  // The crams (crams.ts), kept the same way.
  crams: `SELECT val FROM ${schema}.config WHERE KEY = '${CRAMS_KEY}'`,
  // An answer's "studied today" counts (deckStats.ts). Only `common` and the stamps change, which no index covers.
  deckStats: `SELECT id, name, mtime_secs, usn, common FROM ${schema}.decks NOT INDEXED`,
  deckStatsUpdate: `UPDATE ${schema}.decks SET common = ${BLOB_PARAM}, mtime_secs = ?, usn = ? WHERE id = ?`,
});
