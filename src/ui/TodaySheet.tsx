import React from 'react';
import { View } from 'react-native';
import { OnPaper } from './look';
import { radius, smooth, space, useTheme } from './theme';

/** The margin of what's on the sheet. A deck's row has it inside, so its swipe and its highlight reach the sheet's edges. */
export const SHEET_PAD = space.l + space.xs;

/** How far the sheet's paper goes on below its content: past the tab bar, and past the end of the scroll when it's pulled up. */
const BLEED = 1000;

/** The cream sheet under the table on Today, for everything that isn't the one thing to do next. */
export function TodaySheet({ children }: { children: React.ReactNode }) {
  return <OnPaper><Paper>{children}</Paper></OnPaper>;
}

function Paper({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  return (
    // The paper is that much taller and its own space that much shorter, so the scroll still ends at the content.
    <View style={{ backgroundColor: c.bg, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card, ...smooth, paddingTop: space.l, paddingBottom: BLEED + space.xl, marginBottom: -BLEED, gap: space.l }}>
      {children}
    </View>
  );
}

/** Cards on the sheet, one under another, in from its edges. */
export function SheetCards({ children }: { children: React.ReactNode }) {
  return <View style={{ paddingHorizontal: space.l, gap: space.m }}>{children}</View>;
}
