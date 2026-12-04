import { Link } from 'expo-router';
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, LayoutAnimation, Pressable, View, type GestureResponderEvent } from 'react-native';
import { leadingEmoji } from '../core/deckBadge';
import { sameShownRow } from '../core/deckTree';
import { tapGuard } from '../core/tapGuard';
import { totalsChips, totalsLine } from '../core/deckTotals';
import { useDeckTint } from './useDeckTint';
import { DISCLOSURE, ROW_PAD } from './deckLayout';
import { haptic } from './haptics';
import { Icon, SwipeAction, SwipeToReveal, Tappable, Text } from './kit';
import { RollingNumber, useReduceMotion } from './motion';
import { hairline, MIN_TAP, radius, smooth, space, type, useTheme } from './theme';
import { HoverPressable } from './hover';
import type { DeckAction, ShownRow } from './DeckList';
import { markDeckTap } from './useAnswerTiming';

/** The round button that shows or hides subdecks: its chevron turns a quarter when they're hidden. */
function Disclosure({ open, fill, color }: { open: boolean; fill: string; color: string }) {
  const reduce = useReduceMotion();
  const turn = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(turn, { toValue: open ? 1 : 0, duration: reduce ? 0 : 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [open, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ width: DISCLOSURE, height: DISCLOSURE, borderRadius: radius.pill, backgroundColor: fill, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['-90deg', '0deg'] }) }] }}>
        <Icon name="chevron.down" size={12} color={color} weight="semibold" />
      </Animated.View>
    </View>
  );
}

/**
 * A count over its label, in a fixed-width column so a deck's numbers line up with the next deck's.
 * A count with something in it sits on a pill of its own color; it ticks to a new value when the
 * deck list is recounted (back from studying, after a sync).
 */
function Stat({ value, label, color, fill }: { value: number; label: string; color: string; fill: string }) {
  const c = useTheme();
  return (
    <View style={{ minWidth: 44, alignItems: 'center', gap: space.xs }}>
      <View style={{ minWidth: 40, alignItems: 'center', borderRadius: radius.pill, ...smooth, paddingHorizontal: space.s, paddingVertical: space.xs, backgroundColor: value ? fill : 'transparent' }}>
        <RollingNumber value={value} style={{ ...type.headline, color: value ? color : c.textDim, fontVariant: ['tabular-nums'] }} />
      </View>
      <Text style={{ ...type.caption, color: c.textSecondary }}>{label}</Text>
    </View>
  );
}

/** The emoji a deck's name starts with, on a soft tile in the deck's own tint (`deckTint`). */
function DeckBadge({ deck, emoji }: { deck: string; emoji: string }) {
  const tintOf = useDeckTint();
  return (
    <View style={{ width: BADGE, height: BADGE, borderRadius: radius.m, ...smooth, backgroundColor: tintOf(deck), alignItems: 'center', justifyContent: 'center' }}>
      {/* Not scaled with the text size: it's the deck's mark, and a fixed tile has to hold it. */}
      <Text allowFontScaling={false} style={{ fontSize: 20 }}>{emoji}</Text>
    </View>
  );
}
const BADGE = 36;
/** The red minus dot on a deck row while editing; its tap target is MIN_TAP around it. */
const DELETE_DOT = 22;

/** A deck as the small pill that follows the finger while it's dragged (DeckDrag.tsx): its mark and its name. */
export function DeckChip({ row }: { row: ShownRow }) {
  const c = useTheme();
  const badge = leadingEmoji(row.name);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingLeft: space.s, paddingRight: space.l }}>
      {badge.emoji ? <DeckBadge deck={row.deck} emoji={badge.emoji} /> : <View style={{ width: space.s }} />}
      <Text numberOfLines={1} style={{ ...type.callout, fontWeight: '600', color: c.text, flexShrink: 1 }}>{badge.rest}</Text>
    </View>
  );
}

