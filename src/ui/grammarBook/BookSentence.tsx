import React from 'react';
import { View, type TextStyle } from 'react-native';
import { romanLanguage } from '../../core/script';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { cutStressed, shownStress } from '../../tools/russian/stress';
import { Text } from '../kit';
import { RomanOnly } from '../Romanization';
import { TapSentence } from '../TapSentence';
import { type, useTheme } from '../theme';

/** A line in the language with its English, its words to tap once Read & Listen has them. `marked` is the part it's there to show. `roman` waits for the screen's Romanization button. */
export function BookSentence({ language, before = '', marked = '', after = '', english, roman }: { language: Language; before?: string; marked?: string; after?: string; english: string; roman?: string }) {
  const c = useTheme();
  const style: TextStyle = { ...type.deckName, color: c.text };
  const markStyle: TextStyle = { color: c.accentInk };
  const segments = [{ text: before, marked: false }, { text: marked, marked: true }, { text: after, marked: false }].filter((s) => s.text);
  const shown = shownStress(language, segments.map((s) => s.text).join(''));
  const drawn = cutStressed(shown, segments.map((s) => s.text));
  return (
    <View style={{ gap: 2 }}>
      <TapSentence language={language} segments={segments} english={english} style={style} markStyle={markStyle} shown={shown}>
        <Text selectable accessibilityLanguage={LANGUAGES[language].speech} style={style}>
          {segments.map((s, i) => (s.marked ? <Text key={i} style={markStyle}>{drawn[i]}</Text> : drawn[i]))}
        </Text>
      </TapSentence>
      {roman ? <RomanOnly><Text selectable accessibilityLanguage={romanLanguage(roman, LANGUAGES[language].speech)} style={{ ...type.subhead, color: c.textBody }}>{roman}</Text></RomanOnly> : null}
      {english ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{english}</Text> : null}
    </View>
  );
}
