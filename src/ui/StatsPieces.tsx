import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { Figure } from './Figure';
import { Block, Unread, useUnread } from './Ghost';
import { Section, Text } from './kit';
import { space, type, useTheme } from './theme';

/** One of Stats' charts or lists on the sheet: its heading, then what's in it. */
export function StatSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <Section title={title}><View style={{ gap: space.m }}>{children}</View></Section>;
}

/** One bar split into its parts, each as long as its `size`: words by how well they're known, answers by the button. All `c.fill` when it's empty. */
export function PartsBar({ parts }: { parts: { size: number; color: string; faded?: boolean }[] }) {
  const c = useTheme();
  if (useUnread()) return <Unread><Block style={{ height: 12, borderRadius: 4 }} /></Unread>;
  const some = parts.filter((p) => p.size > 0);
  return (
    <View style={{ flexDirection: 'row', height: 12, gap: 2, borderRadius: 4, overflow: 'hidden', backgroundColor: some.length ? undefined : c.fill }}>
      {some.map((p, i) => <View key={i} style={{ flex: p.size, minWidth: 2, backgroundColor: p.color, opacity: p.faded ? 0.4 : 1 }} />)}
    </View>
  );
}

/** The narrowest screen three figures fit across, at the text's normal size ("2 h 25 min" is the longest). */
const THREE_FROM = 375;

/**
 * A chart's numbers as figures under it ("26 of 30 / days studied"), two or three to a row, in
 * place of a sentence stringing them together. Each figure is one fact.
 */
export function StatFigures({ figures, columns: most = 3 }: { figures: { value: string | number; label: string }[]; /** At most this many to a row: two on a small phone or in large text. */ columns?: 2 | 3 }) {
  const { width, fontScale } = useWindowDimensions();
  const columns = width / fontScale < THREE_FROM ? 2 : most;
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

/** A chart's key: a mark in the series' color and what it stands for (or its count), with `count` before the label in bold. */
export function Swatch({ color, faded, line, count, label }: { color: string; faded?: boolean; line?: boolean; count?: number; label: string }) {
  const c = useTheme();
  const unread = useUnread();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 }}>
      <View style={{ width: 12, height: line ? 2 : 10, borderRadius: line ? 0 : 3, backgroundColor: unread ? c.ghost : color, opacity: faded ? 0.4 : 1 }} />
      <Text style={{ ...type.caption, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{count === undefined ? null : <Text style={{ fontWeight: '600', color: c.text }}>{`${count.toLocaleString()} `}</Text>}{label}</Text>
    </View>
  );
}
