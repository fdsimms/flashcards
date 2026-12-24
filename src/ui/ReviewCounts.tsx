import React from 'react';
import { View } from 'react-native';
import { ProgressBar, Text } from './kit';
import { radius, smooth, space, type, useTheme } from './theme';

/** One count: its number on a small card, its name beside it, underlined when the card on screen is one of them (as in Anki). */
export function CountCard({ value, label, color, current = false }: { value: number; label: string; color: string; current?: boolean }) {
  const c = useTheme();
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 }}>
      <View
        style={{
          minWidth: 26, minHeight: 26, paddingHorizontal: space.xs + 1, borderRadius: radius.s - 1, ...smooth, alignItems: 'center', justifyContent: 'center',
          backgroundColor: c.surface, boxShadow: c.cards ? [{ offsetX: 2, offsetY: 3, blurRadius: 0, color: c.cards.back }] : undefined,
        }}
      >
        <Text style={{ ...type.subhead, fontWeight: '700', color: value ? color : c.textDim, fontVariant: ['tabular-nums'] }}>{value}</Text>
      </View>
      <Text style={{ ...type.subhead, fontWeight: '600', color: value ? c.text : c.textDim, textDecorationLine: current ? 'underline' : 'none' }}>{label}</Text>
    </View>
  );
}

/** The row above the card being studied: its counts, and beside them how far through the session this is. */
export function CountsRow({ progress, children }: { progress: number; children?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.l, rowGap: space.s, paddingHorizontal: space.l + space.xs, paddingTop: space.xs }}>
      {children}
      <ProgressBar value={progress} style={{ flexGrow: 1, flexBasis: 48 }} />
    </View>
  );
}

/**
 * The row above Review's card: what's left, the answer timer when the deck's preset has one, and how far
 * through the session this is. `counts` is left out with Anki's "Show remaining card count" off; the
 * progress bar stays, and moves to a line of its own when larger text leaves it no room.
 */
export function ReviewCounts({ counts, current, timer, progress }: {
  counts?: { due: number; again: number; fresh: number };
  /** Which count the card on screen is in. */
  current: 'due' | 'again' | 'new' | undefined;
  timer?: React.ReactNode;
  progress: number;
}) {
  const c = useTheme();
  return (
    <CountsRow progress={progress}>
      {counts ? (
        <>
          <CountCard value={counts.due} label="due" color={c.countDue} current={current === 'due'} />
          <CountCard value={counts.again} label="again" color={c.countLearn} current={current === 'again'} />
          <CountCard value={counts.fresh} label="new" color={c.countNew} current={current === 'new'} />
        </>
      ) : null}
      {timer}
    </CountsRow>
  );
}
