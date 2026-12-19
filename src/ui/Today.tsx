import { Stack, useRouter } from 'expo-router';
import type { BackupStatus } from '../db/backup';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, RefreshControl, ScrollView, View } from 'react-native';
import { deckListTotals, todayDeckRows, type DeckRow } from '../core/deckTree';
import { todayProgress } from '../core/todaySummary';
import { EmptyDeckCard } from './EmptyDeckCard';
import { groupByTopLevel, NoDecksCard, WarningBanner, type DeckAction } from './DeckList';
import { DeckRowLink } from './DeckRowView';
import { useInboxItems } from './inboxStore';
import { useStableCallback } from './useStableCallback';
import { steadyBuild, type SteadyCache } from '../core/steady';
import { Group, Icon, Loading, Screen, Text } from './kit';
import { Reveal, useLeaveAnimation, useReduceMotion } from './motion';
import type { StudiedToday } from './useTodaySummary';
import { NewWordsCards } from './NewWordsCard';
import { NoteQueueCard, useNoteQueueBanner } from './NoteQueueBanner';
import { QuietCard } from './QuietCard';
import { WeekCard } from './WeekCard';
import { SharedCard, useSharedBanner } from './SharedBanner';
import { SyncingPill, useSyncTap, type SyncProp } from './syncTap';
import { hairline, radius, smooth, space, type, useTheme } from './theme';
import { TodaySkeleton } from './TodaySkeleton';
import { useHeaderInset } from './useHeaderInset';
import { VacationCard, useVacationBanner } from './vacationNotice';
import { useVocabReady, VocabReadyCard } from './VocabReadyBanner';
import { TodayColumns } from './TodayColumns';
import { TWO_COLUMNS_WIDTH } from '../core/wide';
import { Figure } from './Figure';

