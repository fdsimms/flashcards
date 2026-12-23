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
 */
export function ExplanationTable({ table, speech }: { table: Table; speech: string }) {
  const c = useTheme();
  const thaiSize = useThaiTextSize();
  const cell = (runs: ExplanationRun[], key: number, head: boolean, first: boolean) => (
    <Text
      key={key}
      accessibilityLanguage={head || first ? undefined : speech}
      style={{ ...atThaiSize(head ? type.footnote : type.callout, runs.map((r) => r.text).join(''), head ? 'normal' : thaiSize), minWidth: first ? 84 : 92, paddingHorizontal: space.s, paddingVertical: space.s + 2, color: head || first ? c.textSecondary : c.text, fontWeight: head ? '600' : '400' }}
    >
      {runs.map((run, i) => (run.language ? <Text key={i} style={{ color: c.accentInk, fontWeight: '700' }}>{run.text}</Text> : run.text))}
    </Text>
  );
  return (
    <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: hairline, borderRadius: radius.m, overflow: 'hidden' }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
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
