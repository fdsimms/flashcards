import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import type { MediaRate } from '../../reader/playbackRate';
import type { SFSymbol } from 'expo-symbols';
import { READABLE_WIDTH } from '../../core/wide';
import { haptic } from '../haptics';
import { SHEET_PAD } from '../TableSheet';
import { MIN_TAP, space, useTheme } from '../theme';
import { RoundButton } from './RoundButton';
import { SpeedCircle } from './SpeedMenu';

/**
 * Watch's controls as one row of icon buttons, the same ones the video's theater mode has: Loop line,
 * Shadow, the speed, Search, Hide text and English. A video also gets Theater at the start. The
 * podcast puts the row in its player, above the play button; a video puts it under the picture.
 */
export function WatchControls({ rate, onRate, looping, loopDisabled, onLoop, shadowOn, shadowDisabled, onShadow, searching, onSearch, hidden, onHidden, english, onEnglish, onTheater, theaterDisabled }: {
  rate: MediaRate;
  onRate: (rate: MediaRate) => void;
  looping: boolean;
  loopDisabled: boolean;
  onLoop: () => void;
  shadowOn: boolean;
  shadowDisabled: boolean;
  onShadow: () => void;
  searching: boolean;
  onSearch: () => void;
  hidden: boolean;
  onHidden: () => void;
  english: boolean;
  onEnglish: () => void;
  /** A video's Theater; left out for a podcast. */
  onTheater?: () => void;
  theaterDisabled?: boolean;
}) {
  const c = useTheme();
  // Smaller on the narrowest phones, where the row wouldn't fit across the screen.
  const { width } = useWindowDimensions();
  const count = onTheater ? 7 : 6;
  const size = Math.min(MIN_TAP, Math.floor((Math.min(width, READABLE_WIDTH) - 2 * SHEET_PAD - (count - 1) * space.xs) / count));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.xs }}>
      {onTheater ? <Control size={size} icon="arrow.up.left.and.arrow.down.right" label="Theater" disabled={theaterDisabled} onPress={onTheater} /> : null}
      <Control size={size} icon="repeat.1" label="Loop line" on={looping} disabled={loopDisabled} onPress={onLoop} />
      <Control size={size} icon="person.wave.2.fill" label="Shadow" on={shadowOn} disabled={shadowDisabled} onPress={onShadow} />
      <SpeedCircle rate={rate} onRate={onRate} size={size} fill={c.fill} ink={c.text} />
      <Control size={size} icon="magnifyingglass" label="Search" on={searching} onPress={onSearch} />
      <Control size={size} icon="eye.slash" label="Hide text" on={hidden} onPress={onHidden} />
      <Control size={size} icon="captions.bubble.fill" label="English" on={english} onPress={onEnglish} />
    </View>
  );
}

/** One of the row: a tick rather than a tap, since each turns something on or off. */
function Control({ icon, label, size, on = false, disabled, onPress }: { icon: SFSymbol; label: string; size: number; on?: boolean; disabled?: boolean; onPress: () => void }) {
  return <RoundButton icon={icon} iconSize={20} size={size} label={label} on={on} disabled={disabled} onPress={() => { haptic.select(); onPress(); }} />;
}
