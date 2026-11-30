import React from 'react';
import { View } from 'react-native';
import { haptic } from '../haptics';
import { Icon, Tappable } from '../kit';
import { lift, MIN_TAP, radius, smooth, space, useTheme } from '../theme';

/** Room the lines leave under the last one, so the floating button never covers it. */
export const WATCH_PLAY_CLEARANCE = MIN_TAP + space.l + space.m;

/**
 * Watch's floating Play/Pause, fixed in the bottom right corner of the lines (the same raised pill as
 * Review's Play button) so the video can be stopped and started under the thumb whatever line is in view.
 */
export function WatchPlayButton({ playing, onPress }: { playing: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <View style={{ position: 'absolute', right: space.l, bottom: space.l, borderRadius: radius.pill, ...lift(c, 'high') }}>
      <Tappable
        onPress={() => { haptic.tap(); onPress(); }}
        accessibilityRole="button"
        accessibilityLabel={playing ? 'Pause video' : 'Play video'}
        scaleTo={0.94}
        style={{ minHeight: MIN_TAP, minWidth: MIN_TAP + space.s, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: c.accent, ...smooth }}
      >
        <Icon name={playing ? 'pause.fill' : 'play.fill'} size={18} color={c.onAccent} />
      </Tappable>
    </View>
  );
}
