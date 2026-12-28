import React from 'react';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useTheme } from './theme';

const FADE_MS = 220;

/**
 * The table behind a skill card in Review: indigo, so practice is told from a word card before either is read
 * (the owner's choice from a mock, 28 December 2026, over an indigo card, a "Practice" band or squared paper:
 * the card's own color says its language). Put it first in the screen's box, behind everything; it fades as
 * the cards change.
 */
export function PracticeTable() {
  const c = useTheme();
  return (
    <Animated.View
      entering={FadeIn.duration(FADE_MS)}
      exiting={FadeOut.duration(FADE_MS)}
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: c.practiceTable }}
    />
  );
}