/** What's waiting across every deck, or that nothing is: the first thing Today says. */
function TodaySummary({ due, fresh, studied }: { due: number; fresh: number; studied?: StudiedToday }) {
  const c = useTheme();
  const caughtUp = due + fresh === 0;
  // The figures tick to a new value (back from studying, after a sync) rather than jumping.
  const figure = (value: number, label: string, color: string) => (
    <Figure large centered value={value} label={label} color={value ? color : c.textDim} style={{ flex: 1 }} />
  );
  return (
    <View
      accessible
      accessibilityLabel={[caughtUp ? 'All caught up. Nothing is due today.' : `Today: ${due} due, ${fresh} new`, studied?.text].filter(Boolean).join('. ')}
      style={{
        gap: space.m, padding: space.l, borderRadius: radius.l, ...smooth,
        backgroundColor: c.surface, borderWidth: hairline, borderColor: c.border,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      {caughtUp ? (
        <>
          <Icon name="checkmark.circle.fill" size={34} color={c.countDue} weight="regular" effect="bounce" />
          <View style={{ flex: 1, gap: space.xs }}>
            <Text style={{ ...type.headline, color: c.text }}>All caught up</Text>
            <Text style={{ ...type.subhead, color: c.textSecondary }}>Nothing is due today.</Text>
          </View>
        </>
      ) : (
        <>
          {figure(due, 'due today', c.countDue)}
          {figure(fresh, 'new today', c.countNew)}
        </>
      )}
      </View>
      {studied ? (
        <View style={{ gap: space.s, borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m }}>
          <ProgressTrack value={todayProgress(studied.answered, due + fresh)} />
          <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center', fontVariant: ['tabular-nums'] }}>
            {studied.text}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * How far through today's cards: answers given against those plus what's still waiting
 * (`todayProgress`). Grows to a new value rather than jumping, at once when Reduce Motion is on.
 */
function ProgressTrack({ value }: { value: number }) {
  const c = useTheme();
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(value)).current;
  useEffect(() => {
    if (reduce) { v.setValue(value); return undefined; }
    const run = Animated.timing(v, { toValue: value, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    run.start();
    return () => run.stop();
  }, [value, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View accessible={false} style={{ height: space.s, borderRadius: radius.pill, backgroundColor: c.fill, overflow: 'hidden' }}>
      <Animated.View style={{ height: '100%', borderRadius: radius.pill, backgroundColor: c.countDue, width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
}

/**
 * The Today tab, the first screen: only what's for today. The day's count, what needs doing (a
 * note queue, the vocabulary check, vacation, a failed sync, an overdue backup), today's extras,
 * and the decks with something due or new (`todayDeckRows`), each family under its top-level deck
 * as on Decks. A deck with nothing today isn't shown; Decks has them all. Counts are the deck
 * list's own rows, so the two tabs never disagree.
 */
export function Today(props: {
  decks: DeckRow[];
  /** Decks that are Anki filtered decks: they hold no notes of their own, so "Add your first words" never applies to one. */
  filteredDecks?: ReadonlySet<string>;
  /** False until the first load of the decks has finished, so an empty list isn't "No decks yet" yet. */
  loaded?: boolean;
  /**
   * False while the pieces Today is made of (the counts, "Studied today", the extras)
   * are still arriving: a skeleton of the screen shows (TodaySkeleton), then everything fades in together (useTodayReady), so the
   * screen doesn't shift as each one lands. Undefined shows it at once.
   */
  ready?: boolean;
  /** "Studied today: ..." under the due and new figures (useTodaySummary), once something has been answered today. */
  studied?: StudiedToday;
  /** Crams due soon (CramCards), under the day's count: they have a date. One in Today's plan has none. */
  crams?: React.ReactNode;
  /** Today's plan (TodayPlanCard), at the top. */
  plan?: React.ReactNode;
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
  // A card that goes away (notes reviewed, a cram finished) fades out and the ones below slide up.
  useLeaveAnimation([vocabReady, noteQueue, shared, vacation, props.crams].filter(Boolean).length);
  const groups = useMemo(() => groupByTopLevel(todayDeckRows(props.decks, props.collapsed ?? new Set())), [props.decks, props.collapsed]);
  // The deck whose row is slid open on its Options action; one at a time.
  const [openDeck, setOpenDeck] = useState<string | null>(null);
  const syncTap = useSyncTap(props.sync, props.extra?.refresh);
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
        // Always mounted, as on Decks: one added once sync's settings load moved the content down.
        refreshControl={<RefreshControl refreshing={syncTap.pulling} onRefresh={syncTap.pull} tintColor={c.textSecondary} />}
      >
        {/* One fade for the whole screen, the first time it shows (ready). The columns keep their own width and margins (TodayColumns). */}
        <Reveal>
          <TodayColumns
            lead={(
              <>
                {/* Today's plan, then the day's count; what needs doing sits under them, so a few banners never push the count off the screen. */}
                {props.plan}
                {anyDecks && !firstEmpty ? <TodaySummary due={totals.due} fresh={totals.fresh} studied={props.studied} /> : null}
                {firstEmpty ? <EmptyDeckCard deck={firstEmpty} /> : null}
                {backup?.overdue ? (
                  <WarningBanner title={backup.text} detail="Your decks and cards are only on this iPhone." action="Tap to back up now" hint="Opens Backup" onPress={props.onBackup} />
                ) : null}
                {props.loadProblem ? (
                  <WarningBanner title="Couldn't load your decks" detail={props.loadProblem.text} action="Tap to try again" hint="Loads the decks again" onPress={props.loadProblem.onRetry} />
                ) : null}
                {props.sync?.failed ? (
                  // A failed sync sits right under today's count, where it can't be scrolled past; a tap tries again.
                  <WarningBanner title="Sync didn't finish" detail={props.sync.status} action="Tap to try again" hint="Syncs now" onPress={syncTap.tap} />
                ) : null}
                {vocabReady ? <VocabReadyCard banner={vocabReady} /> : null}
                {noteQueue ? <NoteQueueCard banner={noteQueue} /> : null}
                {shared ? <SharedCard banner={shared} /> : null}
                {props.fromZero}
                {props.courses}
                <NewWordsCards />
                {vacation ? <VacationCard notice={vacation} due={totals.due} /> : null}
                <QuietCard />
                <WeekCard />
              </>
            )}
            crams={props.crams}
            decks={(
              <>
                {props.extra && props.extra.due + props.extra.fresh > 0 ? props.extra.node : null}
                {!anyDecks ? (props.loaded === false ? <Loading /> : <NoDecksCard onImport={props.onImport} />) : (
                  groups.map((g) => (
                    <Group key={g[0].deck}>
                      {g.map((row, i) => (
                        <DeckRowLink
                          key={row.deck}
                          row={row}
                          first={i === 0}
                          toggleSlot={!!props.onToggleCollapsed}
                          open={openDeck === row.deck}
                          onOpenChange={onOpenChange}
                          onOptions={onOptions}
                          onAction={onAction}
                          onToggle={props.onToggleCollapsed ? onToggle : undefined}
                        />
                      ))}
                    </Group>
                  ))
                )}
              </>
            )}
          />
        </Reveal>
      </ScrollView>
      )}
      {syncTap.shown ? <SyncingPill top={header.top} /> : null}
      </View>
    </Screen>
  );
}
