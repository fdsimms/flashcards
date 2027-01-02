import { Stack, useRouter } from 'expo-router';
import type { BackupStatus } from '../db/backup';
import React, { useMemo, useRef, useState } from 'react';
import { steadyBuild, type SteadyCache } from '../core/steady';
import { Pressable, ScrollView, View } from 'react-native';
import { siblingStep, type DeckMove } from '../core/deckOrder';
import { isInDeck, shownDeckRows, type DeckRow } from '../core/deckTree';
import { splitMaintained } from '../core/maintaining';
import { CardStack } from './CardPile';
import { useDeckDrag } from './DeckDrag';
import { DeckListSkeleton } from './DeckListSkeleton';
import { haptic } from './haptics';
import { HoldStrip } from './HoldUndo';
import { undoMenu } from './UndoMenu';
import type { UndoState } from './useUndo';
import { headerDone } from './headerDone';
import { Button, Help, Icon, Screen, SectionTitle, Tappable, Text } from './kit';
import { OnPaper } from './look';
import { useMaintainedDecks } from './maintainingPref';
import { useNextEasyText } from './useMaintainedText';
import { Reveal } from './motion';
import { useHeaderInset } from './useHeaderInset';
import { useStableCallback } from './useStableCallback';
import { DeckPanel } from './DeckPanel';
import { SIDE_PANEL_WIDTH, twoColumnsFit } from '../core/wide';
import { usePullToSearch } from './spotlight/usePullToSearch';
import { SheetBody, SheetCards, TableSheet } from './TableSheet';
import { SyncingPill, useSyncTap, type SyncProp } from './syncTap';
import { radius, smooth, space, type, useTheme, readable } from './theme';
import { DeckChip, DeckRowLink, DeckRowView } from './DeckRowView';
import { useInboxItems } from './inboxStore';
import { PlayerRoom, usePlayerRoom } from './reader/tabPlayerStore';

export type ShownRow = DeckRow & { hasSubdecks: boolean; collapsed: boolean };

/** What a deck's long-press menu offers besides studying it. */
export type DeckAction = 'overview' | 'quick' | 'note' | 'rename' | 'options' | 'export' | 'counts' | 'suspend' | 'unsuspend' | 'delete' | 'rebuild' | 'empty';

/** Rows grouped under their top-level deck, so each family of decks settles in together. */
export function groupByTopLevel(rows: ShownRow[]): ShownRow[][] {
  const groups: ShownRow[][] = [];
  for (const r of rows) {
    if (r.depth === 0 || !groups.length) groups.push([r]);
    else groups[groups.length - 1].push(r);
  }
  return groups;
}

/** How long a family of decks waits to settle in, by its place in the list (Decks and Today): 45 ms apart, none after the seventh. */
export const settleDelay = (group: number) => Math.min(group, 6) * 45;

/**
 * Something that needs doing (a backup overdue, a sync or a load that failed), on Today or Decks:
 * a card edged in the warning color, with what to tap for in the accent color. The whole card is the button.
 */
export function WarningBanner({ title, detail, action, hint, onPress }: { title: string; detail: string; action: string; hint?: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Reveal>
    <Tappable onPress={() => { haptic.tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} accessibilityHint={hint} scaleTo={0.98}>
      <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'flex-start', borderRadius: radius.l, ...smooth, borderWidth: 1, borderColor: c.warning, backgroundColor: c.surface, padding: space.m }}>
        <Icon name="exclamationmark.triangle.fill" size={22} color={c.warning} />
        <View style={{ flex: 1, gap: space.xs }}>
          <Text style={{ ...type.headline, color: c.warning }}>{title}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>{detail}</Text>
          <Text style={{ ...type.subhead, color: c.accentInk, fontWeight: '600' }}>{action}</Text>
        </View>
      </View>
    </Tappable>
    </Reveal>
  );
}

/** With no decks at all: make one (NewDeck.tsx), or bring in an Anki collection. A card on the table, on Decks and Today. */
export function NoDecksCard({ onImport }: { onImport: () => void }) {
  return <CardStack><NoDecks onImport={onImport} /></CardStack>;
}

