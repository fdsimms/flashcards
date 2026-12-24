import React, { useMemo } from 'react';
import { View } from 'react-native';
import { cardHomeDeck } from '../core/deckTree';
import { paramsForDeck } from '../core/scheduler';
import type { Card, DeckParams, Note } from '../core/types';
import { partText, wordsKnown, wordsParts } from '../core/wordsKnown';
import { Help, Text } from './kit';
import { PartsBar, StatSection, Swatch } from './StatsPieces';
import { hairline, space, type, useTheme } from './theme';

/**
 * Words you know, on Stats (src/core/wordsKnown.ts): each language's estimate of the words that
 * would be remembered today, a bar of its mature and its younger studied words out of all the
 * words in its decks, and the counts under it. `cards` are the ones Stats has in view, so a deck
 * picked there narrows this too. Nothing shows when no card in view is a word in a language.
 */
export function WordsKnown({ notes, cards, params, now }: { notes: Note[]; cards: Card[]; params: Map<string, DeckParams>; now: Date }) {
  const c = useTheme();
  const languages = useMemo(() => wordsKnown({
    notes, cards, now,
    // Each card is forgotten at its own deck's rate, as Card info works it out.
    weightsOf: (card, note) => paramsForDeck(cardHomeDeck(card, note.deck), params)?.weights ?? [],
  }), [notes, cards, params, now]);
  if (!languages.length) return null;
  return (
    <StatSection title="Words you know">
      <View>
        {languages.map((l, i) => (
          <View key={l.tag} accessible accessibilityLabel={`${l.name}: about ${l.estimate.toLocaleString()} words. ${wordsParts(l).map(partText).join(', ')}`} style={{ gap: space.xs + 2, paddingBottom: space.m, ...(i ? { paddingTop: space.m, borderTopWidth: hairline, borderColor: c.border } : null) }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.m }}>
              <Text style={{ ...type.headline, color: c.text, flexShrink: 1 }}>{l.name}</Text>
              <Text style={{ ...type.headline, color: c.text, fontVariant: ['tabular-nums'] }}>{`about ${l.estimate.toLocaleString()}`}</Text>
            </View>
            <PartsBar parts={[{ size: l.mature, color: c.chart }, { size: l.studied - l.mature, color: c.chart, faded: true }, { size: l.words - l.studied, color: c.fill }]} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m, rowGap: space.xs }}>
              {wordsParts(l).map((p, part) => <Swatch key={p.label} color={part === 2 ? c.fill : c.chart} faded={part === 1} count={p.count} label={p.label} />)}
            </View>
          </View>
        ))}
      </View>
      <Help>"About" adds up how likely you are to remember each word today.</Help>
    </StatSection>
  );
}
