import { useCallback, useRef, useState } from 'react';
import { recountAfterSync, type SyncDone } from '../core/collectionChanged';
import { DAY_STARTS_AT_HOUR } from '../core/config';
import { studyDayStart } from '../core/day';
import { listedDecks } from '../core/deckNames';
import { deckRows, queueInput, type DeckRow } from '../core/deckTree';
import { drillsPerDay } from '../core/drillLimit';
import { introducedTodayCards, studiedToday } from '../core/queue';
import { quietActive } from '../core/quietMode';
import { reviewWrites } from '../core/writeQueue';
import { backupStatus, oldestAdded, type BackupStatus } from '../db/backup';
import { boostFor } from '../core/priority';
import { slotWordsWanted } from '../tools/slotWords';
import { courseWordsIn } from '../tools/courses';
import { applyPriorityStamps } from '../db/priorityStamps';
import { cramNewCards, noteAddedAt } from '../core/cram';
import { ankiToday } from '../core/order';
import type { AppRepo } from './AppContext';
import { maintainedDecks } from '../core/maintaining';
import { loadHeld } from './lookalikeHold';
import { loadMaintaining } from './maintainingPref';
import { loadQuiet } from './quietPrefs';
import { loadCrams, type CollectionRead } from './useCrams';
import type { CollapsedDecks } from './useCollapsedDecks';
import { useDeckSnapshot } from './useDeckSnapshot';
import type { useLoadProblem } from './useLoadProblem';
import { loadVacation } from './vacationPrefs';

/**
 * The deck list's rows and what is read with them: the backup reminder's line and when the first word
 * was added, the answers not yet in Anki, and the collection's "Next day starts at". `refresh` loads them all again; a failure is
 * kept in `load` (useLoadProblem), not thrown. The rows are shown from the last snapshot until the
 * first real load lands (useDeckSnapshot). `afterSync` loads them again after a sync, or only the
 * answers not yet in Anki when the rows still hold (`recountAfterSync`).
 */
export function useDeckRows(repo: AppRepo | null, collapse: CollapsedDecks, load: ReturnType<typeof useLoadProblem>) {
  const [decks, setDecks] = useState<DeckRow[]>([]);
  const [backup, setBackup] = useState<BackupStatus>();
  const [ankiUnsent, setAnkiUnsent] = useState(0);
  // When the first word was added (`oldestAdded`), null with no cards; undefined until the first load.
  const [firstAddedAt, setFirstAddedAt] = useState<number | null>();
  // The latest recount's read of every note and card, handed once to the cram cap (`takeRead`) so it
  // needn't read them again, then let go rather than held between recounts.
  const lastRead = useRef<CollectionRead>(undefined);
  const takeRead = useCallback(() => { const read = lastRead.current; lastRead.current = undefined; return read; }, []);
  const snapshot = useDeckSnapshot(repo, setDecks, collapse);
  // The collection's "Next day starts at", for counting marked words added per study day.
  const [dayStartsAtHour, setDayStartsAtHour] = useState(DAY_STARTS_AT_HOUR);
  // When the latest count began reading, once Review's answers were written.
  const countedFrom = useRef<number | undefined>(undefined);

  const refresh = useCallback(() => load.guard(async () => {
    if (!repo) return;
    // Review shows the next card before its answer is written; counting before the writes land
    // would show a deck with counts its review screen won't open with.
    await reviewWrites.idle();
    countedFrom.current = Date.now();
    const now = new Date();
    const collection = await repo.collectionSettings();
    setDayStartsAtHour(collection.dayStartsAtHour);
    const dayStart = studyDayStart(now, collection.dayStartsAtHour);
    const [notes, cards, allParams, reviews, revlog, lastBackup, savedSettings, ankiDecks] = await Promise.all([
      repo.listNotes(), repo.listCards(), repo.listDeckParams(), repo.listReviews(dayStart), repo.ankiReviewLog(dayStart),
      repo.lastBackupAt(), repo.listDeckSettings(), repo.ankiDecks(),
    ]);
    // Every answer given today, here or in Anki on another device (synced), counts toward the limits.
    // Anki's own counts of what each deck has studied today, which know where an answer was given (`studiedToday`).
    const ankiDay = ankiToday(now, collection.dayStartsAtHour, collection.collectionCreated, collection.creationOffset);
    const ankiCounters = ankiDay === undefined ? undefined : await repo.ankiDeckStudied(ankiDay);
    const studied = studiedToday({ notes, cards, reviews, revlog, now, dayStartsAtHour: collection.dayStartsAtHour, ankiCounters: ankiCounters?.length ? ankiCounters : undefined });
    const settings = await applyPriorityStamps(repo, notes, savedSettings, now);
    const quiet = quietActive(await loadQuiet(), now);
    const held = await loadHeld(repo, { notes, cards, settings, now, dayStartsAtHour: collection.dayStartsAtHour, quiet });
    const vacation = await loadVacation();
    const maintained = maintainedDecks(await loadMaintaining(repo));
    const startedToday = introducedTodayCards({ cards, reviews, revlog, now, dayStartsAtHour: collection.dayStartsAtHour });
    // A running cram's new words are counted as the review screen offers them (`cramNewCards`).
    const cramNew = cramNewCards({ crams: await loadCrams(repo), notes, cards, introducedToday: startedToday, now, dayStartsAtHour: collection.dayStartsAtHour });
    const rows = deckRows(queueInput({ notes, cards, params: allParams, studied, startedToday, cramNew, gateFor: (d) => settings.get(d)?.gateCap, ownLimitsFor: (d) => settings.get(d), drillsFor: (d) => drillsPerDay(d, settings), collection, now, held, vacation, maintained, boostFor: boostFor({ notes, settings, now, slotWords: slotWordsWanted(notes, cards), courseWords: courseWordsIn(notes, cards) }) }), listedDecks(ankiDecks, settings), (d) => settings.get(d)?.position);
    lastRead.current = { notes, cards };
    setDecks(rows);
    snapshot.save(rows, now, collection.dayStartsAtHour);
    const firstAdded = cards.length ? oldestAdded(notes.map(noteAddedAt)) : null;
    setFirstAddedAt(firstAdded);
    setBackup(backupStatus(lastBackup, now, firstAdded, collection.dayStartsAtHour));
    setAnkiUnsent((await repo.ankiStatus()).unsent);
    collapse.load();
  }), [repo, collapse.load, snapshot.save, load.guard]); // eslint-disable-line react-hooks/exhaustive-deps

  const afterSync = useCallback((done: SyncDone): Promise<void> => {
    if (recountAfterSync(done, countedFrom.current)) return refresh();
    // The sync sent this phone's answers: only the count of those still to send changed. Not through
    // `load.guard`, whose success would clear a failed count's problem.
    if (!repo) return Promise.resolve();
    return repo.ankiStatus().then((s) => setAnkiUnsent(s.unsent), () => undefined);
  }, [repo, refresh]);

  return { decks, backup, ankiUnsent, firstAddedAt, dayStartsAtHour, refresh, afterSync, takeRead };
}
