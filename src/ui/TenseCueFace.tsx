import React from 'react';
import { View } from 'react-native';
import { LANGUAGES } from '../reader/languages';
import type { Language } from '../reader/api';
import { cueWho, type TenseCue } from '../tools/tenseCue';
import { Text } from './kit';
import { space, type, useTheme } from './theme';

/**
 * A conjugation question: the English to say over the blank and what comes before it, then the verb, its meaning and what
 * else to type. With the note's own example sentence (drawn below by TenseFace), the sentence holds the blank, so only the
 * verb and who is speaking show here.
 */
export function TenseCueFace({ cue, language, entry, meaning, sentence, ink, filled }: { cue: TenseCue; language: Language; entry: string; meaning: string; sentence: boolean; /** The blank's color, its form's (`formInks`). */ ink?: string; /** The answer, in the blank's place once it's been typed. */ filled?: string }) {
  const c = useTheme();
  const speech = LANGUAGES[language].speech;
  const headline = { ...type.largeTitle, fontSize: 30, color: c.text, textAlign: 'center' as const };
  const who = !sentence ? cueWho(cue) : cue.who ? `${cue.who} (${cue.whoEnglish})` : undefined;
  return (
    <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: space.s }}>
      {!sentence && cue.english ? <Text selectable style={headline}>{cue.english}</Text> : null}
      {sentence ? null : (
        <Text accessibilityLanguage={speech} accessibilityLabel={[cue.before, filled ?? 'blank'].filter(Boolean).join(filled ? ' ' : ', ')} style={headline}>
          {cue.before ? `${cue.before} ` : ''}<Text style={{ color: ink ?? c.textTertiary, ...(filled ? { textDecorationLine: 'underline' } : null) }}>{filled ?? '______'}</Text>
        </Text>
      )}
      {who ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{who}</Text> : null}
      <Text selectable accessibilityLanguage={speech} style={{ ...type.title, color: c.textBody, textAlign: 'center', marginTop: space.s }}>{entry}</Text>
      {meaning && !sentence ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{meaning}</Text> : null}
      {cue.note ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{cue.note}</Text> : null}
    </View>
  );
}
