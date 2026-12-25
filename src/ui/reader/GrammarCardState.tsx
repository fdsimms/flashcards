import React from 'react';
import { View } from 'react-native';
import type { GrammarCardStage, GrammarState } from '../../reader/api';
import { setByCard } from '../../reader/grammar';
import { Tag, Text } from '../kit';
import { pointTag } from '../grammarTag';
import { space, type, useTheme } from '../theme';

/**
 * How texts use a point with a grammar card, on the Grammar screen. There's nothing to pick: its card's FSRS status
 * decides once it's started, and the line under the tag says so only where the card did. One not started and not set shows nothing.
 */
export function GrammarCardState({ state, card }: { state: GrammarState; card: GrammarCardStage | null | undefined }) {
  const c = useTheme();
  const tag = pointTag(c, state, card);
  if (!tag) return null;
  return (
    <View style={{ gap: space.xs, alignItems: 'flex-start' }}>
      <Tag {...tag} />
      {setByCard(state, card) ? <Text style={{ ...type.footnote, color: c.textSecondary }}>Set by your grammar card.</Text> : null}
    </View>
  );
}
