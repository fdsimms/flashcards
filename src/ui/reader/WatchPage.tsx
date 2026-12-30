import React from 'react';
import { View } from 'react-native';
import { OnPaper } from '../look';
import { hairline, radius, smooth, space, useTheme } from '../theme';

/**
 * The paper Watch's lines are on, as wide as the screen. Under a video it's a sheet that goes on down to the screen's foot,
 * with a playlist's bar on the same paper; for an episode it's a page like the reader's (`ReaderPage`), with the player on the
 * table under it. What's on it scrolls inside it.
 */
export function WatchPage({ sheet, children }: { sheet: boolean; children: React.ReactNode }) {
  const { cards } = useTheme();
  // The sheet's lower corners are round too, past its foot, where the box around it cuts them off (shapes.tsx says why).
  const place = sheet ? { marginBottom: -radius.card, paddingBottom: radius.card } : { borderWidth: hairline, borderColor: cards?.edge, marginHorizontal: -hairline, marginTop: space.s };
  return (
    <View style={{ flex: 1, overflow: sheet ? 'hidden' : 'visible' }}>
      <View style={{ flex: 1, ...place, borderRadius: radius.card, ...smooth, backgroundColor: cards?.face, overflow: 'hidden' }}>
        <OnPaper>{children}</OnPaper>
      </View>
    </View>
  );
}
