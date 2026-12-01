import { setAudioModeAsync } from 'expo-audio';
import { usePathname, useRouter } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { DAY_STARTS_AT_HOUR } from '../core/config';
import { normalizeEndpoint } from '../anki/sync/client';
import { studyDayStart } from '../core/day';
import { listedDecks } from '../core/deckNames';
import { deckRows, queueInput, withWaniKaniRow, type DeckRow } from '../core/deckTree';
import { introducedTodayCards, studiedToday } from '../core/queue';
import { quietActive } from '../core/quietMode';
import type { WordChoice } from '../core/quickAdd';
import type { Note } from '../core/types';
import type { RecordedChange } from '../anki/changeUndo';
import { reviewWrites } from '../core/writeQueue';
import { backupStatus, oldestAdded } from '../db/backup';
import type { AnkiLink, SyncSettings } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import type { BackupStore } from '../db/sqliteRepo';
import { useTheme } from './theme';
import { idleMode } from './listeningAudio';
import { loadMuteInSilentMode } from './silentModePrefs';
import { boostFor } from '../core/priority';
import { applyPriorityStamps } from '../db/priorityStamps';
import { loadHeld } from './lookalikeHold';
import { loadQuiet, useQuietRefresh } from './quietPrefs';
import { loadCrams, useCramCap } from './useCrams';
import { useDailyGoals } from './dailyGoals';
import { useCollapsedDecks, type CollapsedDecks } from './useCollapsedDecks';
import { useConnection } from './connection';
import { useAppLanguageSync } from './useAppLanguage';
import { useReader, type ReaderState } from './useReader';
import { useCountsReport } from './useCountsReport';
import { useCramsReport } from './useCramsReport';
import { useAutoBackup } from './autoBackup';
import { useBackupReminder } from './backupReminder';
import { useStudyReminder } from './studyReminder';
import { useDeckSnapshot } from './useDeckSnapshot';
import { Loading } from './kit';
import { useLoadProblem } from './useLoadProblem';
import { useOpenRepo } from './useOpenRepo';
import { useOwedAnswers } from './useOwedAnswers';
import { cramNewCards, noteAddedAt } from '../core/cram';
import { ankiToday } from '../core/order';
import { reviewOpen } from './reviewOpen';
import { useSync } from './useSync';
import { useUserFrames } from './useUserFrames';
import { useUndo, type UndoState } from './useUndo';
import { useWrittenPoints } from './useWrittenPoints';
import { DECKS_PATH, TODAY_PATH } from './tabPaths';
import { loadVacation, useVacationRefresh } from './vacationPrefs';
import { useWaniKani, type WaniKaniState } from './useWaniKani';

/**
 * What the screens share, held above the router so it survives moving between them: the open
 * repo, the deck list's rows, backup and Anki reminders, and sync. It was `App`'s state back when
 * `App` switched the screens itself.
 */

export type AppRepo = Repo & BackupStore & AnkiLink;

/** What the note editor hands back when it closes; none when it was closed without saving. */
/** `change`: what Undo takes back, for an edit or a delete (already on the app's Undo, useUndo). */
/** `cardsChanged`: the note wasn't saved, but a card was unsuspended, unburied or unflagged in it. */
/** `chose` and `dropped` answer a queued word's `choice`: another word was meant, or none of them. */
export type NoteEditorResult = { saved: Note; change?: RecordedChange } | { deleted: string; change?: RecordedChange } | { cardsChanged: true } | { chose: { entry: string; meaning: string } } | { dropped: true };
/**
 * A note to edit, or a new one in `deck`, with `model` and `fields` filled in when given (Read & Listen's
 * marked words). `choice`: a queued word that could be more than one word, for the editor to ask which.
 */
export type NoteEditorTarget = { noteId: string } | { deck: string | null; model?: string; fields?: Record<string, string>; fieldNotes?: Record<string, string>; tags?: string[]; choice?: WordChoice };

