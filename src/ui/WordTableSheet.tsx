import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { NOTE_GONE } from '../core/failure';
import { PARADIGM_TITLES } from '../core/paradigm';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import type { Paradigm } from '../tools/paradigm';
import { Help, PageTitle, Screen, SectionTitle, Text } from './kit';
import { sheetClose } from './sheetClose';
import { SHEET_PAD } from './TableSheet';
import { hairline, readable, space, type, useTheme } from './theme';

/** A word's conjugation or declension table (the `word-table` sheet, from a card's Grammar box). */
export function WordTableSheet({ language, table }: { language: Language; /** Undefined while the note is read, null with no table to show. */ table?: Paradigm | null }) {
  const c = useTheme();
  const router = useRouter();
  const speech = LANGUAGES[language].speech;
  const irregular = table?.sections.some((s) => s.rows.some((r) => r.cells.some((x) => x.irregular)));
  return (
    <Screen title={table ? PARADIGM_TITLES[table.kind] : ''} largeTitle={false} toolbar={sheetClose(() => router.back())}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: SHEET_PAD, paddingVertical: space.l, gap: space.l }}>
        {table === null ? <Help>{NOTE_GONE}</Help> : null}
        {table ? (
          <>
            <View style={{ gap: space.xs }}>
              <PageTitle>{table.entry}</PageTitle>
              {table.meaning ? <Help>{table.meaning}</Help> : null}
            </View>
            {table.sections.map((section, s) => (
              <View key={section.title ?? s}>
                {section.title ? <SectionTitle>{section.title}</SectionTitle> : null}
                {section.columns.length ? (
                  <View style={{ flexDirection: 'row', gap: space.s }}>
                    <View style={{ flex: 1 }} />
                    {section.columns.map((name) => <View key={name} style={{ flex: 1 }}><SectionTitle>{name}</SectionTitle></View>)}
                  </View>
                ) : null}
                {section.rows.map((row) => (
                  <View
                    key={row.name}
                    accessible
                    accessibilityLabel={[row.name, ...row.cells.map((x, i) => [section.columns[i], x.text, x.irregular ? 'irregular' : ''].filter(Boolean).join(' '))].join(', ')}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingVertical: space.s, borderTopWidth: hairline, borderTopColor: c.border }}
                  >
                    <Text style={{ ...type.subhead, color: c.textSecondary, flex: 1 }}>{row.name}</Text>
                    {row.cells.map((x, i) => (
                      <Text key={i} selectable accessibilityLanguage={speech} style={{ ...type.headline, color: x.irregular ? c.accentInk : c.text, flex: 1 }}>{x.text}</Text>
                    ))}
                  </View>
                ))}
              </View>
            ))}
            {irregular ? <Text style={{ ...type.footnote, color: c.textSecondary }}><Text style={{ ...type.footnote, color: c.accentInk, fontWeight: '600' }}>Colored</Text>: irregular forms</Text> : null}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