function NoDecks({ onImport }: { onImport: () => void }) {
  const c = useTheme();
  const router = useRouter();
  return (
    <View style={{ gap: space.xl, paddingTop: space.xs }}>
      <View style={{ gap: space.s }}>
        <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text }}>No decks yet</Text>
        <Text style={{ ...type.body, color: c.textSecondary }}>Make a deck for what you're learning and add words to it, or bring in your Anki collection.</Text>
      </View>
      <View style={{ gap: space.l }}>
        <Button label="Make a deck" onPress={() => router.push('/deck-new')} />
        <Button variant="secondary" label="Bring in from Anki" onPress={onImport} />
      </View>
    </View>
  );
}

export function DeckList(props: {
  decks: DeckRow[];
  /**
   * When the last backup was made, and whether another is due (`backupStatus`), as a line under
   * the decks; Today warns when it's overdue. Not shown while sync is on: the Anki server then
   * holds the collection, and Backup is still in Settings.
   */
  backup?: BackupStatus;
  /** Why the decks couldn't be loaded, when the last try failed: the rows shown may be out of date. */
  loadProblem?: { text: string; onRetry: () => void };
  /** False until the first load of the decks has finished, so an empty list isn't "No decks yet" yet. */
  loaded?: boolean;
  /** Answers given here and not yet in Anki: not synced, or (without sync) not sent back by file. */
  ankiUnsent?: number;
  /** Present when sync is on. */
  sync?: SyncProp;
  onImport: () => void;
  onSettings: () => void;
  onBrowse: () => void;
  onStats: () => void;
  /** Look up a word (LookUp.tsx), from the More menu. */
  onLookUp: () => void;
  onOptions: (deck: string) => void;
  /** Makes a deck (DeckActions.tsx). */
  onNewDeck: () => void;
  onEarTraining: () => void;
  /** Opens the New filtered deck screen. */
  onNewFilteredDeck: () => void;
  /** Quick add (QuickAdd.tsx), from the header's + button. */
  onQuickAdd: () => void;
  /** Overview, add a note, rename, options, export, counts, suspend or unsuspend all, delete (DeckActions.tsx), chosen from the menu a long press on the row opens. */
  onDeckAction: (deck: string, action: DeckAction) => void;
  /** A deck dragged to a new place: reordered, nested or unnested (`deckMove`, DeckActions.tsx). */
  onMoveDeck: (move: DeckMove) => void;
  /** The app's Undo (useUndo.ts): the strip after a change made here, and the header's Undo button. */
  undo?: UndoState;
  /** Decks whose subdecks are hidden: Anki's own collapsed state, shared through sync. */
  collapsed?: Set<string>;
  onToggleCollapsed?: (deck: string) => void;
  /**
   * A deck that isn't Anki's (WaniKani, WaniKaniDeck.tsx), shown above the Anki decks and counted
   * in today's totals. `refresh` reads its counts again with the sync button.
   */
  extra?: { node: React.ReactNode; due: number; fresh: number; refresh: () => Promise<unknown> };
}) {
  const playerRoom = usePlayerRoom();
  const c = useTheme();
  const router = useRouter();
  const waiting = useInboxItems().length;
  const header = useHeaderInset();
  const shown = useMemo(() => shownDeckRows(props.decks, props.collapsed ?? new Set()), [props.decks, props.collapsed]);
  // Languages being maintained (src/core/maintaining.ts) are listed on their own under the rest, except while editing, where each deck is in its place.
  const maintained = useMaintainedDecks();
  const split = useMemo(() => splitMaintained(shown, maintained), [shown, maintained]);
  const nextEasyText = useNextEasyText();
  const allDecks = useMemo(() => props.decks.map((r) => r.deck), [props.decks]);
  // The deck whose row is slid open on its Options action; one at a time.
  const [openDeck, setOpenDeck] = useState<string | null>(null);
  // Edit mode: rows show a delete button and a handle to drag them by, and don't open.
  const [editing, setEditing] = useState(false);
  const apart = !editing && split.maintaining.length > 0;
  const groups = useMemo(() => groupByTopLevel(apart ? split.learning : shown), [apart, split, shown]);
  const syncTap = useSyncTap(props.sync, props.extra?.refresh);
  const pullToSearch = usePullToSearch(editing);
  const toolbarCache = useRef<SteadyCache<React.ReactNode>>({});
  const backup = props.sync ? undefined : props.backup;
  // A screen with room for it (measured, since the iPad's sidebar takes part of the window) shows the deck picked beside the list.
  const [width, setWidth] = useState(0);
  const wide = !editing && twoColumnsFit(width);
  const [picked, setPicked] = useState<string | null>(null);
  const pickedRow = wide && picked ? shown.find((r) => r.deck === picked) : undefined;
  const drag = useDeckDrag({
    decks: allDecks,
    shown,
    onMove: props.onMoveDeck,
    renderCard: (deck) => {
      const row = shown.find((r) => r.deck === deck);
      return row ? <DeckChip row={row} /> : null;
    },
  });
  const step = useStableCallback((deck: string, by: -1 | 1) => {
    const move = siblingStep(allDecks, deck, by);
    if (move) props.onMoveDeck(move);
  });
  // Stable, so a tap on one row redraws that row and not the whole list (DeckRowLink is memoized).
  const onOpenChange = useStableCallback((deck: string, open: boolean) => setOpenDeck(open ? deck : null));
  const onPick = useStableCallback((deck: string) => { haptic.select(); setPicked(deck); });
  const onOptions = useStableCallback((deck: string) => props.onOptions(deck));
  const onAction = useStableCallback((deck: string, action: DeckAction) => props.onDeckAction(deck, action));
  const onToggle = useStableCallback((deck: string) => props.onToggleCollapsed?.(deck));
  // Kept while what it shows is the same (src/core/steady.ts): the deck list stays mounted under every
  // pushed screen and re-renders on each change to the shared state, and a new toolbar rebuilds its native header.
  const toolbar = steadyBuild(toolbarCache.current, {
    editing,
    undo: !editing && props.undo ? {
      next: props.undo.next && { label: props.undo.next.label, summary: props.undo.next.summary },
      redoNext: props.undo.redoNext && { label: props.undo.redoNext.label, summary: props.undo.redoNext.summary },
      undo: props.undo.undo, redo: props.undo.redo,
    } : undefined,
    sync: props.sync ? { busy: syncTap.busy, tap: syncTap.tap } : undefined,
    inbox: waiting,
    openInbox: () => router.push('/inbox'),
    canEdit: shown.length > 0,
    done: headerDone(c),
    doneEditing: () => { haptic.tap(); setEditing(false); },
    startEditing: () => { setOpenDeck(null); setEditing(true); },
    onQuickAdd: props.onQuickAdd, onBrowse: props.onBrowse, onSettings: props.onSettings, onNewDeck: props.onNewDeck, onEarTraining: props.onEarTraining,
    onNewFilteredDeck: props.onNewFilteredDeck, onStats: props.onStats, onLookUp: props.onLookUp,
  }, (p) => (
    <Stack.Toolbar placement="right">
      {/* Undo (useUndo.ts) only while there's something to take back or do again. */}
      {p.undo ? undoMenu(p.undo) : null}
      {p.editing ? (
        <Stack.Toolbar.Button {...p.done} accessibilityLabel="Done editing decks" onPress={p.doneEditing}>Done</Stack.Toolbar.Button>
      ) : null}
      {/* Needs a look (Inbox.tsx), only while something is waiting. */}
      {!p.editing && p.inbox > 0 ? (
        <Stack.Toolbar.Button icon="tray" accessibilityLabel={`Needs a look, ${p.inbox} ${p.inbox === 1 ? 'item' : 'items'}`} onPress={p.openInbox}>
          <Stack.Toolbar.Badge>{String(p.inbox)}</Stack.Toolbar.Badge>
        </Stack.Toolbar.Button>
      ) : null}
      {!p.editing ? <Stack.Toolbar.Button icon="plus" accessibilityLabel="Quick add words" onPress={p.onQuickAdd} /> : null}
      {!p.editing ? <Stack.Toolbar.Button icon="magnifyingglass" accessibilityLabel="Browse and search notes" onPress={p.onBrowse} /> : null}
      {/* What's used less often than adding to or opening a deck, so the bar keeps three buttons.
          Tapping the sync line under the list syncs too. */}
      {!p.editing ? <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="More: new deck, ear training, edit decks, stats, look up a word, sync or settings">
        <Stack.Toolbar.MenuAction icon="rectangle.stack.badge.plus" onPress={p.onNewDeck}>New deck</Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction icon="line.3.horizontal.decrease.circle" onPress={p.onNewFilteredDeck}>New filtered deck</Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction icon="music.note" onPress={p.onEarTraining}>Ear training</Stack.Toolbar.MenuAction>
        {p.canEdit ? <Stack.Toolbar.MenuAction icon="arrow.up.arrow.down" onPress={p.startEditing}>Edit decks</Stack.Toolbar.MenuAction> : null}
        <Stack.Toolbar.MenuAction icon="chart.bar" onPress={p.onStats}>Stats</Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction icon="text.magnifyingglass" onPress={p.onLookUp}>Look up a word</Stack.Toolbar.MenuAction>
        {p.sync ? <Stack.Toolbar.MenuAction icon="arrow.triangle.2.circlepath" disabled={p.sync.busy} onPress={p.sync.tap}>{p.sync.busy ? 'Syncing' : 'Sync now'}</Stack.Toolbar.MenuAction> : null}
        <Stack.Toolbar.MenuAction icon="gearshape" onPress={p.onSettings}>Decks settings</Stack.Toolbar.MenuAction>
      </Stack.Toolbar.Menu> : null}
    </Stack.Toolbar>
  ));
  const link = (row: ShownRow, first: boolean, dueOnly = false) => (
    <DeckRowLink
      row={row}
      first={first}
      dueOnly={dueOnly}
      toggleSlot={!!props.onToggleCollapsed}
      open={openDeck === row.deck}
      picked={pickedRow?.deck === row.deck}
      onPick={wide ? onPick : undefined}
      onOpenChange={onOpenChange}
      onOptions={onOptions}
      onAction={onAction}
      onToggle={props.onToggleCollapsed ? onToggle : undefined}
      onStep={step}
    />
  );
  const lines = { sync: props.sync, onSync: syncTap.tap, ankiUnsent: props.ankiUnsent, onImport: props.onImport, backup };
  return (
    <Screen
      title="Decks"
      leadingTitle
      floating={props.undo?.offer && !editing ? <View style={{ paddingBottom: playerRoom }}><HoldStrip offer={props.undo.offer} onUndo={props.undo.onOffer} /></View> : undefined}
      toolbar={toolbar}
    >
      <View ref={header.ref} onLayout={(e) => { setWidth(e.nativeEvent.layout.width); header.onLayout(); }} style={{ flex: 1 }}>
      <ScrollView
        {...drag.scrollProps}
        style={wide ? { marginRight: SIDE_PANEL_WIDTH } : undefined}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={readable}
        refreshControl={pullToSearch}
      >
        {/* Everything in one view, which a drag measures the rows against and draws its card in. */}
        <View {...drag.contentProps}>
          {shown.length || props.loaded === false ? null : (
            <Reveal style={{ padding: space.l }}><NoDecksCard onImport={props.onImport} /></Reveal>
          )}
          {shown.length || props.extra || props.loadProblem || props.loaded === false ? (
            <TableSheet>
              {/* What's for today (the day's count, extras, what needs doing) is on Today; this is every deck. */}
              {props.loadProblem ? (
                <SheetCards>
                  <WarningBanner title="Couldn't load your decks" detail={props.loadProblem.text} action="Tap to try again" hint="Loads the decks again" onPress={props.loadProblem.onRetry} />
                </SheetCards>
              ) : null}
              <View>
                {props.extra?.node}
                {!shown.length && props.loaded === false && !props.loadProblem ? <DeckListSkeleton first={!props.extra} /> : null}
                {apart && groups.length ? <View style={{ paddingTop: props.extra ? space.l : 0 }}><SheetBody><SectionTitle>Learning</SectionTitle></SheetBody></View> : null}
                {groups.map((g, gi) => (
                  // Each family of decks settles in a beat after the one above, the first time the list shows.
                  <Reveal key={g[0].deck} delay={settleDelay(gi)}>
                    {g.map((row, i) => {
                      const first = i === 0 && gi === 0 && (apart || !props.extra);
                      return (
                        // Measured by a drag, and dimmed while it, or a deck it's inside, is being dragged.
                        <View key={row.deck} ref={drag.rowRef(row.deck)} collapsable={false} style={{ opacity: drag.dragging !== null && isInDeck(row.deck, drag.dragging) ? 0.35 : 1 }}>
                          {editing ? (
                            <DeckRowView row={row} first={first} edit={{ onDelete: () => props.onDeckAction(row.deck, 'delete'), onHandle: (e) => drag.begin(row.deck, e), onStep: (by) => step(row.deck, by) }} />
                          ) : link(row, first)}
                        </View>
                      );
                    })}
                  </Reveal>
                ))}
              </View>
              {apart ? (
                <View>
                  <SheetBody><SectionTitle>Maintaining</SectionTitle></SheetBody>
                  {split.maintaining.map((row, i) => <View key={row.deck}>{link(row, i === 0, true)}</View>)}
                  <SheetBody><Help>{`No new cards in these.${nextEasyText ? ` ${nextEasyText}` : ''}`}</Help></SheetBody>
                </View>
              ) : null}
              <DeckListLines {...lines} />
            </TableSheet>
          ) : <DeckListLines {...lines} />}
          {drag.overlay}
        </View>
        <PlayerRoom />
      </ScrollView>
      {wide ? <OnPaper><DeckPanel row={pickedRow} onOptions={props.onOptions} /></OnPaper> : null}
      {syncTap.shown ? <SyncingPill top={header.top} /> : null}
      </View>
    </Screen>
  );
}

