import React from 'react';
import { View } from 'react-native';
import { OnPaper } from './look';
import { HalfRound } from './shapes';
import { radius, smooth, space, useTheme } from './theme';

/**
 * The margin of what's on the paper, on the table's sheet and on a screen that is all paper. A deck's row has it
 * inside, so its swipe and its highlight reach the sheet's edges.
 */
export const SHEET_PAD = space.l + space.xs;

/** How far the sheet's paper goes on below its content: to the bottom of an iPad held upright from a page with two lines on it, and past the end of the scroll when it's pulled up. */
const BLEED = 1400;

/** The cream sheet under the table (Today, Decks, a deck's page), for everything that isn't the one thing to do next. */
export function TableSheet({ children }: { children: React.ReactNode }) {
  return <OnPaper><Paper>{children}</Paper></OnPaper>;
}

/**
 * The sheet for a list that draws each of its rows only as it comes into view (Browse), which one view can't hold:
 * `SheetTop` is its rounded top, with what's over the rows on it, each row is `OnPaper`, and `SheetEnd` carries the
 * paper on past the last one.
 */
export function SheetTop({ children }: { children: React.ReactNode }) {
  return <OnPaper><Top>{children}</Top></OnPaper>;
}

function Top({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ paddingTop: space.l }}>
      <HalfRound side="top" round={radius.card} color={c.bg} />
      {children}
    </View>
  );
}

export function SheetEnd() {
  return <OnPaper><End /></OnPaper>;
}

function End() {
  const c = useTheme();
  return <View style={{ backgroundColor: c.bg, height: BLEED + space.xl, marginBottom: -BLEED }} />;
}

function Paper({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  return (
    // The paper is that much taller and its own space that much shorter, so the scroll still ends at the content. Its lower corners are round too, that far down (shapes.tsx says why).
    <View style={{ backgroundColor: c.bg, borderRadius: radius.card, ...smooth, paddingTop: space.l, paddingBottom: BLEED + space.xl, marginBottom: -BLEED, gap: space.l }}>
      {children}
    </View>
  );
}

/** Words and rows on the sheet, in from its edges; a `Group` in it lines up with them. */
export function SheetBody({ gap = space.m, children }: { gap?: number; children: React.ReactNode }) {
  return <View style={{ paddingHorizontal: SHEET_PAD, gap }}>{children}</View>;
}

/** Cards on the sheet, one under another, in from its edges. */
export function SheetCards({ children }: { children: React.ReactNode }) {
  return <View style={{ paddingHorizontal: space.l, gap: space.m }}>{children}</View>;
}
