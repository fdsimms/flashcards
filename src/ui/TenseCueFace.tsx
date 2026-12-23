import React from 'react';
import { View } from 'react-native';
import { LANGUAGES } from '../reader/languages';
import type { Language } from '../reader/api';
import type { TenseCue } from '../tools/tenseCue';
import { Text } from './kit';
import { space, type, useTheme } from './theme';

/**
 * A conjugation question asked of a person: the English to say over the person and a blank, then the verb and its meaning.
 * With the note's own example sentence (drawn below by TenseFace), the sentence holds the blank, so only the verb and
 * who is speaking show here.
 */
export function TenseCueFace({ cue, language, entry, meaning, sentence }: { cue: TenseCue; language: Language; entry: string; meaning: string; sentence: boolean }) {
  const c = useTheme();
  const speech = LANGUAGES[language].speech;
  const headline = { ...type.largeTitle, fontSize: 30, color: c.text, textAlign: 'center' as const };
  return (
    <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: space.s }}>
      {!sentence && cue.english ? <Text selectable style={headline}>{cue.english}</Text> : null}
      {sentence ? null : (
        <Text accessibilityLanguage={speech} accessibilityLabel={`${cue.who}, blank`} style={headline}>
          {`${cue.who} `}<Text style={{ color: c.textTertiary }}>______</Text>
        </Text>
      )}
      {sentence || !cue.english ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{sentence ? `${cue.who} (${cue.whoEnglish})` : cue.whoEnglish}</Text> : null}
      <Text selectable accessibilityLanguage={speech} style={{ ...type.title, color: c.textBody, textAlign: 'center', marginTop: space.s }}>{entry}</Text>
      {meaning && !sentence ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{meaning}</Text> : null}
    </View>
  );
}
