import React from 'react';
import { ScrollView, View } from 'react-native';
import type { ExplanationRun, ExplanationTable as Table } from '../core/grammar';
import { Text } from './kit';
import { hairline, radius, space, type, useTheme } from './theme';
import { atThaiSize } from '../core/script';
import { useThaiTextSize } from './useThaiTextSize';

/**
 * A table in a grammar explanation (a verb's endings by person): a header row, then rows with every other one
 * shaded. A word in the language's own marks (`parl**ais**`) is gold and bold, so an ending stands out from its
 * stem. A table wider than the screen scrolls sideways inside its box, never squeezing a word onto two lines.
 * Rows are laid out one by one, so every cell also holds its whole column, unseen and with no height: that makes a
 * column one width in every row. (Laid out by columns, VoiceOver would read down a column rather than along a row.)
 */
export function ExplanationTable({ table, speech }: { table: Table; speech: string }) {
  const c = useTheme();
  const thaiSize = useThaiTextSize();
  const font = (runs: ExplanationRun[], head: boolean) => ({ ...atThaiSize(head ? type.footnote : type.callout, runs.map((r) => r.text).join(''), head ? 'normal' : thaiSize), fontWeight: head ? '600' as const : '400' as const });
  const words = (runs: ExplanationRun[]) => runs.map((run, i) => (run.language ? <Text key={i} style={{ color: c.accentInk, fontWeight: '700' }}>{run.text}</Text> : run.text));
  const columns = table.head.map((head, i) => (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: 0, overflow: 'hidden' }}>
      {[head, ...table.rows.map((row) => row[i] ?? [])].map((runs, r) => <Text key={r} style={{ ...font(runs, r === 0), paddingHorizontal: space.s }}>{words(runs)}</Text>)}
    </View>
  ));
  const cell = (runs: ExplanationRun[], key: number, head: boolean, first: boolean) => (
    <View key={key} style={{ minWidth: first ? 84 : 92 }}>
      <Text accessibilityLanguage={head || first ? undefined : speech} style={{ ...font(runs, head), paddingHorizontal: space.s, paddingVertical: space.s + 2, color: head || first ? c.textSecondary : c.text }}>
        {words(runs)}
      </Text>
      {columns[key]}
    </View>
  );
  return (
    <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: hairline, borderRadius: radius.m, overflow: 'hidden' }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ flexGrow: 1 }}>
          <View style={{ flexDirection: 'row', borderBottomColor: c.border, borderBottomWidth: hairline }}>
            {table.head.map((runs, i) => cell(runs, i, true, i === 0))}
          </View>
          {table.rows.map((row, r) => (
            <View key={r} style={{ flexDirection: 'row', backgroundColor: r % 2 === 1 ? c.fill : undefined }}>
              {row.map((runs, i) => cell(runs, i, false, i === 0))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
