import React from 'react';
import { View } from 'react-native';
import type { MediaRate } from '../../reader/playbackRate';
import { haptic } from '../haptics';
import { Icon, Tappable } from '../kit';
import { MIN_TAP, radius, space, useTheme } from '../theme';
import { SpeedCircle } from './SpeedMenu';

type IconName = React.ComponentProps<typeof Icon>['name'];

/** One round button of the row: unfilled when off, filled with the accent when on. */
function ControlButton({ icon, label, on = false, disabled = false, onPress }: {
  icon: IconName;
  label: string;
  on?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const c = useTheme();
  const ink = on ? c.onAccent : c.text;
  return (
    <Tappable
      onPress={() => { haptic.select(); onPress(); }}
      disabled={disabled}
      restOpacity={disabled ? 0.45 : 1}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on, disabled }}
      scaleTo={0.92}
      style={{ width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.accent : c.fill }}
    >
      <Icon name={icon} size={20} color={ink} weight="semibold" />
    </Tappable>
  );
}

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
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.xs }}>
      {onTheater ? <ControlButton icon="arrow.up.left.and.arrow.down.right" label="Theater" disabled={theaterDisabled} onPress={onTheater} /> : null}
      <ControlButton icon="repeat.1" label="Loop line" on={looping} disabled={loopDisabled} onPress={onLoop} />
      <ControlButton icon="person.wave.2.fill" label="Shadow" on={shadowOn} disabled={shadowDisabled} onPress={onShadow} />
      <SpeedCircle rate={rate} onRate={onRate} size={MIN_TAP} fill={c.fill} ink={c.text} />
      <ControlButton icon="magnifyingglass" label="Search" on={searching} onPress={onSearch} />
      <ControlButton icon="eye.slash" label="Hide text" on={hidden} onPress={onHidden} />
      <ControlButton icon="captions.bubble.fill" label="English" on={english} onPress={onEnglish} />
    </View>
  );
}
