import { Stack, useRouter } from 'expo-router';
import type { BackupStatus } from '../db/backup';
import React, { useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { deckListTotals, todayDeckRows, type DeckRow } from '../core/deckTree';
import { EmptyDeckCard } from './EmptyDeckCard';
import { groupByTopLevel, NoDecksCard, WarningBanner, type DeckAction } from './DeckList';
import { DeckRowLink } from './DeckRowView';
import { useInboxItems } from './inboxStore';
import { useStableCallback } from './useStableCallback';
import { steadyBuild, type SteadyCache } from '../core/steady';
import { Loading, Screen } from './kit';
import { Reveal, useLeaveAnimation } from './motion';
import type { StudiedToday } from './useTodaySummary';
import { NewWordsCards } from './NewWordsCard';
import { NoteQueueCard, useNoteQueueBanner } from './NoteQueueBanner';
import { QuietCard } from './QuietCard';
import { useQuiet } from './quietPrefs';
import { WeekCard } from './WeekCard';
import { SharedCard, useSharedBanner } from './SharedBanner';
import { usePullToSearch } from './spotlight/usePullToSearch';
import { SyncingPill, useSyncTap, type SyncProp } from './syncTap';
import { space, useTheme } from './theme';
import { TodayDue } from './TodayDue';
import { SheetCards, TableSheet } from './TableSheet';
import { TodaySkeleton } from './TodaySkeleton';
import { TodayTable } from './TodayTable';
import { useHeaderInset } from './useHeaderInset';
import { CatchUpCard } from './CatchUpCard';
import { useCatchUpStatus } from './catchUpPrefs';
import { VacationCard, useVacationBanner } from './vacationNotice';
import { useVocabReady, VocabReadyCard } from './VocabReadyBanner';
import { TodayColumns } from './TodayColumns';
import { TWO_COLUMNS_WIDTH } from '../core/wide';
import { todayCard, type PickedItem } from '../tools/todayCard';
import type { useTodayPlan } from './useTodayPlan';
import { PlayerRoom } from './reader/tabPlayerStore';

/**
 * The Today tab, the first screen: only what's for today. On the table, the one thing to do next (the
 * plan's next item, then the next deck) with today's plan under it (TodayTable); on the sheet, the decks
 * with something due or new (`todayDeckRows`), each family under its top-level deck as on Decks, then
 * what else there is today: crams, notes to look over, the course. What changes or puts in doubt the
 * counts comes over the decks: a failed sync, an overdue backup, vacation, Quiet mode. A deck with
 * nothing today isn't shown; Decks has them all. Counts are the deck list's own rows, so the two tabs
 * never disagree.
 */
export function Today(props: {
  decks: DeckRow[];
  /** Decks that are Anki filtered decks: they hold no notes of their own, so "Add your first words" never applies to one. */
  filteredDecks?: ReadonlySet<string>;
  /** False until the first load of the decks has finished, so an empty list isn't "No decks yet" yet. */
  loaded?: boolean;
  /**
   * False while the pieces Today is made of (the counts, what's been studied, the plan)
   * are still arriving: a skeleton of the screen shows (TodaySkeleton), then everything fades in together (useTodayReady), so the
   * screen doesn't shift as each one lands. Undefined shows it at once.
   */
  ready?: boolean;
  /** What's been studied today, over the decks (useTodaySummary), once something has been answered. */
  studied?: StudiedToday;
  /** Crams due soon (CramCards), first after the decks: they have a date. One in Today's plan has none. */
  crams?: React.ReactNode;
  /** Today's plan (useTodayPlan), on the table. */
  plan: ReturnType<typeof useTodayPlan>;
  /** The cards for languages started from zero, then the Courses card. Built from one read of the collection that the route waits for, so they are in the first frame rather than pushing the rest down. */
  fromZero?: React.ReactNode;
  courses?: React.ReactNode;
  /** When the last backup was made, and whether another is due (`backupStatus`); warned about only when overdue, and not while sync is on. */
  backup?: BackupStatus;
  /** Why the decks couldn't be loaded, when the last try failed: the rows shown may be out of date. */
  loadProblem?: { text: string; onRetry: () => void };
  /** Present when sync is on. */
  sync?: SyncProp;
  onImport: () => void;
  onBackup: () => void;
  onSettings: () => void;
  /** Look up a word (LookUp.tsx). */
  onLookUp: () => void;
  onOptions: (deck: string) => void;
  onDeckAction: (deck: string, action: DeckAction) => void;
  /** Decks whose subdecks are hidden: the same as on Decks (Anki's own collapsed state). */
  collapsed?: Set<string>;
  onToggleCollapsed?: (deck: string) => void;
  /** WaniKani (WaniKaniDeck.tsx): counted in today's totals, and shown only with reviews or lessons waiting. */
  extra?: { node: React.ReactNode; due: number; fresh: number; refresh: () => Promise<unknown> };
}) {
  const c = useTheme();
  const header = useHeaderInset();
  const { banner: vocabReady } = useVocabReady();
  const noteQueue = useNoteQueueBanner();
  const router = useRouter();
  const waiting = useInboxItems().length;
  const shared = useSharedBanner();
  const vacation = useVacationBanner();
  const catchingUp = useCatchUpStatus();
  const quiet = useQuiet().active;
  // A card that goes away (notes reviewed, a cram finished) fades out and the ones below slide up.
  useLeaveAnimation([vocabReady, noteQueue, shared, vacation, catchingUp, props.crams].filter(Boolean).length);
  const groups = useMemo(() => groupByTopLevel(todayDeckRows(props.decks, props.collapsed ?? new Set())), [props.decks, props.collapsed]);
  // The deck whose row is slid open on its Options action; one at a time.
  const [openDeck, setOpenDeck] = useState<string | null>(null);
  const syncTap = useSyncTap(props.sync, props.extra?.refresh);
  const pullToSearch = usePullToSearch();
  const toolbarCache = useRef<SteadyCache<React.ReactNode>>({});
  // Stable, so a tap on one row redraws that row and not the whole list (DeckRowLink is memoized).
  const onOpenChange = useStableCallback((deck: string, open: boolean) => setOpenDeck(open ? deck : null));
  const onOptions = useStableCallback((deck: string) => props.onOptions(deck));
  const onAction = useStableCallback((deck: string, action: DeckAction) => props.onDeckAction(deck, action));
  const onToggle = useStableCallback((deck: string) => props.onToggleCollapsed?.(deck));
  const totals = useMemo(() => {
    const t = deckListTotals(props.decks);
    return props.extra ? { due: t.due + props.extra.due, fresh: t.fresh + props.extra.fresh } : t;
  }, [props.decks, props.extra?.due, props.extra?.fresh]); // eslint-disable-line react-hooks/exhaustive-deps
  const backup = props.sync ? undefined : props.backup;
  const anyDecks = props.decks.length > 0 || !!props.extra;
  // Decks made in Franki with nothing in them yet: what to do next, in place of "All caught up".
  const ownDecks = props.decks.filter((r) => !props.filteredDecks?.has(r.deck));
  const firstEmpty = !props.extra && ownDecks.length && ownDecks.every((r) => r.cards === 0) ? ownDecks[0].deck : undefined;
  const ready = props.ready !== false;
  const extraShown = !!props.extra && props.extra.due + props.extra.fresh > 0;
  const shownGroups = groups.length + (extraShown ? 1 : 0);
  // The item picked from the plan's row, and the card on top, which has the decks in the order they're listed below: WaniKani first.
  const [picked, setPicked] = useState<PickedItem>();
  const card = todayCard(props.plan, picked, [...(props.extra ? [{ deck: 'WaniKani', name: 'WaniKani', due: props.extra.due, fresh: props.extra.fresh, wanikani: true }] : []), ...groups.flat()]);
  // The totals across every deck, unless the card on top has them or one deck's row is all of them.
  const showTotals = shownGroups > 1 && card.kind !== 'counts';
  // Kept while what it shows is the same (src/core/steady.ts): Today stays mounted under every pushed
  // screen and re-renders on each change to the shared state, and a new toolbar rebuilds its native header.
  const toolbar = steadyBuild(toolbarCache.current, {
    sync: props.sync ? { busy: syncTap.busy, tap: syncTap.tap } : undefined,
    accent: c.accent, onLookUp: props.onLookUp, onSettings: props.onSettings,
    inbox: waiting, openInbox: () => router.push('/inbox'),
  }, (p) => (
    <Stack.Toolbar placement="right">
      {/* Needs a look (Inbox.tsx), as on Decks, only while something is waiting. */}
      {p.inbox > 0 ? (
        <Stack.Toolbar.Button icon="tray" accessibilityLabel={`Needs a look, ${p.inbox} ${p.inbox === 1 ? 'item' : 'items'}`} onPress={p.openInbox}>
          <Stack.Toolbar.Badge>{String(p.inbox)}</Stack.Toolbar.Badge>
        </Stack.Toolbar.Button>
      ) : null}
      {p.sync ? (
        <Stack.Toolbar.Button icon="arrow.triangle.2.circlepath" selected={p.sync.busy} tintColor={p.sync.busy ? p.accent : undefined} accessibilityLabel={p.sync.busy ? 'Syncing' : 'Sync now'} onPress={p.sync.tap} />
      ) : null}
      <Stack.Toolbar.Button icon="text.magnifyingglass" accessibilityLabel="Look up a word" onPress={p.onLookUp} />
      <Stack.Toolbar.Button icon="gearshape" accessibilityLabel="Today settings" onPress={p.onSettings} />
    </Stack.Toolbar>
  ));
  return (
    <Screen
      title="Today"
      leadingTitle
      toolbar={toolbar}
    >
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1 }}>
      {!ready ? <TodaySkeleton /> : (
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        // Two columns at most (TodayColumns narrows it to one where they don't fit).
        contentContainerStyle={{ width: '100%', maxWidth: TWO_COLUMNS_WIDTH, alignSelf: 'center' }}
        refreshControl={pullToSearch}
      >
        <TodayColumns
          table={!anyDecks ? (
            <Reveal style={{ padding: space.l }}>{props.loaded === false ? <Loading /> : <NoDecksCard onImport={props.onImport} />}</Reveal>
          ) : firstEmpty ? (
            <Reveal style={{ padding: space.l }}><EmptyDeckCard deck={firstEmpty} /></Reveal>
          ) : <TodayTable plan={props.plan} card={card} onPick={setPicked} due={totals.due} fresh={totals.fresh} />}
          sheet={(
            // The paper is there from the skeleton on, and only what's written on it fades in (ready).
            <TableSheet>
              <Reveal style={{ gap: space.l }}>
                {backup?.overdue || props.loadProblem || props.sync?.failed || vacation || catchingUp || quiet || vocabReady || noteQueue || shared ? (
                  <SheetCards>
                    {backup?.overdue ? (
                      <WarningBanner title={backup.text} detail="Your decks and cards are only on this iPhone." action="Tap to back up now" hint="Opens Backup" onPress={props.onBackup} />
                    ) : null}
                    {props.loadProblem ? (
                      <WarningBanner title="Couldn't load your decks" detail={props.loadProblem.text} action="Tap to try again" hint="Loads the decks again" onPress={props.loadProblem.onRetry} />
                    ) : null}
                    {props.sync?.failed ? (
                      // A failed sync sits right over the counts, where it can't be scrolled past; a tap tries again.
                      <WarningBanner title="Sync didn't finish" detail={props.sync.status} action="Tap to try again" hint="Syncs now" onPress={syncTap.tap} />
                    ) : null}
                    {vacation ? <VacationCard notice={vacation} due={totals.due} /> : null}
                    <CatchUpCard />
                    <QuietCard />
                    {/* What is waiting for the learner goes above the decks, where a long list of them can't push it off the screen. */}
                    {vocabReady ? <VocabReadyCard banner={vocabReady} /> : null}
                    {noteQueue ? <NoteQueueCard banner={noteQueue} /> : null}
                    {shared ? <SharedCard banner={shared} /> : null}
                  </SheetCards>
                ) : null}
                {shownGroups || (props.studied && !firstEmpty) ? (
                  <View style={{ gap: space.s }}>
                    <TodayDue due={totals.due} fresh={totals.fresh} studied={props.studied} totals={showTotals} toggleSlot={!!props.onToggleCollapsed} />
                    <View>
                      {extraShown ? props.extra?.node : null}
                      {groups.map((g, at) => (
                        <View key={g[0].deck}>
                          {g.map((row, i) => (
                            <DeckRowLink
                              key={row.deck}
                              row={row}
                              first={i === 0 && at === 0 && !extraShown}
                              toggleSlot={!!props.onToggleCollapsed}
                              open={openDeck === row.deck}
                              onOpenChange={onOpenChange}
                              onOptions={onOptions}
                              onAction={onAction}
                              onToggle={props.onToggleCollapsed ? onToggle : undefined}
                            />
                          ))}
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}
                <SheetCards>
                  {props.crams}
                  {props.fromZero}
                  {props.courses}
                  <NewWordsCards />
                  <WeekCard />
                </SheetCards>
              </Reveal>
            </TableSheet>
          )}
        />
        <PlayerRoom />
      </ScrollView>
      )}
      {syncTap.shown ? <SyncingPill top={header.top} /> : null}
      </View>
    </Screen>
  );
}
