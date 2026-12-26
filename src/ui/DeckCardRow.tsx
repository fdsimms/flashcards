import React from 'react';
import { Pressable, View, type GestureResponderEvent } from 'react-native';
import { pileLayers } from '../core/cardPile';
import { leadingEmoji } from '../core/deckBadge';
import type { ShownRow } from './DeckList';
import { deckRowX } from './deckLayout';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { HoverPressable } from './hover';
import { RollingNumber } from './motion';
import { backed, Backing, pileEdges } from './shapes';
import { hairline, MIN_TAP, radius, space, type, useTheme } from './theme';
import { SHEET_PAD } from './TableSheet';
import { WorkingMark } from './WorkingMark';

/** The least each count's column is wide, so due and new line up under one another. */
export const COUNT_COLUMN = 44;

/** How many are due, or new, in its own color; a zero recedes but keeps its column. */
export function DeckCount({ value, color, small }: { value: number; color: string; small: boolean }) {
  const c = useTheme();
  return (
    <View style={{ minWidth: COUNT_COLUMN, alignItems: 'flex-end' }}>
      <RollingNumber value={value} style={{ ...(small ? type.sheetTitle : type.deckCount), color: value ? color : c.textDim, fontVariant: ['tabular-nums'] }} />
    </View>
  );
}

const PILE = { width: 40, height: 46 };
const SMALL_PILE = { width: 32, height: 37 };
/** How far each card under a deck's pile sticks out, to the right and below. */
const OUT = { right: 2, below: 3 };
/** The room for the thickest pile's edges, so every deck's name starts at the same place. */
const EDGES = 4;

/** A deck as a pile of cards with its emoji (or its first letter) on top, thicker the more is waiting in it. */
export function DeckPile({ emoji, name, waiting, small, working }: { emoji: string | null; name: string; waiting: number; small: boolean; /** Something is being done to it: a turning mark in place of its own. */ working?: boolean }) {
  const c = useTheme();
  const size = small ? SMALL_PILE : PILE;
  return (
    <View style={{ paddingRight: EDGES * OUT.right, paddingBottom: EDGES * OUT.below }}>
      <View style={{ ...size, ...backed(radius.s, 1), alignItems: 'center', justifyContent: 'center' }}>
        <Backing round={radius.s} color={c.surface} border={1} borderColor={c.cards?.edge} edges={pileEdges(c.cards, pileLayers(waiting), OUT.right, OUT.below)} />
        {/* Not scaled with the text size: it's the deck's mark, and a fixed card has to hold it. */}
        {working ? <WorkingMark /> : <Text allowFontScaling={false} style={{ fontSize: small ? 17 : 22, ...(emoji ? null : { fontWeight: '700', color: c.textSecondary }) }}>{emoji ?? [...name][0]?.toUpperCase() ?? ''}</Text>}
      </View>
    </View>
  );
}

/** The red minus dot on a deck's row while editing; its tap target is MIN_TAP around it. */
const DELETE_DOT = 24;

/** Edit mode's two controls: the dot that deletes the deck, and the handle to drag it by. */
export interface DeckRowEdit {
  onDelete: () => void;
  /** Touching the handle picks the deck up to drag it (DeckDrag.tsx). */
  onHandle: (e: GestureResponderEvent) => void;
  /** Move up or down among its siblings: VoiceOver's way to do what dragging does. */
  onStep: (by: -1 | 1) => void;
}

