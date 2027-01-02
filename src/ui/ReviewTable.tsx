import React, { createContext, useContext } from 'react';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import type { TableKind } from '../core/tableKind';
import { useTheme } from './theme';

const FADE_MS = 220;

/** The kind of card Review's table is drawn for, for what has to match the table's color (`useTableColor`). */
export const TableKindContext = createContext<TableKind | undefined>(undefined);

/**
 * The color behind Review's footer: a kind's own table, or the usual one. Anything there that paints the background's color (a fade, an
 * icon's cutout) takes this, never `c.bg`, which shows as a dark patch on the blue, indigo and gray tables.
 */
export function useTableColor(): string {
  const c = useTheme();
  const kind = useContext(TableKindContext);
  return kind ? { preview: c.previewTable, practice: c.practiceTable, new: c.newTable }[kind] : c.bg;
}

/**
 * The table behind a card in Review that isn't a word review (`tableKind`): gray when the answer won't count, indigo for
 * a skill card, blue for a new one. The card keeps its own color, which in a mixed deck says its language (the owner's
 * choice from a mock, 28 December 2026, over an indigo card, a "Practice" band or squared paper). Put it first in the
 * screen's box, behind everything; it fades as the cards change.
 */
export function ReviewTable() {
  const kind = useContext(TableKindContext);
  const color = useTableColor();
  if (!kind) return null;
  return (
    // Keyed by kind, so one color fades into the next.
    <Animated.View
      key={kind}
      entering={FadeIn.duration(FADE_MS)}
      exiting={FadeOut.duration(FADE_MS)}
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: color }}
    />
  );
}
