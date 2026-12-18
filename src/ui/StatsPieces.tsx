import React from 'react';
import { View } from 'react-native';
import { Figure } from './Figure';
import { Text } from './kit';
import { space, type, useTheme } from './theme';

/**
 * A chart's numbers as figures under it ("26 of 30 / days studied"), two or three to a row, in
 * place of a sentence stringing them together. Each figure is one fact.
 */
export function StatFigures({ figures, columns = 3 }: { figures: { value: string | number; label: string }[]; columns?: 2 | 3 }) {
    const rows: (typeof figures)[] = [];
  for (let i = 0; i < figures.length; i += columns) rows.push(figures.slice(i, i + columns));
  return (
    <View style={{ gap: space.m }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: space.s }}>
          {row.map((f) => <Figure key={f.label} style={{ flex: 1 }} value={f.value} label={f.label} />)}
          {/* A short last row keeps its figures in the columns above it. */}
          {Array.from({ length: columns - row.length }, (_, i) => <View key={`gap${i}`} style={{ flex: 1 }} />)}
        </View>
      ))}
    </View>
  );
}

/** A chart's key: a mark in the series' color and what it stands for (or its count). */
export function Swatch({ color, faded, line, label }: { color: string; faded?: boolean; line?: boolean; label: string }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 }}>
      <View style={{ width: 12, height: line ? 2 : 10, borderRadius: line ? 0 : 3, backgroundColor: color, opacity: faded ? 0.4 : 1 }} />
      <Text style={{ ...type.caption, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{label}</Text>
    </View>
  );
}
