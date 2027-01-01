import React from 'react';
import { View } from 'react-native';
import type { Word } from '../../reader/api';
import { wrapGroups } from '../../reader/wordLayout';
import { prefs } from '../../reader/storage';
import { useSpokenWords } from './useSpokenWords';

/**
 * A line's words on Watch, kept together where a line may not break (`wrapGroups`), with the one being said marked
 * for `draw`. It's a component of its own so that a word lighting up redraws one line, not an hour of them.
 */
export function WatchWords({ words, at, draw }: {
  words: Word[];
  /** How far into the line the player is, in milliseconds; null for a line that isn't being said. */
  at: (() => number | null) | null;
  draw: (word: Word, key: number, spoken: boolean) => React.ReactNode;
}) {
  // Read all the while, since the seek line can be moved while it's paused.
  const spoken = useSpokenWords(at ?? NOWHERE, at && prefs().followWords ? words : null, true);
  return wrapGroups(words).map((chunk, i) => (
    <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
      {chunk.map((word, k) => draw(word, k, spoken.some((s) => words[s] === word)))}
    </View>
  ));
}

const NOWHERE = () => null;
