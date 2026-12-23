import React from 'react';
import { View } from 'react-native';
import { stemLength, type Table } from '../tools/conjugationTables';
import { SectionTitle, Text } from './kit';
import { hairline, space, type, useTheme } from './theme';

/** The width of a table's column of persons, shared with the fields under it (ConjugationPractice.tsx). */
export const PERSON_WIDTH = 92;

/** The verb shown whole: a row per person, what changes from form to form in the accent color. */
export function ConjugationTable({ table }: { table: Table }) {
  const c = useTheme();
  const { example, shape } = table;
  const stem = stemLength(example);
  return (
    <View>
      <Text style={{ ...type.title, color: c.text }}>{example.entry}</Text>
      {example.meaning ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{example.meaning}</Text> : null}
      <ColumnHeads columns={shape.columns} />
      {shape.rows.map((row) => (
        <View key={row.person} style={{ flexDirection: 'row', gap: space.s, paddingVertical: space.s, borderTopWidth: hairline, borderTopColor: c.border }}>
          <Text style={{ ...type.subhead, color: c.textSecondary, width: PERSON_WIDTH }}>{row.person}</Text>
          {row.labels.map((label) => {
            const form = example.cells[label][0];
            return (
              <Text key={label} selectable style={{ ...type.headline, color: c.text, flex: 1 }}>
                {form.slice(0, stem)}<Text style={{ color: c.accentInk }}>{form.slice(stem)}</Text>
              </Text>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** "Man" and "Woman" over a table's two columns; nothing over one. */
export function ColumnHeads({ columns }: { columns: readonly string[] }) {
  if (!columns.length) return null;
  return (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      <View style={{ width: PERSON_WIDTH }} />
      {columns.map((name) => <View key={name} style={{ flex: 1 }}><SectionTitle>{name}</SectionTitle></View>)}
    </View>
  );
}
