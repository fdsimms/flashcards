import React from 'react';
import { ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ghost } from './Ghost';
import { OnPaper } from './look';
import { SheetBody, TableSheet } from './TableSheet';
import { hairline, readable, space, type Colors } from './theme';

/**
 * A page that scrolls on the table: `top` on the table itself (the one thing to do next, on a card), then the rest
 * on the sheet under it, in from its edges. Directly inside a `Screen`, whose header it scrolls under. The other
 * props are the ScrollView's own (`useKeyboardScroll`'s `scrollProps`, with its `bottomPadding` as `keyboard`).
 */
export function SheetScroll({ top, gap = space.l, keyboard = 0, children, ...scroll }: { top?: React.ReactNode; gap?: number; /** The keyboard's height, as room to scroll the last field over it. */ keyboard?: number; children: React.ReactNode } & Omit<React.ComponentProps<typeof ScrollView>, 'children' | 'contentContainerStyle'>) {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingTop: space.s, paddingBottom: keyboard }} {...scroll}>
      {top ? <View style={{ paddingHorizontal: space.l, paddingBottom: space.l }}>{top}</View> : null}
      <TableSheet><SheetBody gap={gap}>{children}</SheetBody></TableSheet>
    </ScrollView>
  );
}

/** A `SheetScroll` page while it loads: its rows and what's over them, given sample words, all in a `Ghost`. */
export function SheetSkeleton({ top, gap = space.l, children }: { top?: React.ReactNode; gap?: number; children: React.ReactNode }) {
  return <SheetScroll gap={gap} top={top ? <Ghost>{top}</Ghost> : undefined}><Ghost quiet={!!top} style={{ gap }}>{children}</Ghost></SheetScroll>;
}

/**
 * The buttons under a page that lies on the sheet, on the same paper with a line over them: spread on `Screen` as its
 * footer. `paper` is `usePaper()`'s colors. Nothing at all without buttons.
 */
export function sheetFooter(paper: Colors, buttons: React.ReactNode, style?: StyleProp<ViewStyle>): { footer?: React.ReactNode; footerStyle?: StyleProp<ViewStyle> } {
  if (!buttons) return {};
  return { footer: <OnPaper>{buttons}</OnPaper>, footerStyle: [{ backgroundColor: paper.bg, borderTopWidth: hairline, borderColor: paper.raisedEdge }, style] };
}
