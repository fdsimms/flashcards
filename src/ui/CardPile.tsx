import React from 'react';
import { View } from 'react-native';
import { OnPaper } from './look';
import { backed, Backing, pileEdges } from './shapes';
import { LEDGE, radius, smooth, space, useTheme } from './theme';
import { useTiltedCards } from './tiltedCards';

/** The least the top card's height is, so a card with one word on it is still a card and the next one takes the same room. */
const TOP_CARD_HEIGHT = 226;
/** A phone's width. On a wider screen the pile stops here, or the angle would carry its corners far off the card. */
const PILE_WIDTH = 420;

/**
 * The pile of cards at the top of Today: `children` on the top card, two more behind it. The cards lie at
 * a slight angle, or straight with Settings, Today, Tilted cards off. Everything drawn on the card is on
 * paper (`OnPaper`); the pile itself lies on the table (`OnTable`).
 */
export function CardPile({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  const tilted = useTiltedCards();
  const card = { borderRadius: radius.card, ...smooth, borderWidth: 1, borderColor: c.cards?.edge } as const;
  const behind = { ...card, position: 'absolute' } as const;
  const turned = (degrees: number) => ({ transform: [{ rotate: `${degrees}deg` }] });
  return (
    // The padding is the room the tilted corners, or the straight cards' lower edges, take past the top card.
    <View style={{ width: '100%', maxWidth: PILE_WIDTH, alignSelf: 'center', paddingTop: tilted ? space.xl : space.s, paddingBottom: tilted ? space.l : space.xxl, paddingLeft: tilted ? space.xxl : space.xl, paddingRight: tilted ? space.xxl + space.l : space.xl }}>
      <View>
        <View style={{ ...behind, backgroundColor: c.cards?.back, borderColor: c.cards?.back, ...(tilted ? { top: 0, bottom: 12, left: 28, right: -6, ...turned(8) } : { top: 24, bottom: -20, left: 20, right: 20 }) }} />
        <View style={{ ...behind, backgroundColor: c.cards?.under, ...(tilted ? { top: 0, bottom: 8, left: 16, right: 2, ...turned(3.5) } : { top: 12, bottom: -10, left: 10, right: 10 }) }} />
        <View style={{ ...card, backgroundColor: c.cards?.face, minHeight: TOP_CARD_HEIGHT, paddingTop: space.l, paddingHorizontal: space.l + space.xs, paddingBottom: space.l + LEDGE, ...(tilted ? turned(-2) : null) }}>
          <OnPaper>{children}</OnPaper>
        </View>
      </View>
    </View>
  );
}

/** How many cards show under a stack's top one, and how far each sticks out below. */
const STACK = { layers: 3, step: 5 };

/**
 * A straight pile of cards with `children` on the top one: a deck on its own page, when Sync last ran, and what to
 * do with no decks yet. As tall as what's on it, and it fills the width it's given up to a phone's, or all of it with `wide`
 * (a question over its choices, which are as wide as the page). Lies on the table.
 */
export function CardStack({ wide = false, children }: { wide?: boolean; children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ width: '100%', maxWidth: wide ? undefined : PILE_WIDTH, alignSelf: 'center', paddingBottom: STACK.layers * STACK.step }}>
      <View style={{ ...backed(radius.card, 1), paddingTop: space.l, paddingHorizontal: space.l + space.xs, paddingBottom: space.l + LEDGE }}>
        <Backing round={radius.card} color={c.cards?.face} border={1} borderColor={c.cards?.edge} edges={pileEdges(c.cards, STACK.layers, 0, STACK.step)} />
        <OnPaper>{children}</OnPaper>
      </View>
    </View>
  );
}
