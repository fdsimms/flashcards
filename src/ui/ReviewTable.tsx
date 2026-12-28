import React from 'react';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import type { TableKind } from '../core/tableKind';
import { useTheme } from './theme';

const FADE_MS = 220;

/**
 * The table behind a card in Review that isn't a word review (`tableKind`): gray when the answer won't count, indigo for
 * a skill card, blue for a new one. The card keeps its own color, which in a mixed deck says its language (the owner's
 * choice from a mock, 28 December 2026, over an indigo card, a "Practice" band or squared paper). Put it first in the
 * screen's box, behind everything; it fades as the cards change.
 */
export function ReviewTable({ kind }: { kind: TableKind | undefined }) {
  const c = useTheme();
  if (!kind) return null;
  const color = { preview: c.previewTable, practice: c.practiceTable, new: c.newTable }[kind];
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