/** The small lines under the decks: when it last synced, or answers Anki doesn't have yet and the last backup. */
function DeckListLines({ sync, onSync, ankiUnsent, onImport, backup }: { sync?: SyncProp; onSync: () => void; ankiUnsent?: number; onImport: () => void; backup?: BackupStatus }) {
  const c = useTheme();
  if (!sync && !ankiUnsent && !backup) return null;
  const line = { ...type.footnote, color: c.textSecondary, textAlign: 'center' } as const;
  return (
    <View style={{ paddingHorizontal: space.l, gap: space.m }}>
      {sync ? (
        // Today warns when a sync didn't finish; here the line says why, in the warning color.
        // The line already counts the answers not synced yet (syncLine).
        <Pressable onPress={onSync} accessibilityRole="button" accessibilityHint="Syncs now"
          // A line of footnote text is about 18pt tall; the slop makes it a full tap target without moving the list.
          hitSlop={{ top: space.l, bottom: space.l }}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
          <Text style={{ ...line, color: sync.failed ? c.warning : c.textSecondary }}>{sync.status}</Text>
        </Pressable>
      ) : ankiUnsent ? (
        <Pressable onPress={onImport} accessibilityRole="button" hitSlop={{ top: space.l, bottom: space.l }} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
          <Text style={line}>
            {ankiUnsent} {ankiUnsent === 1 ? "answer isn't" : "answers aren't"} in Anki yet. Tap to send.
          </Text>
        </Pressable>
      ) : null}
      {backup ? <Text style={{ ...line, color: backup.overdue ? c.warning : c.textSecondary }}>{backup.text}</Text> : null}
    </View>
  );
}
