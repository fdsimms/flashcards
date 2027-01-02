import React from 'react';
import type { Language, SituationTurn } from '../../reader/api';
import { Text } from '../kit';
import { TapSentence } from '../TapSentence';
import { useTheme } from '../theme';
import type { TextLook } from './SituationLineResult';

/**
 * A line of theirs in a Situation as words to tap, while it goes on and after: each opens its meaning, how it's said and
 * Add to deck, as a card's example sentence does (TapSentence). The words come with the line. `index` is its place in a
 * finished conversation, where a phrase in it can be picked too (AskSentence.tsx).
 */
export function TheirWords({ turn, language, look, lang, index }: { turn: SituationTurn; language: Language; look: TextLook; lang: string; index?: number }) {
  const c = useTheme();
  const style = { ...look, color: c.text };
  const spelled = turn.words.map((w) => w.text).join('') || turn.line;
  return (
    <TapSentence said={index === undefined ? undefined : { index, correction: false }} words={turn.words} language={language} english={turn.english} style={style} segments={[{ text: spelled, marked: false }]}>
      <Text accessibilityLanguage={lang} style={style}>{turn.line}</Text>
    </TapSentence>
  );
}