interface AppValue {
  repo: AppRepo;
  decks: DeckRow[];
  backup?: { text: string; overdue: boolean };
  /** Answers given here and not yet in Anki. */
  ankiUnsent: number;
  syncSettings?: SyncSettings;
  syncing: boolean;
  sync: (opts?: { afterRunning?: boolean; force?: 'upload' | 'download' }) => Promise<string | undefined>;
  reloadSync: () => Promise<void>;
  /** Loads the deck list's rows again. A failure is kept in `loadProblem`, not thrown. */
  refresh: () => Promise<void>;
  /** Why the deck list's last load failed, with what to do (useLoadProblem). */
  loadProblem?: string;
  /** The deck list's collapsed decks (useCollapsedDecks). */
  collapse: CollapsedDecks;
  /**
   * Opens the note editor over the current screen. `onClose` is called once, with what happened:
   * nothing when it was closed without saving.
   */
  openNoteEditor: (target: NoteEditorTarget, onClose: (result?: NoteEditorResult) => void) => void;
  /** Called by the note editor's screen when it closes. */
  finishNoteEditor: (result?: NoteEditorResult) => void;
  /** Read & Listen: its server, sign-in and settings (useReader). */
  reader: ReaderState;
  /** WaniKani: its token, options, counts and answers waiting to be sent (useWaniKani). */
  wanikani: WaniKaniState;
  /** Undo and Redo for notes saved or deleted, decks deleted and Suspend all (useUndo). */
  undo: UndoState;
}

const Context = createContext<AppValue | null>(null);

