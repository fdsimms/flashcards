import React from 'react';
import type { TextStyle } from 'react-native';
import type { Segment } from '../core/highlight';
import type { GlossLanguage } from '../reader/api';
import { wordsNotInDeck } from '../reader/cardGlosses';
import { CardSentence } from './CardSentence';
import { useSentenceGloss } from './useSentenceGloss';

/**
 * A practice sentence, once its answer shows, with its words to tap as a card's example sentence
 * has (CardSentence): meaning, Play and Add to deck, with blue dots under the words not in the
 * deck. `segments` spell the sentence, the marked ones drawn in `markStyle`; `children` is the
 * plain text shown until the words are known.
 */
export function TapSentence({ language, segments, english, style, markStyle, center, children }: {
  language: GlossLanguage;
  segments: Segment[];
  english: string;
  style: TextStyle;
  markStyle?: TextStyle;
  center?: boolean;
  children: React.ReactElement;
}) {
  const gloss = useSentenceGloss(language, segments.map((s) => s.text).join(''), english);
  if (!gloss) return children;
  return <CardSentence gloss={gloss} segments={segments} style={style} markStyle={markStyle} center={center} newWords={wordsNotInDeck(gloss.words)} />;
}
