import React from 'react';
import { View } from 'react-native';
import { OnPaper } from './look';
import { radius, smooth, space, useTheme } from './theme';

/** A page to read on the table (a skill card's lesson): one sheet of paper, nearly as wide as the screen, that its content scrolls inside. Off the table it's the content alone. */
export function PaperPage({ children }: { children: React.ReactNode }) {
  const { cards } = useTheme();
  if (!cards) return <>{children}</>;
  return (
    <View style={{ flex: 1, marginHorizontal: space.s, marginTop: space.m, borderRadius: radius.card, ...smooth, borderWidth: 1, borderColor: cards.edge, backgroundColor: cards.face, overflow: 'hidden' }}>
      <OnPaper>{children}</OnPaper>
    </View>
  );
}
