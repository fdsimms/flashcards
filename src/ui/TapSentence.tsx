import React from 'react';
import type { TextStyle } from 'react-native';
import type { Segment } from '../core/highlight';
import type { GlossLanguage, Word } from '../reader/api';
import { wordsNotInDeck } from '../reader/cardGlosses';
import type { SaidAt } from '../reader/phraseSource';
import { AskSentence, usePhraseHost } from './AskSentence';
import { CardSentence } from './CardSentence';
import { useSentenceGloss } from './useSentenceGloss';

/**
 * A practice sentence, once its answer shows, with its words to tap as a card's example sentence
 * has (CardSentence): meaning, Play and Add to deck, with blue dots under the words not in the
 * deck. `segments` spell the sentence, the marked ones drawn in `markStyle`; `children` is the
 * plain text shown until the words are known. With `said` on a finished conversation's screen, holding
 * a word and dragging picks a phrase to ask Claude about (AskSentence.tsx).
 */
export function TapSentence({ language, segments, english, style, markStyle, guessStyle, center, words, said, shown, children }: {
  language: GlossLanguage;
  segments: Segment[];
  english: string;
  style: TextStyle;
  markStyle?: TextStyle;
  /** How a marked word is drawn where the phone probably misheard it. */
  guessStyle?: TextStyle;
  center?: boolean;
  /** The sentence's words, when they came with it (useSentenceGloss). */
  words?: Word[];
  /** Which line of the conversation it is. */
  said?: SaidAt;
  /** The sentence as it's drawn, where that isn't how it's said: Russian with its stress marked (`children` draws it so too). */
  shown?: string;
  children: React.ReactElement;
}) {
  const gloss = useSentenceGloss(language, segments.map((s) => s.text).join(''), english, words);
  const host = usePhraseHost();
  if (!gloss) return children;
  const drawn = { gloss, segments, style, markStyle, guessStyle, center, shown, newWords: wordsNotInDeck(gloss.words) };
  return host && said ? <AskSentence host={host} said={said} {...drawn} /> : <CardSentence {...drawn} />;
}
