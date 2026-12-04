import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LANGUAGES } from '../reader/languages';
import { TONE_HELP_PAIRS } from '../tools/norwegian/hearing';
import { Card, Help, Screen, Tappable, Text } from './kit';
import { PlayDot } from './PlayCircle';
import { sheetClose } from './sheetClose';
import { readable, space, type, useTheme } from './theme';

/**
 * What Norwegian's two word tones are (the `norwegian-tones` sheet, opened from a card's tone chip, NorwegianToneChip.tsx):
 * each tone's pitch line and an example, then pairs that differ only in tone, each word played by the phone's voice
 * (the pairs are Hearing sounds' own, src/tools/norwegian/hearing.ts, so they're already checked against the tone dictionary).
 */
const SHAPES = {
  1: { path: 'M4 22 C20 22 28 22 40 14 S60 4 72 4', says: 'Starts low on the stressed syllable, then rises.' },
  2: { path: 'M4 5 C16 5 22 5 32 16 S54 22 72 8', says: 'Starts high on the stressed syllable, falls, then rises again.' },
} as const;

function Shape({ tone }: { tone: 1 | 2 }) {
  const c = useTheme();
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width={76} height={28} viewBox="0 0 76 28">
        <Path d={SHAPES[tone].path} stroke={c.accent} strokeWidth={2.6} strokeLinecap="round" fill="none" />
      </Svg>
    </View>
  );
}

export function NorwegianTonesSheet({ onSay }: { onSay: (word: string) => void }) {
  const c = useTheme();
  const router = useRouter();
  const first = TONE_HELP_PAIRS[0]?.words;
  const examples = { 1: first?.find((w) => w.tone === '1'), 2: first?.find((w) => w.tone === '2') };
  return (
    <Screen title="Word tones" largeTitle={false} toolbar={sheetClose(() => router.back())}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: space.m }}>
        <Help>Norwegian words of two or more syllables have one of two pitch patterns on the stressed syllable. Two words can differ only in their tone.</Help>
        {([1, 2] as const).map((tone) => (
          <Card key={tone} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ ...type.headline, color: c.text }}>{`Tone ${tone}`}</Text>
              <Text style={{ ...type.subhead, color: c.textSecondary, lineHeight: 21 }}>{SHAPES[tone].says}</Text>
              {examples[tone] ? <Text style={{ ...type.subhead, color: c.textBody }} accessibilityLanguage={LANGUAGES.nb.speech}>{`${examples[tone]!.word} (${examples[tone]!.meaning})`}</Text> : null}
            </View>
            <Shape tone={tone} />
          </Card>
        ))}
        <Text accessibilityRole="header" style={{ ...type.overline, color: c.accent, paddingTop: space.s }}>Hear the difference</Text>
        <Card style={{ paddingVertical: space.xs, gap: 0 }}>
          {TONE_HELP_PAIRS.flatMap((set) => set.words).map((w, i) => (
            <Tappable
              key={w.word}
              onPress={() => onSay(w.word)}
              accessibilityRole="button"
              accessibilityLabel={`${w.word}, ${w.meaning}, tone ${w.tone}. Play`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.border }}
            >
              <PlayDot />
              <View style={{ flex: 1 }}>
                <Text style={{ ...type.headline, color: c.text }} accessibilityLanguage={LANGUAGES.nb.speech}>{w.word}</Text>
                <Text style={{ ...type.subhead, color: c.textSecondary }}>{w.meaning}</Text>
              </View>
              <Text style={{ ...type.subhead, color: c.textSecondary }}>{`Tone ${w.tone}`}</Text>
            </Tappable>
          ))}
        </Card>
        <Help>One-syllable words always use tone 1. "Tone 1 or 2" means the word can be said either way, and the meaning changes with the tone. A small ¹ or ² after a word shows which tone it uses.</Help>
      </ScrollView>
    </Screen>
  );
}
