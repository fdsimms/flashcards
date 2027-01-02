import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { LANGUAGES } from '../reader/languages';
import { COUNTED, thaiNumber, type CountWord } from '../reader/picture/counted';
import { standsFor, WHY_ROWS } from '../reader/picture/lesson';
import { useApp } from './AppContext';
import { Screen, Text } from './kit';
import { PlayDot } from './PlayCircle';
import { sheetClose } from './sheetClose';
import { SHEET_PAD } from './TableSheet';
import { hairline, readable, space, type, useTheme } from './theme';
import { CountSlips } from './tools/CountSlips';
import { FootButton } from './tools/PracticeCard';
import { useRecordedVoice } from './useRecordedVoice';
import { useSoundingButton } from './useSoundingButton';

/** Why a counting word is needed and what the others count, in English (the `lesson-why` sheet), for a learner who has just been told `word`. */
export function LessonWhy({ word }: { word: CountWord }) {
  const c = useTheme();
  const router = useRouter();
  const body = { ...type.body, color: c.text } as const;
  return (
    <Screen title={`Why ${word}?`} largeTitle={false} toolbar={sheetClose(() => router.back())} footer={<FootButton label="Back to the lesson" onPress={() => router.back()} />}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: SHEET_PAD, paddingVertical: space.l, gap: space.l }}>
        <Text style={body}>To count things in Thai, you need an extra word after the number, called a classifier. English does this in “two glasses of milk”. Thai does it for everything.</Text>
        <CountSlips slips={[{ word: COUNTED[standsFor(word)].thing, under: 'noun' }, { word: thaiNumber(2), under: 'number' }, { word, under: 'classifier', marked: true }]} />
        <View>
          {WHY_ROWS.map((row, i) => <Row key={row.word} {...row} first={!i} told={row.word === word} />)}
        </View>
      </ScrollView>
    </Screen>
  );
}

function Row({ word, counts, example, english, first, told }: (typeof WHY_ROWS)[number] & { first: boolean; told: boolean }) {
  const c = useTheme();
  const { say } = useRecordedVoice(useApp().repo);
  const { playing, loading, tap } = useSoundingButton();
  const thai = { ...type.title, color: c.text } as const;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, borderTopWidth: first ? 0 : hairline, borderTopColor: c.border }}>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.m }}>
          <Text accessibilityLanguage="th-TH" style={{ ...thai, fontWeight: '700', minWidth: 48 }}>{word}</Text>
          <Text style={{ ...type.body, fontWeight: told ? '600' : '400', color: c.text, flexShrink: 1 }}>{counts}</Text>
        </View>
        <Text accessibilityLanguage="th-TH" style={{ ...thai, fontSize: type.body.fontSize, lineHeight: 28 }}>{example}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{english}</Text>
      </View>
      <PlayDot label={`Play ${example}`} playing={playing} loading={loading} onPress={() => tap(() => say(example, LANGUAGES.th.speech, { keep: true }))} />
    </View>
  );
}
