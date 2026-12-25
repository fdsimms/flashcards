import React from 'react';
import { Animated, View } from 'react-native';
import { ghostWords, nothing } from '../core/ghost';
import { usePulse } from './Ghost';
import { Group, NavRow } from './kit';
import { radius, space, useTheme, smooth } from './theme';

/**
 * Wraps placeholders so they pulse gently while content loads (still, with Reduce Motion), and
 * hides them from VoiceOver as decoration: the screen says it's loading some other way.
 */
export function Pulse({ children }: { children: React.ReactNode }) {
  const pulse = usePulse();
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ gap: space.m, opacity: pulse }}
    >
      {children}
    </Animated.View>
  );
}

/** One placeholder block: a line of text, a count, a chip. Width is a percentage or points. */
export function SkeletonBar({ width, height, radiusSize = radius.s }: { width: `${number}%` | number; height: number; radiusSize?: number }) {
  const c = useTheme();
  return <View style={{ width, height, borderRadius: radiusSize, ...smooth, backgroundColor: c.fill }} />;
}

/** How long a list's names are, about: varied, as a real list's are. */
const NAMES = [22, 14, 28, 18, 24, 12, 20, 16];

/**
 * A `Group` of `NavRow`s for a list that's still loading, inside a `Ghost`: `row` is what else its rows have (a detail,
 * a picture, a value), so they are as tall as the ones to come.
 */
export function GhostRows({ count = 8, names = NAMES, language, row }: {
  count?: number;
  names?: readonly number[];
  /** The names' language, for a list of words or texts in it. */
  language?: string;
  row?: (i: number) => Partial<React.ComponentProps<typeof NavRow>>;
}) {
  return (
    <Group>
      {Array.from({ length: count }, (_, i) => <NavRow key={i} first={i === 0} label={ghostWords(names[i % names.length], language)} onPress={nothing} {...row?.(i)} />)}
    </Group>
  );
}
