import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { LEDGE, smooth, type CardColors } from './theme';

/*
 * Shapes made of plain rounded views. React Native draws each `boxShadow`, and a box with only some of its corners
 * rounded, through a mask, and iOS renders a masked layer off screen on every frame: a list with a few in each row
 * doesn't scroll smoothly. A box with one radius all round has no mask, so a card's edge is a box behind it, and a box
 * with a square side is a rounded one cut off by a plain clip. `tests/noMaskedShapes.test.ts` keeps it so.
 */

/** A box the same size as the one it's behind, showing past it by this much to the right and below. */
export interface Edge { x: number; y: number; color: string }

/**
 * The edges of `layers` cards lying under a card, each `dx` to the right of and `dy` below the one on top of it: a
 * card in the edge's color, with its face over all of it but the last point at its foot. None off the table.
 */
export const pileEdges = (cards: CardColors | undefined, layers: number, dx: number, dy: number): Edge[] => (cards
  ? Array.from({ length: layers }, (_, i) => i + 1).flatMap((n) => [
    { x: dx * n, y: dy * n - 1, color: n % 2 ? cards.under : cards.face },
    { x: dx * n, y: dy * n, color: cards.edge },
  ])
  : []);

/** A button's thick bottom edge on the table, in one of `CardColors`' button edges. None off the table. */
export const ledge = (color: string | undefined): Edge[] => (color ? [{ x: 0, y: LEDGE, color }] : []);

/** The style of a box with a `Backing` in it: the same corners, and a clear border as wide as the one drawn there, so what's in the box stays inside it. */
export const backed = (round: number, border = 0) => ({ borderRadius: round, ...smooth, borderWidth: border, borderColor: 'transparent' } as const);

/**
 * What a card or a button is drawn on: its face, and the `edges` showing past it, the nearest first. It's the first
 * child of its box, which is `backed` with the same `round` and `border` and has no color of its own, since nothing
 * inside a box can be drawn behind the box's color. The edges are outside the box, so leave them room.
 */
export function Backing({ round, color, edges = [], border = 0, borderColor }: {
  round: number;
  color: string | undefined;
  edges?: readonly Edge[];
  border?: number;
  borderColor?: string;
}) {
  const at = (x: number, y: number) => ({ position: 'absolute', top: y - border, right: -x - border, bottom: -y - border, left: x - border, borderRadius: round, ...smooth } as const);
  return (
    <>
      {edges.map((e, i) => <View key={i} pointerEvents="none" style={{ ...at(e.x, e.y), backgroundColor: e.color }} />).reverse()}
      <View pointerEvents="none" style={{ ...at(0, 0), backgroundColor: color, borderWidth: border, borderColor }} />
    </>
  );
}

/** The side opposite the rounded one. */
const SQUARE_SIDE = { top: 'bottom', left: 'right', right: 'left' } as const;
/** Fills the box it's in, behind what comes after it. */
const FILL = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

/** A box of one color with the two corners on `side` rounded and the others square: a chart's bar, or without a `style` what the box it's in is drawn on. */
export function HalfRound({ side, round, color, opacity, style = FILL }: { side: keyof typeof SQUARE_SIDE; round: number; color: string | undefined; opacity?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[style, { overflow: 'hidden' }]}>
      {/* It goes on past the square side, so the corners there are cut off. iOS's curve starts a little before the radius does, hence twice it. */}
      <View style={{ ...FILL, [SQUARE_SIDE[side]]: -2 * round, borderRadius: round, ...smooth, backgroundColor: color, opacity }} />
    </View>
  );
}

/**
 * What a book is drawn on: a box with different corners at its `left` and its `right`, as two half-round ones. The
 * left one is `join` wide, past where the right one starts, so no line shows between them when the book is tilted.
 */
export function BookBacking({ left, right, join, out = 0, color }: { left: number; right: number; join: number; /** How far it shows past its box, to the right and below. */ out?: number; color: string }) {
  const down = { position: 'absolute', top: out, bottom: -out } as const;
  return (
    <>
      <HalfRound side="left" round={left} color={color} style={{ ...down, left: out, width: join }} />
      <HalfRound side="right" round={right} color={color} style={{ ...down, left: out + left, right: -out }} />
    </>
  );
}
