import React from 'react';
import { View } from 'react-native';
import { haptic } from '../haptics';
import { PlayCircle } from '../PlayCircle';
import { LEDGE, space } from '../theme';

/** Room the lines leave under the last one, so the floating button never covers it. */
export const WATCH_PLAY_CLEARANCE = 52 + LEDGE + space.l + space.m;

/**
 * Watch's floating Play/Pause, fixed in the bottom right corner of the lines, so the video can be stopped and started
 * under the thumb whatever line is in view.
 */
export function WatchPlayButton({ playing, onPress }: { playing: boolean; onPress: () => void }) {
  return (
    <View style={{ position: 'absolute', right: space.l, bottom: space.l + LEDGE }}>
      <PlayCircle size="bar" playing={playing} onPress={() => { haptic.tap(); onPress(); }} accessibilityLabel={playing ? 'Pause video' : 'Play video'} />
    </View>
  );
}
