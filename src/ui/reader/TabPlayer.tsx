import React, { useContext } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OnPaper } from '../look';
import { hairline, lift, radius, READABLE_PLAYER, smooth, space, useTheme } from '../theme';
import { ReaderMiniPlayer } from './ReaderMiniPlayer';
import { keepPlayerHeight, TabPlayingContext } from './tabPlayerStore';
import { VideoMiniPlayer } from './VideoMiniPlayer';

/**
 * The player over the bottom of each tab, just above the tab bar. A view of the app's own rather than the tab
 * bar's bottom accessory (`NativeTabs.BottomAccessory`), whose height iOS fixes at one line: too short for a whole
 * title and the skip buttons (the owner's choice, 2 January 2027, over keeping the system's pill). Drawn inside a
 * tab's own safe area, whose bottom edge counts the tab bar.
 */
export function TabPlayer() {
  const playing = useContext(TabPlayingContext);
  const insets = useSafeAreaInsets();
  if (playing === null) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: space.m, right: space.m, bottom: insets.bottom + space.s, alignItems: 'center' }}>
      <OnPaper><PlayerCard>{playing === 'audio' ? <ReaderMiniPlayer /> : <VideoMiniPlayer place={playing} />}</PlayerCard></OnPaper>
    </View>
  );
}

function PlayerCard({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View
      onLayout={(e) => keepPlayerHeight(e.nativeEvent.layout.height)}
      style={{ width: '100%', maxWidth: READABLE_PLAYER, backgroundColor: c.bg, borderColor: c.raisedEdge, borderWidth: hairline, borderRadius: radius.card, ...smooth, padding: space.m, gap: space.s, ...lift(c, 'high') }}
    >
      {children}
    </View>
  );
}
