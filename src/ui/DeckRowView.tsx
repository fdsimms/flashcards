import { Link } from 'expo-router';
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, LayoutAnimation, View } from 'react-native';
import { leadingEmoji } from '../core/deckBadge';
import { sameShownRow } from '../core/deckTree';
import { tapGuard } from '../core/tapGuard';
import { DeckCardRow, DeckPile, type DeckRowEdit } from './DeckCardRow';
import { DISCLOSURE } from './deckLayout';
import { haptic } from './haptics';
import { Icon, SwipeAction, SwipeToReveal, Tappable, Text } from './kit';
import { useReduceMotion } from './motion';
import { useDeckWorking } from './workingDeck';
import { radius, space, type, useTheme } from './theme';
import type { HoverPressable } from './hover';
import type { DeckAction, ShownRow } from './DeckList';
import { markDeckTap } from './useAnswerTiming';

/** The round button that shows or hides subdecks: its chevron turns a quarter when they're hidden. */
function Disclosure({ open }: { open: boolean }) {
  const c = useTheme();
  const reduce = useReduceMotion();
  const turn = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(turn, { toValue: open ? 1 : 0, duration: reduce ? 0 : 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [open, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ width: DISCLOSURE, height: DISCLOSURE, borderRadius: radius.pill, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['-90deg', '0deg'] }) }] }}>
        <Icon name="chevron.down" size={12} color={c.textSecondary} weight="semibold" />
      </Animated.View>
    </View>
  );
}

/** A deck as the small pill that follows the finger while it's dragged (DeckDrag.tsx): its mark and its name. */
export function DeckChip({ row }: { row: ShownRow }) {
  const c = useTheme();
  const badge = leadingEmoji(row.name);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: space.m, paddingRight: space.l }}>
      <DeckPile emoji={badge.emoji} name={badge.rest} waiting={0} small />
      <Text numberOfLines={1} style={{ ...type.callout, fontWeight: '600', color: c.text, flexShrink: 1 }}>{badge.rest}</Text>
    </View>
  );
}

export function DeckRowView({ row, first, picked = false, dueOnly = false, toggleSlot = false, detail, busy, menuHint, below, belowLabel, edit, onOpen, onPress, onMenu, onToggle, onStep }: {
  row: ShownRow;
  first: boolean;
  /** The deck showing beside the list on a wide screen (DeckPanel.tsx): its row is tinted. */
  picked?: boolean;
  /** A language being maintained (src/core/maintaining.ts): it takes no new cards, so only its due count shows. */
  dueOnly?: boolean;
  /** Room at the right edge for the show/hide button, so every row's counts line up whether or not it has subdecks. */
  toggleSlot?: boolean;
  /** The line under the name (WaniKani's level), and its color. */
  detail?: { text: string; warning?: boolean };
  /** It's being read for the first time (WaniKani's), shown as a deck being worked on is. */
  busy?: boolean;
  /** What a long press offers, for VoiceOver, when `onMenu` is given. */
  menuHint?: string;
  /** Under the lines of text (WaniKani's stage bar), and what it says aloud. */
  below?: React.ReactNode;
  belowLabel?: string;
  /** Edit mode: a delete button before the name and a handle to drag the deck by, in place of the counts and the menu. */
  edit?: DeckRowEdit;
  onOpen?: () => void;
  /** The press a `Link` hands its trigger (the row is that trigger's element), used in place of `onOpen`. */
  onPress?: () => void;
  /** A long press, for a row that isn't a `Link` (WaniKani's): a `DeckRowLink` has iOS's own menu instead. */
  onMenu?: () => void;
  onToggle?: () => void;
  /** Move up or down among its siblings: VoiceOver's way to do what dragging does. */
  onStep?: (by: -1 | 1) => void;
}) {
  const working = useDeckWorking(row.deck) || !!busy;
  const atCap = row.gate && row.gate.inProgress >= row.gate.cap;
  // The line stays short; at the cap it turns warning-colored, and VoiceOver also hears that new cards wait.
  const gateLine = row.gate ? `${row.gate.inProgress} of ${row.gate.cap} in progress` : null;
  const press: Omit<React.ComponentProps<typeof HoverPressable>, 'style' | 'children'> = {
    onPress: edit ? undefined : (onPress ?? onOpen),
    onLongPress: edit || !onMenu ? undefined : () => { haptic.tap(); onMenu(); },
    accessibilityHint: edit ? undefined : menuHint,
    disabled: !!edit,
    accessibilityRole: edit ? undefined : 'button',
    accessible: !edit,
    accessibilityState: { disabled: !!edit, busy: working },
    // The label replaces the text inside, so it says the lines under the name too.
    accessibilityLabel: [`${row.name}: ${row.due} due${dueOnly ? '' : `, ${row.fresh} new`}`, detail?.text, belowLabel, gateLine && atCap ? `${gateLine}, new cards wait` : gateLine].filter(Boolean).join('. '),
    accessibilityActions: onStep ? [{ name: 'moveUp', label: 'Move up' }, { name: 'moveDown', label: 'Move down' }] : undefined,
    onAccessibilityAction: (e) => onStep?.(e.nativeEvent.actionName === 'moveUp' ? -1 : 1),
  };
  const disclosure = toggleSlot ? (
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
          <Disclosure open={!row.collapsed} />
        </Tappable>
      ) : null}
    </View>
  ) : null;
  return (
    <DeckCardRow
      row={row}
      first={first}
      picked={picked}
      dueOnly={dueOnly}
      working={working}
      line={detail}
      gateLine={gateLine ? { text: gateLine, warning: atCap } : undefined}
      below={below}
      disclosure={disclosure}
      edit={edit}
      press={press}
    />
  );
}

/**
 * A deck's row outside Edit mode, on Decks and Today: a tap studies it, a long press opens iOS's
 * own menu for it, and a swipe reveals Options (a full swipe opens them, as in Mail). With `onPick`
 * (the Decks tab on a wide screen) a tap picks the deck to show beside the list instead, and the
 * panel's Study button studies it.
 */
export const DeckRowLink = React.memo(function DeckRowLink({ row, first, dueOnly, toggleSlot, open, picked, onPick, onOpenChange, onOptions, onAction, onToggle, onStep }: {
  row: ShownRow;
  first: boolean;
  picked?: boolean;
  dueOnly?: boolean;
  /** Present only on a wide screen. */
  onPick?: (deck: string) => void;
  toggleSlot: boolean;
  /** Slid open on its Options action; one row at a time, so the list holds which. */
  open: boolean;
  /** Every callback takes the row's deck and must keep its identity between renders (`useStableCallback`), so a tap on one row doesn't redraw the rest. */
  onOpenChange: (deck: string, open: boolean) => void;
  onOptions: (deck: string) => void;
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
            dueOnly={dueOnly}
            toggleSlot={toggleSlot}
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
}, (a, b) => sameShownRow(a.row, b.row) && a.first === b.first && a.dueOnly === b.dueOnly && a.toggleSlot === b.toggleSlot && a.open === b.open && a.picked === b.picked
  && a.onPick === b.onPick && a.onOpenChange === b.onOpenChange && a.onOptions === b.onOptions && a.onAction === b.onAction && a.onToggle === b.onToggle && a.onStep === b.onStep);
