import React, { createContext, useContext, useMemo } from 'react';
import type { BackupStatus } from '../db/backup';
import { View } from 'react-native';
import { normalizeEndpoint } from '../anki/sync/client';
import type { DeckRow } from '../core/deckTree';
import type { AnkiLink, SyncSettings } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import type { BackupStore } from '../db/sqliteRepo';
import { useTheme } from './theme';
import { useQuietRefresh } from './quietPrefs';
import { useCramCap } from './useCrams';
import { useDailyGoals } from './dailyGoals';
import { useTimeBudget } from './useTimeBudget';
import { useMaintainingPref } from './maintainingPref';
import { useSpeakerPref } from './speakerPref';
import { useCollapsedDecks, type CollapsedDecks } from './useCollapsedDecks';
import { useConnection } from './connection';
import { useAppLanguageSync } from './useAppLanguage';
import { useReader, type ReaderState } from './useReader';
import { useCountsReport } from './useCountsReport';
import { useWaniKaniReport } from './useWaniKaniReport';
import { useCramsReport } from './useCramsReport';
import { useAutoBackup } from './autoBackup';
import { useBackupReminder } from './backupReminder';
import { useStudyReminder } from './useStudyReminder';
import { useCollectionSplash } from './launchSplash';
import { useDeckRows } from './useDeckRows';
import { Loading } from './kit';
import { useLoadProblem } from './useLoadProblem';
import { useNoteEditor, type NoteEditorResult, type NoteEditorTarget } from './useNoteEditor';
import { useOpenRepo } from './useOpenRepo';
import { useOwedAnswers } from './useOwedAnswers';
import { useSilentSwitchAudio } from './useSilentSwitchAudio';
import { useSync, type SyncOptions } from './useSync';
import { useSyncMoments } from './useSyncMoments';
import { useUserFrames } from './useUserFrames';
import { useUndo, type UndoState } from './useUndo';
import { useWaitingRows } from './useWaitingRows';
import { useCorrectedPoints } from './useCorrectedPoints';
import { useWrittenPoints } from './useWrittenPoints';
import { useCatchUpRefresh } from './catchUpPrefs';
import { useVacationRefresh } from './vacationPrefs';
import { useWaniKani, type WaniKaniState } from './useWaniKani';

/**
 * What the screens share, held above the router so it survives moving between them: the open
 * repo, the deck list's rows, backup and Anki reminders, and sync. It was `App`'s state back when
 * `App` switched the screens itself. Each piece is a hook in its own file, called here in one
 * line: a new one goes in a file of its own too, not in this body.
 */

export type AppRepo = Repo & BackupStore & AnkiLink;

export type { NoteEditorResult, NoteEditorTarget } from './useNoteEditor';

interface AppValue {
  repo: AppRepo;
  decks: DeckRow[];
  backup?: BackupStatus;
  /** Answers given here and not yet in Anki. */
  ankiUnsent: number;
  syncSettings?: SyncSettings;
  syncing: boolean;
  sync: (opts?: SyncOptions) => Promise<string | undefined>;
  reloadSync: () => Promise<void>;
  /** Loads the deck list's rows again, for a screen that has just changed something. A failure is kept in `loadProblem`, not thrown. */
  refresh: () => Promise<void>;
  /** The same for nobody in particular (a tab coming into view): it waits while a card is up in Review (src/core/cardUp.ts). */
  recount: () => Promise<void>;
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
  const opened = useOpenRepo();
  const repo = opened.repo;
  const collapse = useCollapsedDecks(repo);
  const load = useLoadProblem();
  const { decks, backup, ankiUnsent, firstAddedAt, dayStartsAtHour, refresh, recount, afterSync, takeRead } = useDeckRows(repo, collapse, load);
  useSilentSwitchAudio();
  useOwedAnswers(repo, recount);
  const { settings: syncSettings, syncing, sync, reload: reloadSync } = useSync(repo, afterSync);
  useSpeakerPref(repo, syncing);
  useMaintainingPref(repo, syncing);
  useSyncMoments(repo, !!syncSettings?.enabled, sync, recount);
  useConnection(syncSettings?.enabled ? normalizeEndpoint(syncSettings.server) : undefined);
  const reader = useReader(syncSettings?.enabled ? syncSettings.server : undefined, dayStartsAtHour, syncSettings !== undefined);
  useWrittenPoints(reader.api);
  useCorrectedPoints(reader.api);
  useAppLanguageSync(reader);
  useCramsReport(reader, repo, dayStartsAtHour);
  useBackupReminder(repo ?? undefined, decks, firstAddedAt, dayStartsAtHour);
  useAutoBackup(repo ?? undefined, decks, dayStartsAtHour);
  useVacationRefresh(recount);
  useCatchUpRefresh(recount);
  useQuietRefresh(recount);
  useCramCap(repo, decks, takeRead);
  useDailyGoals(repo, decks, recount);
  useTimeBudget(repo, decks, recount);
  useUserFrames(repo, decks);
  const wanikani = useWaniKani(repo, dayStartsAtHour, reader.api);
  // Everything waiting, as Today's header counts it: the decks, and WaniKani's reviews and lessons.
  const waiting = useWaitingRows(decks, wanikani);
  // The decks alone: dundundun's "Franki: N cards left" must not count WaniKani's lessons as new cards (it has its own WaniKani task).
  useCountsReport(reader, decks, dayStartsAtHour);
  useWaniKaniReport(reader, wanikani.readNow);
  useStudyReminder(waiting, dayStartsAtHour);
  const undo = useUndo(repo, syncing, refresh);
  const { openNoteEditor, finishNoteEditor } = useNoteEditor();

  const value = useMemo<AppValue | null>(() => repo && reader.ready ? {
    repo, decks, backup, ankiUnsent, syncSettings, syncing,
    sync, reloadSync, refresh, recount, loadProblem: load.problem, collapse, openNoteEditor, finishNoteEditor, reader, wanikani, undo,
  } : null, [repo, decks, backup, ankiUnsent, syncSettings, syncing, sync, reloadSync, refresh, recount, load.problem, collapse, openNoteEditor, finishNoteEditor, reader, wanikani, undo]);

  useCollectionSplash(!!value, opened.error);

  if (!value) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: c.bg }}>
        <Loading error={opened.error} onRetry={opened.retry} />
      </View>
    );
  }
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