export function useApp(): AppValue {
  const app = useContext(Context);
  if (!app) throw new Error('useApp is used outside AppProvider');
  return app;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const opened = useOpenRepo();
  const repo = opened.repo;
  const [decks, setDecks] = useState<DeckRow[]>([]);
  const [backup, setBackup] = useState<{ text: string; overdue: boolean }>();
  const [ankiUnsent, setAnkiUnsent] = useState(0);
  const collapse = useCollapsedDecks(repo);
  const load = useLoadProblem();
  const snapshot = useDeckSnapshot(repo, setDecks, collapse);
  // The collection's "Next day starts at", for counting marked words added per study day.
  const [dayStartsAtHour, setDayStartsAtHour] = useState(DAY_STARTS_AT_HOUR);

  // Card audio plays with the ring/silent switch on: it only ever plays because you opened a card
  // with audio or pressed Play (and by the reader, which also plays in the background while it's
  // open: src/ui/Reader.tsx). iOS mutes an app's audio in silent mode unless it asks for this,
  // which silenced recordings, text-to-speech and the play buttons on template cards alike. Settings,
  // Voices, Mute in Silent Mode asks iOS to mute it after all (`idleMode`), so it's read first.
  useEffect(() => { void loadMuteInSilentMode().then(() => setAudioModeAsync(idleMode())).catch(() => undefined); }, []);

  const refresh = useCallback(() => load.guard(async () => {
    if (!repo) return;
    // Review shows the next card before its answer is written; counting before the writes land
    // would show a deck with counts its review screen won't open with.
    await reviewWrites.idle();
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
    // A running cram's new words are counted as the review screen offers them (`cramNewCards`).
    const cramNew = cramNewCards({ crams: await loadCrams(repo), notes, cards, introducedToday: introducedTodayCards({ cards, reviews, revlog, now, dayStartsAtHour: collection.dayStartsAtHour }), now, dayStartsAtHour: collection.dayStartsAtHour });
    const rows = deckRows(queueInput({ notes, cards, params: allParams, studied, cramNew, gateFor: (d) => settings.get(d)?.gateCap, ownLimitsFor: (d) => settings.get(d), collection, now, held, quiet, vacation, boostFor: boostFor({ notes, settings, now }) }), listedDecks(ankiDecks, settings), (d) => settings.get(d)?.position);
    setDecks(rows);
    snapshot.save(rows, now, collection.dayStartsAtHour);
    setBackup(backupStatus(lastBackup, now, cards.length ? oldestAdded(notes.map(noteAddedAt)) : null, collection.dayStartsAtHour));
    setAnkiUnsent((await repo.ankiStatus()).unsent);
    collapse.load();
  }), [repo, collapse.load, snapshot.save, load.guard]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync, when it's on: at launch, on coming back to the app (from Today or the deck list, so a deck
  // being studied isn't changed under it), after studying a deck (Review's screen asks), and on
  // leaving the app or the connection coming back (useSync), unless a review is open (reviewOpen.ts: a
  // sync would end its Undo). With sync
  // off, coming back counts the decks again, as a sync would: a new study day may have started.
  useOwedAnswers(repo);
  const { settings: syncSettings, syncing, sync, reload: reloadSync } = useSync(repo, refresh);
  const onDecks = pathname === TODAY_PATH || pathname === DECKS_PATH;
  const onDecksRef = useRef(onDecks);
  onDecksRef.current = onDecks;
  const syncOnRef = useRef(false);
  syncOnRef.current = !!syncSettings?.enabled;
  useEffect(() => { if (repo) sync(); }, [repo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') { if (!reviewOpen()) sync(); }
      else if (state === 'active' && onDecksRef.current) {
        if (syncOnRef.current) sync();
        else refresh();
      }
    });
    return () => sub.remove();
  }, [sync, refresh]);

  useConnection(syncSettings?.enabled ? normalizeEndpoint(syncSettings.server) : undefined);
  const reader = useReader(syncSettings?.enabled ? syncSettings.server : undefined, dayStartsAtHour);
  useWrittenPoints(reader.api);
  useAppLanguageSync(reader);
  useCramsReport(reader, repo, dayStartsAtHour);
  useBackupReminder(repo ?? undefined, decks, dayStartsAtHour);
  useAutoBackup(repo ?? undefined, decks, dayStartsAtHour);
  useVacationRefresh(refresh);
  useQuietRefresh(refresh);
  useCramCap(repo, decks);
  useDailyGoals(repo, decks, refresh);
  useUserFrames(repo, decks);
  const wanikani = useWaniKani(repo, dayStartsAtHour, reader.api);
  // Everything waiting, as Today's header counts it: the decks, and WaniKani's reviews and lessons.
  const wkReviews = wanikani.on ? wanikani.counts?.reviews : undefined;
  const wkLessons = wanikani.on ? wanikani.counts?.lessons : undefined;
  const waiting = useMemo(
    () => withWaniKaniRow(decks, wkReviews === undefined || wkLessons === undefined ? null : { reviews: wkReviews, lessons: wkLessons }),
    [decks, wkReviews, wkLessons],
  );
  // The decks alone: dundundun's "Franki: N cards left" must not count WaniKani's lessons as new cards (it has its own WaniKani task).
  useCountsReport(reader, decks, dayStartsAtHour);
  useStudyReminder(waiting, dayStartsAtHour);
  const undo = useUndo(repo, syncing, refresh);

  const editorClose = useRef<((result?: NoteEditorResult) => void) | null>(null);
  const openNoteEditor = useCallback((target: NoteEditorTarget, onClose: (result?: NoteEditorResult) => void) => {
    // One editor at a time: a second tap before the first one is up (it clears this as it closes)
    // is answered as closed without a change, rather than pushing another over it.
    if (editorClose.current) { onClose(undefined); return; }
    editorClose.current = onClose;
    const params: Record<string, string> = 'noteId' in target ? { noteId: target.noteId } : target.deck ? { deck: target.deck } : {};
    if (!('noteId' in target)) {
      if (target.model) params.model = target.model;
      if (target.fields) params.fields = JSON.stringify(target.fields);
      if (target.fieldNotes) params.fieldNotes = JSON.stringify(target.fieldNotes);
      if (target.tags?.length) params.tags = JSON.stringify(target.tags);
      if (target.choice) params.choice = JSON.stringify(target.choice);
    }
    router.push({ pathname: '/note-editor', params });
  }, [router]);
  const finishNoteEditor = useCallback((result?: NoteEditorResult) => {
    const close = editorClose.current;
    editorClose.current = null;
    close?.(result);
  }, []);

  const value = useMemo<AppValue | null>(() => repo && {
    repo, decks, backup, ankiUnsent, syncSettings, syncing,
    sync, reloadSync, refresh, loadProblem: load.problem, collapse, openNoteEditor, finishNoteEditor, reader, wanikani, undo,
  }, [repo, decks, backup, ankiUnsent, syncSettings, syncing, sync, reloadSync, refresh, load.problem, collapse, openNoteEditor, finishNoteEditor, reader, wanikani, undo]);

  if (!value) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: c.bg }}>
        <Loading error={opened.error} onRetry={opened.retry} />
      </View>
    );
  }
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
