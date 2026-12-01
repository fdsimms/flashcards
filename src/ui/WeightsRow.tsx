import React from 'react';
import { Text, View } from 'react-native';
import { weightsText } from '../core/fsrsFit';
import { Divider } from './kit';
import { space, type, useTheme } from './theme';

/** A date as the FSRS sheets write it: "Dec 1, 2026". */
export const dateLabel = (d: Date) => d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

/** A row in a `Group` with a set of FSRS weights written out under its label, as Anki's deck options show them. */
export function WeightsRow({ label, weights, first }: { label: string; weights: number[]; first?: boolean }) {
  const c = useTheme();
  return (
    <View accessible style={{ paddingVertical: space.m, paddingHorizontal: space.l, gap: space.xs }}>
      {first ? null : <Divider inset={space.l} />}
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{label}</Text>
      <Text selectable style={{ ...type.footnote, color: c.text, fontVariant: ['tabular-nums'] }}>{weightsText(weights)}</Text>
    </View>
  );
}
