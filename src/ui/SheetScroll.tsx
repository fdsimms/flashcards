import React from 'react';
import { ScrollView, View } from 'react-native';
import { SheetBody, TableSheet } from './TableSheet';
import { readable, space } from './theme';

/**
 * A page that scrolls on the table: `top` on the table itself (the one thing to do next, on a card), then the rest
 * on the sheet under it, in from its edges. Directly inside a `Screen`, whose header it scrolls under. The other
 * props are the ScrollView's own (`useKeyboardScroll`'s).
 */
export function SheetScroll({ top, gap = space.l, children, ...scroll }: { top?: React.ReactNode; gap?: number; children: React.ReactNode } & Omit<React.ComponentProps<typeof ScrollView>, 'children' | 'contentContainerStyle'>) {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingTop: space.s }} {...scroll}>
      {top ? <View style={{ paddingHorizontal: space.l, paddingBottom: space.l }}>{top}</View> : null}
      <TableSheet><SheetBody gap={gap}>{children}</SheetBody></TableSheet>
    </ScrollView>
  );
}
