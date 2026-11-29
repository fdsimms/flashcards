import type { AnkiLink } from '../db/ankiLink';
import { checkAnkiDatabase, DbCheckRefused, type DbCheckReport } from './dbCheck';
import { NO_COLLECTION, type NoteStore } from './noteService';
import { refreshFromKeptCollection } from './transfer';
import { ankiDayNumber } from './writeback';

/**
 * Check Database on the phone (Settings, Decks and cards): runs `checkAnkiDatabase` on the kept collection
 * under `lockAnki`, then reads Franki's decks from it again, as after a sync. It isn't joined to Undo, as
 * Anki's isn't.
 */
export async function runDatabaseCheck(repo: NoteStore & AnkiLink, now: Date = new Date()): Promise<DbCheckReport> {
  if (!(await repo.keptCollection())) throw new DbCheckRefused(NO_COLLECTION);
  const [settings, noteTypes] = await Promise.all([repo.collectionSettings(), repo.listNoteTypes()]);
  const report = await repo.lockAnki(() => repo.withSyncConnection(async (db) => {
    const crt = Number((await db.first<{ crt: number }>('SELECT crt FROM col'))!.crt);
    const today = ankiDayNumber(Math.floor(now.getTime() / 1000), { crt, dayStartsAtHour: settings.dayStartsAtHour, creationOffset: settings.creationOffset });
    return checkAnkiDatabase(db, { now, today, noteTypes });
  }));
  await refreshFromKeptCollection(repo);
  return report;
}
