import React from 'react';
import { View } from 'react-native';
import { Button, Text } from '../kit';
import { MIN_TAP, space, type, useTheme } from '../theme';

/** How a word from How it went is added: which were, and what adds one. */
export interface AddingWords {
  /** Words already put in the queue (or being put there), and any that failed. */
  added: Record<string, 'adding' | 'added' | 'failed'>;
  /** Whether the deck already has a word (a new card not studied yet), so it isn't offered (`useWordInDeck`). */
  inDeck: (word: string) => boolean;
  /** Null when there's no deck to add to (an older server). */
  onAdd: ((word: { word: string; english: string }) => void) | null;
}

/** A word of How it went with what it means, why it's listed, and Add. */
export function WordRow({ word, english, why, look, lang, ...adding }: AddingWords & { word: string; english: string; why?: string; look: { fontSize: number; lineHeight: number; fontFamily?: string }; lang: string }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: MIN_TAP }}>
      <View style={{ flex: 1, gap: space.xs }}>
        <Text accessibilityLanguage={lang} style={{ ...look, color: c.text }}>{word}</Text>
        <Text style={{ ...type.subhead, color: c.textSecondary }}>{english}</Text>
        {why ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{why}</Text> : null}
      </View>
      <AddWord word={word} english={english} {...adding} />
    </View>
  );
}

/** What Add does, under a list of words with one each. */
export const ADD_NOTE = 'Add has Claude fill in the word. Save it in the note editor.';

/** Add beside a word of How it went, or that it's there already. */
export function AddWord({ word, english, label = 'Add', added, inDeck, onAdd }: AddingWords & { word: string; english: string; label?: string }) {
  const c = useTheme();
  const state = added[word];
  if (!onAdd) return null;
  if (state === 'added') return <Text style={{ ...type.subhead, color: c.countDue }}>Added</Text>;
  if (!state && inDeck(word)) return <Text style={{ ...type.footnote, color: c.textSecondary }}>In your deck</Text>;
  return (
    <Button variant="secondary" label={state === 'failed' ? 'Try again' : label} accessibilityLabel={`Add ${word} to your deck`} busy={state === 'adding'} onPress={() => onAdd({ word, english })} style={{ minHeight: MIN_TAP, paddingVertical: space.xs }} />
  );
}
