import React from 'react';
import { View } from 'react-native';
import type { GrammarState } from '../../reader/api';
import { Tag, Text } from '../kit';
import { grammarTag } from '../grammarTag';
import { space, type, useTheme } from '../theme';

/**
 * A point with a grammar card has nothing to pick: its card's FSRS status sets Practice and Know
 * it, so this only shows what the card says. A card not started yet says nothing, so nothing shows.
 * "Don't know it" here is a choice made before the point had a card, until its card moves on.
 */
export function GrammarCardState({ state }: { state: GrammarState }) {
  const c = useTheme();
  if (state === 'unset') return null;
  return (
    <View style={{ gap: space.xs, alignItems: 'flex-start' }}>
      <Tag {...grammarTag(c, state)} />
      <Text style={{ ...type.footnote, color: c.textSecondary }}>
        {state === 'avoid' ? 'Kept out of texts until your grammar card changes.' : 'Set by your grammar card.'}
      </Text>
    </View>
  );
}
