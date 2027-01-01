import { useCallback, useRef, useState } from 'react';
import { cardUp, whileNoCard } from '../core/cardUp';
import { recountAfterSync, type SyncDone } from '../core/collectionChanged';
import { DAY_STARTS_AT_HOUR } from '../core/config';
import { studyDayStart } from '../core/day';
import { listedDecks } from '../core/deckNames';
import { deckRowsSteps, queueInputSteps, type DeckRow } from '../core/deckTree';
import { introducedTodayCards, studiedToday } from '../core/queue';
import { quietActive } from '../core/quietMode';
import { readForReview } from '../core/keptIndex';
import { handBack, inSlices } from '../core/slices';
import { reviewWrites } from '../core/writeQueue';
import { backupStatus, oldestAdded, type BackupStatus } from '../db/backup';
import { boostFor } from '../core/priority';
import { drillRules } from '../tools/drillOrder';
import { firstWordsSteps } from '../tools/firstWords';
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
import { loadCatchUpLimit, publishCatchUp } from './catchUpPrefs';
import { loadVacation } from './vacationPrefs';

/**
 * The deck list's rows and what is read with them: the backup reminder's line and when the first word
 * was added, the answers not yet in Anki, and the collection's "Next day starts at". `refresh` loads them all again; a failure is
 * kept in `load` (useLoadProblem), not thrown. `recount` is the same for whatever nobody waits on (a sync, a goal tuned, the
 * deck list coming into view): it waits until no card is up to be answered, and starts over later if one comes up
 * meanwhile (src/core/cardUp.ts). A screen that has just changed something calls `refresh`. The rows are shown from the last snapshot until the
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
  // Counts run in slices, so two can be under way at once: the rows of one begun earlier never replace a later one's.
  const begun = useRef(0);
  const shown = useRef(0);

  // Counts the decks, or answers false having stopped partway because `wanted` said no.
  const count = useCallback(async (wanted: () => boolean): Promise<boolean> => {
    if (!repo) return true;
    // The thread is handed back between the parts, each of which goes through the whole collection.
    const goOn = async () => { await handBack(); return wanted(); };
    // Review shows the next card before its answer is written; counting before the writes land
    // would show a deck with counts its review screen won't open with.
    await reviewWrites.idle();
    if (!wanted()) return false;
    const run = ++begun.current;
    countedFrom.current = Date.now();
    const now = new Date();
    const collection = await repo.collectionSettings();
    setDayStartsAtHour(collection.dayStartsAtHour);
    const dayStart = studyDayStart(now, collection.dayStartsAtHour);
    const [notes, cards, allParams, reviews, revlog, lastBackup, savedSettings, ankiDecks] = await Promise.all([
      repo.listNotes(), repo.listCards(), repo.listDeckParams(), repo.listReviews(dayStart), repo.ankiReviewLog(dayStart),
      repo.lastBackupAt(), repo.listDeckSettings(), repo.ankiDecks(),
    ]);
    if (!(await goOn())) return false;
    // Every answer given today, here or in Anki on another device (synced), counts toward the limits.
    // Anki's own counts of what each deck has studied today, which know where an answer was given (`studiedToday`).
    const ankiDay = ankiToday(now, collection.dayStartsAtHour, collection.collectionCreated, collection.creationOffset);
    const ankiCounters = ankiDay === undefined ? undefined : await repo.ankiDeckStudied(ankiDay);
    const studied = studiedToday({ notes, cards, reviews, revlog, now, dayStartsAtHour: collection.dayStartsAtHour, ankiCounters: ankiCounters?.length ? ankiCounters : undefined });
    const settings = await applyPriorityStamps(repo, notes, savedSettings, now);
    const quiet = quietActive(await loadQuiet(), now);
    if (!(await goOn())) return false;
    const held = await loadHeld(repo, { notes, cards, settings, now, dayStartsAtHour: collection.dayStartsAtHour, quiet });
    if (!(await goOn())) return false;
    const vacation = await loadVacation();
    const maintained = maintainedDecks(await loadMaintaining(repo));
    const catchUpLimit = await loadCatchUpLimit(repo, { notes, cards, now, dayStartsAtHour: collection.dayStartsAtHour });
    const startedToday = introducedTodayCards({ cards, reviews, revlog, now, dayStartsAtHour: collection.dayStartsAtHour });
    // A running cram's new words are counted as the review screen offers them (`cramNewCards`).
    const cramNew = cramNewCards({ crams: await loadCrams(repo), notes, cards, introducedToday: startedToday, now, dayStartsAtHour: collection.dayStartsAtHour });
    const words = await inSlices(firstWordsSteps(notes, cards), { wanted });
    if (!words || !(await goOn())) return false;
    const input = await inSlices(queueInputSteps({ notes, cards, params: allParams, studied, startedToday, cramNew, gateFor: (d) => settings.get(d)?.gateCap, ownLimitsFor: (d) => settings.get(d), drills: drillRules(settings, allParams), collection, now, held, vacation, catchUpLimit, maintained, boostFor: boostFor({ notes, settings, now, ...words }) }), { wanted });
    if (!input) return false;
    const rows = await inSlices(deckRowsSteps(input, listedDecks(ankiDecks, settings), (d) => settings.get(d)?.position), { wanted });
    if (!rows) return false;
    if (run < shown.current) return true;
    shown.current = run;
    publishCatchUp(catchUpLimit && { waiting: input.catchUpWaiting ?? 0, lifted: catchUpLimit.lifted });
    lastRead.current = { notes, cards };
    setDecks(rows);
    snapshot.save(rows, now, collection.dayStartsAtHour);
    const firstAdded = cards.length ? oldestAdded(notes.map(noteAddedAt)) : null;
    setFirstAddedAt(firstAdded);
    setBackup(backupStatus(lastBackup, now, firstAdded, collection.dayStartsAtHour));
    setAnkiUnsent((await repo.ankiStatus()).unsent);
    collapse.load();
    // What the review opened next would otherwise work out while its first card waits. Nobody waits for this, and it stops once one is open.
    void inSlices(readForReview(notes), { wanted: () => !cardUp.isUp() }).catch(() => undefined);
    return true;
  }, [repo, collapse.load, snapshot.save]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(() => load.guard(async () => { await count(() => true); }), [count, load.guard]);
  const latest = useRef(count);
  latest.current = count;
  const [recount] = useState(() => whileNoCard(cardUp, async (wanted) => {
    let through = true;
    await load.guard(async () => { through = await latest.current(wanted); });
    return through;
  }));

  const afterSync = useCallback((done: SyncDone): Promise<void> => {
    if (recountAfterSync(done, countedFrom.current)) return recount();
    // The sync sent this phone's answers: only the count of those still to send changed. Not through
    // `load.guard`, whose success would clear a failed count's problem.
    if (!repo) return Promise.resolve();
    return repo.ankiStatus().then((s) => setAnkiUnsent(s.unsent), () => undefined);
  }, [repo, recount]);

  return { decks, backup, ankiUnsent, firstAddedAt, dayStartsAtHour, refresh, recount, afterSync, takeRead };
}