export function DeckRowView({ row, first, picked = false, toggleSlot = false, detail, menuHint = 'Overview, quick add, add a note, rename, options, export, counts, suspend or delete', below, belowLabel, editing = false, onOpen, onPress, onMenu, onToggle, onDelete, onHandle, onStep }: {
  row: ShownRow;
  first: boolean;
  /** The deck showing beside the list on a wide screen (DeckPanel.tsx): its row is tinted. */
  picked?: boolean;
  /** Room at the right edge for the show/hide button, so every row's counts line up whether or not it has subdecks. */
  toggleSlot?: boolean;
  /** The line under the name in place of the card count (WaniKani's level), and its color. */
  detail?: { text: string; warning?: boolean };
  /** What the ⋯ menu offers, for VoiceOver. */
  menuHint?: string;
  /** Under the lines of text (WaniKani's stage bar), and what it says aloud. */
  below?: React.ReactNode;
  belowLabel?: string;
  /** Edit mode: a delete button before the name and a handle to drag the deck by, in place of the counts and the menu. */
  editing?: boolean;
  onOpen?: () => void;
  /** The press a `Link` hands its trigger (the row is that trigger's element), used in place of `onOpen`. */
  onPress?: () => void;
  onMenu: () => void;
  onToggle?: () => void;
  /** Edit mode's delete button. */
  onDelete?: () => void;
  /** Touching the handle in Edit mode picks the deck up to drag it (DeckDrag.tsx). */
  onHandle?: (e: GestureResponderEvent) => void;
  /** Move up or down among its siblings: VoiceOver's way to do what dragging does. */
  onStep?: (by: -1 | 1) => void;
}) {
  const c = useTheme();
  const atCap = row.gate && row.gate.inProgress >= row.gate.cap;
  // A top-level deck that has subdecks is tinted, as a header for the rows under it; the pressed
  // state and the show/hide button take the other color, so they show.
  const tinted = row.depth === 0 && row.hasSubdecks;
  const base = tinted ? c.fill : c.surface;
  const onWell = tinted ? c.surface : c.fill;
  // Rows aren't indented, so a deck inside a subdeck says which one. Editing says it for every
  // subdeck: dragging one sideways moves it between decks, and the list alone doesn't show where.
  const parts = row.deck.split('::');
  const inDeck = row.depth >= (editing ? 1 : 2) ? `in ${parts[parts.length - 2]}` : '';
  // A detail line (WaniKani's level) goes under the name too; the card counts were dropped to save space.
  // The counts are icons and numbers drawn under the text line, so the text line keeps only what words must say.
  const chips = detail || !row.totals ? [] : totalsChips(row.totals);
  const line = detail ? detail.text : [inDeck, row.setAside ? `${row.setAside.toLocaleString()} listening ${row.setAside === 1 ? 'card' : 'cards'} set aside` : ''].filter(Boolean).join(' · ');
  // VoiceOver hears the counts in words (the icons are hidden from it), in the order they were shown.
  const spoken = [line, !detail && row.totals ? totalsLine(row.totals) : ''].filter(Boolean).join(' · ');
  const badge = leadingEmoji(row.name);
  // The line stays short; at the cap it turns warning-colored, and VoiceOver also hears that new cards wait.
  const gateLine = row.gate ? `${row.gate.inProgress} of ${row.gate.cap} in progress` : null;
  return (
    <HoverPressable
      onPress={editing ? undefined : (onPress ?? onOpen)}
      disabled={editing}
      accessibilityRole={editing ? undefined : 'button'}
      accessible={!editing}
      // The label replaces the text inside, so it says the lines under the name too.
      accessibilityLabel={[`${row.name}: ${row.due} due, ${row.fresh} new`, spoken.replace(/ · /g, ', '), belowLabel, gateLine && atCap ? `${gateLine}, new cards wait` : gateLine].filter(Boolean).join('. ')}
      accessibilityActions={onStep ? [{ name: 'moveUp', label: 'Move up' }, { name: 'moveDown', label: 'Move down' }] : undefined}
      onAccessibilityAction={(e) => onStep?.(e.nativeEvent.actionName === 'moveUp' ? -1 : 1)}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: space.s,
        minHeight: MIN_TAP + space.xl, paddingVertical: space.m, paddingRight: space.xs, paddingLeft: ROW_PAD,
        backgroundColor: pressed ? onWell : picked ? c.accentFill : base,
      })}
    >
      {first ? null : <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: space.l, right: 0, height: hairline, backgroundColor: c.border }} />}
      {editing ? (
        <Tappable
          onPress={() => { haptic.tap(); onDelete?.(); }}
          accessibilityRole="button"
          accessibilityLabel={`Delete "${row.name}"`}
          scaleTo={0.85}
          // A full tap target around the 22pt dot: the negative margins keep the row's height and the
          // dot's place, and the target's right half pushes the name over rather than lying on it.
          style={{ width: MIN_TAP, height: MIN_TAP, marginVertical: -(MIN_TAP - DELETE_DOT) / 2, marginLeft: -(MIN_TAP - DELETE_DOT) / 2, alignItems: 'center', justifyContent: 'center' }}
        >
          <View style={{ width: DELETE_DOT, height: DELETE_DOT, borderRadius: radius.pill, backgroundColor: c.danger, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="minus" size={12} color={c.onRating} weight="bold" />
          </View>
        </Tappable>
      ) : null}
      {badge.emoji ? <DeckBadge deck={row.deck} emoji={badge.emoji} /> : null}
      <View style={{ flex: 1, gap: space.xs }}>
        <Text numberOfLines={2} style={{ ...(row.depth === 0 ? type.headline : type.callout), color: c.text }}>{badge.rest}</Text>
        {line ? <Text style={{ ...type.footnote, color: detail?.warning ? c.warning : c.textSecondary }}>{line}</Text> : null}
        {chips.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.m, rowGap: space.xs }}>
            {chips.map((chip) => (
              <View key={chip.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
                <Icon name={chip.icon} size={13} color={c.textSecondary} weight="medium" />
                <Text style={{ ...type.footnote, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{chip.count.toLocaleString()}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {below}
        {gateLine ? (
          // Under the cap, new cards come in; at it, they wait until cards are a week out (the color says so).
          <Text style={{ ...type.footnote, color: atCap ? c.warning : c.textSecondary }}>{gateLine}</Text>
        ) : null}
      </View>
      {editing ? (
        // Touching the handle picks the deck up at once; the list's own scrolling gives way to the drag.
        <Pressable
          onPressIn={onHandle}
          accessibilityRole="adjustable"
          accessibilityLabel={`Move "${row.name}"`}
          accessibilityHint="Swipe up or down to move it among its siblings"
          accessibilityActions={onStep ? [{ name: 'increment', label: 'Move down' }, { name: 'decrement', label: 'Move up' }] : undefined}
          onAccessibilityAction={(e) => onStep?.(e.nativeEvent.actionName === 'decrement' ? -1 : 1)}
          hitSlop={space.s}
          style={{ width: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="line.3.horizontal" size={18} color={c.textTertiary} weight="semibold" />
        </Pressable>
      ) : (<>
      <Stat value={row.due} label="due" color={c.countDue} fill={c.goodFill} />
      <Stat value={row.fresh} label="new" color={c.countNew} fill={c.countNewFill} />
      <Tappable
        onPress={() => { haptic.tap(); onMenu(); }}
        accessibilityRole="button"
        accessibilityLabel={`More for "${row.name}"`}
        accessibilityHint={menuHint}
        scaleTo={0.85}
        dimTo={0.4}
        // Drawn 4pt narrower than a full tap target to leave the counts room; the slop makes up the rest.
        hitSlop={{ left: 2, right: 2 }}
        style={{ width: MIN_TAP - 4, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="ellipsis" size={18} color={c.textTertiary} weight="semibold" />
      </Tappable>
      {toggleSlot ? (
        <View style={{ width: DISCLOSURE, alignItems: 'center', justifyContent: 'center' }}>
          {row.hasSubdecks && onToggle ? (
            <Tappable
              onPress={() => { haptic.select(); onToggle(); }}
              accessibilityRole="button"
              accessibilityLabel={`${row.collapsed ? 'Show' : 'Hide'} the subdecks of "${row.name}"`}
              accessibilityState={{ expanded: !row.collapsed }}
              hitSlop={{ left: space.xs, right: space.xs, top: space.s, bottom: space.s }}
              scaleTo={0.9}
              dimTo={0.6}
            >
              <Disclosure open={!row.collapsed} fill={onWell} color={c.textSecondary} />
            </Tappable>
          ) : null}
        </View>
      ) : null}
      </>)}
    </HoverPressable>
  );
}

/**
 * A deck's row outside Edit mode, on Decks and Today: a tap studies it, a long press opens iOS's
 * own menu for it, and a swipe reveals Options (a full swipe opens them, as in Mail). With `onPick`
 * (the Decks tab on a wide screen) a tap picks the deck to show beside the list instead, and the
 * panel's Study button studies it.
 */
export const DeckRowLink = React.memo(function DeckRowLink({ row, first, toggleSlot, open, picked, onPick, onOpenChange, onOptions, onMenu, onAction, onToggle, onStep }: {
  row: ShownRow;
  first: boolean;
  picked?: boolean;
  /** Present only on a wide screen. */
  onPick?: (deck: string) => void;
  toggleSlot: boolean;
  /** Slid open on its Options action; one row at a time, so the list holds which. */
  open: boolean;
  /** Every callback takes the row's deck and must keep its identity between renders (`useStableCallback`), so a tap on one row doesn't redraw the rest. */
  onOpenChange: (deck: string, open: boolean) => void;
  onOptions: (deck: string) => void;
  onMenu: (deck: string) => void;
  onAction: (deck: string, action: DeckAction) => void;
  onToggle?: (deck: string) => void;
  onStep?: (deck: string, by: -1 | 1) => void;
}) {
  const reduce = useReduceMotion();
  const ok = useMemo(() => tapGuard(), []);
  const deck = row.deck;
  return (
    <SwipeToReveal
      open={open}
      onOpenChange={(o) => onOpenChange(deck, o)}
      onFullSwipe={() => onOptions(deck)}
      action={<SwipeAction icon="gearshape" label="Options" accessibilityLabel={`Options for "${row.name}"`} onPress={() => { onOpenChange(deck, false); onOptions(deck); }} />}
    >
      {/* The row takes the link's press itself. */}
      <Link
        href={{ pathname: '/review', params: { deck: row.deck } }}
        asChild
        // Tapping a row that's slid open closes it, rather than opening the deck.
        onPress={(e) => {
          if (open) { e.preventDefault(); onOpenChange(deck, false); }
          else if (onPick) { e.preventDefault(); onPick(deck); }
          else if (!ok()) e.preventDefault();
          else markDeckTap();
        }}
      >
        <Link.Trigger>
          <DeckRowView
            row={row}
            first={first}
            picked={picked}
            toggleSlot={toggleSlot}
            onMenu={() => onMenu(deck)}
            onToggle={onToggle ? () => {
              // The rows below slide into place instead of jumping.
              if (!reduce) LayoutAnimation.configureNext(LayoutAnimation.create(220, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity));
              onToggle(deck);
            } : undefined}
            onStep={onStep ? (by) => onStep(deck, by) : undefined}
          />
        </Link.Trigger>
        {row.filtered ? (
          // A filtered deck borrows cards from other decks: no notes of its own to add or export.
          <Link.Menu title={row.name}>
            <Link.MenuAction icon="rectangle.stack" onPress={() => onAction(deck, 'overview')}>Overview</Link.MenuAction>
            <Link.MenuAction icon="arrow.clockwise" onPress={() => onAction(deck, 'rebuild')}>Rebuild</Link.MenuAction>
            <Link.MenuAction icon="tray.and.arrow.up" onPress={() => onAction(deck, 'empty')}>Empty</Link.MenuAction>
            <Link.MenuAction icon="gearshape" onPress={() => onAction(deck, 'options')}>Options</Link.MenuAction>
            <Link.MenuAction icon="pencil" onPress={() => onAction(deck, 'rename')}>Rename</Link.MenuAction>
            <Link.MenuAction icon="trash" destructive onPress={() => onAction(deck, 'delete')}>Delete</Link.MenuAction>
          </Link.Menu>
        ) : (
          <Link.Menu title={row.name}>
            <Link.MenuAction icon="rectangle.stack" onPress={() => onAction(deck, 'overview')}>Overview</Link.MenuAction>
            <Link.MenuAction icon="text.badge.plus" onPress={() => onAction(deck, 'quick')}>{`Quick add to "${row.name}"`}</Link.MenuAction>
            <Link.MenuAction icon="plus" onPress={() => onAction(deck, 'note')}>Add note</Link.MenuAction>
            <Link.MenuAction icon="pencil" onPress={() => onAction(deck, 'rename')}>Rename</Link.MenuAction>
            <Link.MenuAction icon="gearshape" onPress={() => onAction(deck, 'options')}>Deck options</Link.MenuAction>
            <Link.MenuAction icon="square.and.arrow.up" onPress={() => onAction(deck, 'export')}>Export</Link.MenuAction>
            <Link.MenuAction icon="chart.bar" onPress={() => onAction(deck, 'counts')}>Deck counts</Link.MenuAction>
            <Link.MenuAction icon="pause.circle" onPress={() => onAction(deck, 'suspend')}>Suspend all</Link.MenuAction>
            <Link.MenuAction icon="play.circle" onPress={() => onAction(deck, 'unsuspend')}>Unsuspend all</Link.MenuAction>
            <Link.MenuAction icon="trash" destructive onPress={() => onAction(deck, 'delete')}>Delete</Link.MenuAction>
          </Link.Menu>
        )}
      </Link>
    </SwipeToReveal>
  );
}, (a, b) => sameShownRow(a.row, b.row) && a.first === b.first && a.toggleSlot === b.toggleSlot && a.open === b.open && a.picked === b.picked
  && a.onPick === b.onPick && a.onOpenChange === b.onOpenChange && a.onOptions === b.onOptions && a.onMenu === b.onMenu && a.onAction === b.onAction && a.onToggle === b.onToggle && a.onStep === b.onStep);
