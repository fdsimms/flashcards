import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { LANGUAGES } from '../reader/languages';
import type { Language } from '../reader/api';
import type { WordFormTable } from '../tools/wordForms';
import { Help, PageTitle, Screen, SectionTitle, Text } from './kit';
import { sheetClose } from './sheetClose';
import { SHEET_PAD } from './TableSheet';
import { hairline, radius, readable, smooth, space, type, useTheme } from './theme';

/** A missed word's forms (the `word-forms` sheet, from Show forms on a form card): see `wordFormTable`. */
export function WordFormsSheet({ language, table }: { language: Language; /** Undefined while the note is read. */ table?: WordFormTable }) {
  const c = useTheme();
  const router = useRouter();
  const speech = LANGUAGES[language].speech;
  const typed = table?.rows.some((r) => r.cells.some((x) => x.typed));
  // Both marks keep the border's width in every cell, so nothing shifts between them.
  const marks = (asked: boolean, wasTyped: boolean) => ({ backgroundColor: asked ? c.accentFill : 'transparent', borderWidth: 2, borderColor: wasTyped ? c.danger : 'transparent', borderRadius: radius.s, ...smooth, paddingHorizontal: space.s, paddingVertical: space.xs });
  return (
    <Screen title="Forms" largeTitle={false} toolbar={sheetClose(() => router.back())}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: SHEET_PAD, paddingVertical: space.l, gap: space.m }}>
        {table ? (
          <>
            <View style={{ gap: space.xs }}>
              <PageTitle>{table.entry}</PageTitle>
              {table.meaning ? <Help>{table.meaning}</Help> : null}
              {table.title ? <SectionTitle>{table.title}</SectionTitle> : null}
            </View>
            <View>
              {table.columns.length ? (
                <View style={{ flexDirection: 'row', gap: space.s }}>
                  <View style={{ flex: 1 }} />
                  {table.columns.map((name) => <View key={name} style={{ flex: 1, paddingHorizontal: space.s }}><SectionTitle>{name}</SectionTitle></View>)}
                </View>
              ) : null}
              {table.rows.map((row) => (
                <View
                  key={row.name}
                  accessible
                  accessibilityLabel={[row.name, ...row.cells.map((x, i) => [table.columns[i], x.text, x.asked ? 'asked' : '', x.typed ? 'what you typed' : ''].filter(Boolean).join(' '))].join(', ')}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingVertical: space.xs, borderTopWidth: hairline, borderTopColor: c.border }}
                >
                  <Text style={{ ...type.subhead, color: c.textSecondary, flex: 1 }}>{row.name}</Text>
                  {row.cells.map((x, i) => (
                    <View key={i} style={{ flex: 1, ...marks(x.asked, x.typed) }}>
                      <Text selectable accessibilityLanguage={speech} style={{ ...type.headline, color: x.asked ? c.accentInk : c.text }}>{x.text}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              <View style={marks(true, false)}><Text style={{ ...type.footnote, color: c.accentInk }}>Asked</Text></View>
              {typed ? <View style={marks(false, true)}><Text style={{ ...type.footnote, color: c.text }}>What you typed</Text></View> : null}
            </View>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
