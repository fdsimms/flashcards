import React from 'react';
import { View } from 'react-native';
import { pileLayers } from '../core/cardPile';
import { leadingEmoji } from '../core/deckBadge';
import type { ShownRow } from './DeckList';
import { rowIndent } from './deckLayout';
import { Group, Text } from './kit';
import { HoverPressable } from './hover';
import { RollingNumber } from './motion';
import { hairline, pileEdges, radius, smooth, space, type, useTheme } from './theme';
import { SHEET_PAD } from './TodaySheet';

/** Decks that belong together: a boxed `Group`, or on the sheet just the rows, which lie on the paper itself. */
export function DeckGroup({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  return c.cards ? <View>{children}</View> : <Group>{children}</Group>;
}

/** The least the due counts' column is wide, so they line up under one another. */
export const DUE_COLUMN = 44;

const PILE = { width: 40, height: 46 };
const SMALL_PILE = { width: 32, height: 37 };
/** How far each card under a deck's pile sticks out, to the right and below. */
const OUT = { right: 2, below: 3 };
/** The room for the thickest pile's edges, so every deck's name starts at the same place. */
const EDGES = 4;

/** A deck as a pile of cards with its emoji (or its first letter) on top, thicker the more is waiting in it. */
function DeckPile({ emoji, name, waiting, small }: { emoji: string | null; name: string; waiting: number; small: boolean }) {
  const c = useTheme();
  const size = small ? SMALL_PILE : PILE;
  return (
    <View style={{ paddingRight: EDGES * OUT.right, paddingBottom: EDGES * OUT.below }}>
      <View style={{ ...size, borderRadius: radius.s, ...smooth, borderWidth: 1, borderColor: c.cards?.edge, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', ...(c.cards ? pileEdges(c.cards, pileLayers(waiting), OUT.right, OUT.below) : null) }}>
        {/* Not scaled with the text size: it's the deck's mark, and a fixed card has to hold it. */}
        <Text allowFontScaling={false} style={{ fontSize: small ? 17 : 22, ...(emoji ? null : { fontWeight: '700', color: c.textSecondary }) }}>{emoji ?? [...name][0]?.toUpperCase() ?? ''}</Text>
      </View>
    </View>
  );
}

/**
 * A deck's row on Today's sheet (`DeckRowView` draws this one there): its pile, its name, how many are new
 * and, largest, how many are due. What it does, says aloud and offers is `DeckRowView`'s.
 */
export function DeckCardRow({ row, first, dueOnly, line, below, gateLine, disclosure, press }: {
  row: ShownRow;
  first: boolean;
  dueOnly: boolean;
  /** The line under the name (WaniKani's level), and the progress gate's: a warning in its color. */
  line?: { text: string; warning?: boolean };
  gateLine?: { text: string; warning?: boolean };
  below?: React.ReactNode;
  /** The column that holds the show/hide button. */
  disclosure: React.ReactNode;
  press: Omit<React.ComponentProps<typeof HoverPressable>, 'style' | 'children'>;
}) {
  const c = useTheme();
  const { emoji, rest } = leadingEmoji(row.name);
  const small = row.depth > 1;
  const indent = rowIndent(row.depth);
  return (
    <HoverPressable
      {...press}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: space.s,
        minHeight: 68, paddingVertical: space.s, paddingRight: SHEET_PAD - space.xs, paddingLeft: SHEET_PAD + indent,
        // Opaque, as the row slides over its swipe action.
        backgroundColor: pressed ? c.fill : c.bg,
      })}
    >
      {first ? null : <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: SHEET_PAD + indent, right: SHEET_PAD, height: hairline, backgroundColor: c.border }} />}
      <DeckPile emoji={emoji} name={rest} waiting={row.due + row.fresh} small={small} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={{ ...(small ? type.headline : type.deckName), color: c.text }}>{rest}</Text>
        {[line, gateLine].map((l) => (l ? <Text key={l.text} style={{ ...type.footnote, color: l.warning ? c.warning : c.textSecondary }}>{l.text}</Text> : null))}
        {below}
      </View>
      {!dueOnly && row.fresh ? (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3 }}>
          <RollingNumber value={row.fresh} style={{ ...type.subhead, fontWeight: '700', color: c.countNew, fontVariant: ['tabular-nums'] }} />
          <Text style={{ ...type.subhead, fontWeight: '700', color: c.countNew }}>new</Text>
        </View>
      ) : null}
      <View style={{ minWidth: DUE_COLUMN, alignItems: 'flex-end' }}>
        <RollingNumber value={row.due} style={{ ...(small ? type.sheetTitle : type.deckCount), color: row.due ? c.text : c.textDim, fontVariant: ['tabular-nums'] }} />
      </View>
      {disclosure}
    </HoverPressable>
  );
}