function DeleteDot({ name, onDelete }: { name: string; onDelete: () => void }) {
  const c = useTheme();
  const around = (MIN_TAP - DELETE_DOT) / 2;
  return (
    <Tappable
      onPress={() => { haptic.tap(); onDelete(); }}
      accessibilityRole="button"
      accessibilityLabel={`Delete "${name}"`}
      scaleTo={0.85}
      // A full tap target around the dot: the negative margins keep the row's height and the dot's place.
      style={{ width: MIN_TAP, height: MIN_TAP, marginVertical: -around, marginLeft: -around, marginRight: space.xs - around, alignItems: 'center', justifyContent: 'center' }}
    >
      <View style={{ width: DELETE_DOT, height: DELETE_DOT, borderRadius: radius.pill, backgroundColor: c.again, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="minus" size={12} color={c.onRating} weight="bold" />
      </View>
    </Tappable>
  );
}

/** Touching it picks the deck up at once; the list's own scrolling gives way to the drag. */
function DragHandle({ name, onHandle, onStep }: { name: string } & Omit<DeckRowEdit, 'onDelete'>) {
  const c = useTheme();
  return (
    <Pressable
      onPressIn={onHandle}
      accessibilityRole="adjustable"
      accessibilityLabel={`Move "${name}"`}
      accessibilityHint="Swipe up or down to move it among its siblings"
      accessibilityActions={[{ name: 'increment', label: 'Move down' }, { name: 'decrement', label: 'Move up' }]}
      onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'decrement' ? -1 : 1)}
      hitSlop={space.s}
      style={{ width: MIN_TAP, height: MIN_TAP, marginRight: -space.s, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name="line.3.horizontal" size={18} color={c.textTertiary} weight="semibold" />
    </Pressable>
  );
}

/**
 * How a deck's row looks (`DeckRowView` draws it, on Today, Decks and WaniKani's): its pile, its name, how many
 * are due and how many are new. What it does, says aloud and offers is `DeckRowView`'s.
 */
export function DeckCardRow({ row, first, picked, dueOnly, working, line, below, gateLine, disclosure, edit, press }: {
  row: ShownRow;
  first: boolean;
  /** The deck showing beside the list on a wide screen. */
  picked: boolean;
  dueOnly: boolean;
  /** An action on the deck is under way (workingDeck.ts). */
  working: boolean;
  /** The line under the name (WaniKani's level), and the progress gate's: a warning in its color. */
  line?: { text: string; warning?: boolean };
  gateLine?: { text: string; warning?: boolean };
  below?: React.ReactNode;
  /** The column that holds the show/hide button. */
  disclosure: React.ReactNode;
  /** Edit mode: these take the place of the counts, the lines under the name and the show/hide button. */
  edit?: DeckRowEdit;
  press: Omit<React.ComponentProps<typeof HoverPressable>, 'style' | 'children'>;
}) {
  const c = useTheme();
  const { emoji, rest } = leadingEmoji(row.name);
  // A part of the deck above it (a tier, Skills). A deck one level down with an emoji of its own (Languages::🐘 ภาษาไทย) is a whole one, just filed there.
  const small = row.depth > 1 || (row.depth === 1 && !emoji);
  const x = deckRowX(row.depth);
  return (
    <HoverPressable
      {...press}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: space.s,
        minHeight: small ? 60 : 68, paddingVertical: small ? space.xs : space.s, paddingRight: SHEET_PAD - space.xs, paddingLeft: x,
        // Opaque, as the row slides over its swipe action.
        backgroundColor: pressed || picked ? c.fill : c.bg,
      })}
    >
      {first ? null : <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: x, right: SHEET_PAD, height: hairline, backgroundColor: c.border }} />}
      {edit ? <DeleteDot name={row.name} onDelete={edit.onDelete} /> : null}
      <DeckPile emoji={emoji} name={rest} waiting={edit ? 0 : row.due + row.fresh} small={small} working={working} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={{ ...(small ? type.headline : type.deckName), color: c.text }}>{rest}</Text>
        {edit ? null : (
          <>
            {[line, gateLine].map((l) => (l ? <Text key={l.text} style={{ ...type.footnote, color: l.warning ? c.warning : c.textSecondary }}>{l.text}</Text> : null))}
            {below}
          </>
        )}
      </View>
      {edit ? <DragHandle name={row.name} onHandle={edit.onHandle} onStep={edit.onStep} /> : (
        <>
          {/* Due, then new: the owner's pick (25 December 2026). */}
          <DeckCount value={row.due} color={c.countDue} small={small} />
          {/* A maintained language keeps the column empty, so its due count stays under the others'. */}
          {dueOnly ? <View style={{ minWidth: COUNT_COLUMN }} /> : <DeckCount value={row.fresh} color={c.countNew} small={small} />}
          {disclosure}
        </>
      )}
    </HoverPressable>
  );
}
