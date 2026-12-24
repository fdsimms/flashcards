import React from 'react';
import { View } from 'react-native';
import { OnPaper } from './look';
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
