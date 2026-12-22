import React from 'react';
import { View } from 'react-native';
import { rateLabel } from '../../reader/prefs';
import { haptic } from '../haptics';
import { Icon, Tappable, Text } from '../kit';
import { MIN_TAP, radius, space, type, useTheme } from '../theme';

type IconName = React.ComponentProps<typeof Icon>['name'];

/** One round button of the row: unfilled when off, filled with the accent when on. */
function ControlButton({ icon, text, label, on = false, disabled = false, onPress }: {
  icon?: IconName;
  /** A value shown in place of an icon (the speed), since the value is what the button says. */
  text?: string;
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
      {icon ? <Icon name={icon} size={20} color={ink} weight="semibold" /> : <Text style={{ ...type.footnote, fontWeight: '600', color: ink }}>{text}</Text>}
    </Tappable>
  );
}

/**
 * Watch's controls as one row of icon buttons, the same ones the video's theater mode has: Loop line,
 * Shadow, the slower speed, Search, Hide text and English. A video also gets Theater at the start. The
 * podcast puts the row in its player, above the play button; a video puts it under the picture.
 */
export function WatchControls({ slowRate, slow, onSlow, speed, looping, loopDisabled, onLoop, shadowOn, shadowDisabled, onShadow, searching, onSearch, hidden, onHidden, english, onEnglish, onTheater, theaterDisabled }: {
  /** The speed Slower switches to. The button shows the speed now playing: "1×", or this when `slow`. */
  slowRate: number;
  slow: boolean;
  onSlow: () => void;
  /** An episode's speed, in place of Slower: every podcast speed, stepped through. */
  speed?: { rate: number; onNext: () => void };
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
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.xs }}>
      {onTheater ? <ControlButton icon="arrow.up.left.and.arrow.down.right" label="Theater" disabled={theaterDisabled} onPress={onTheater} /> : null}
      <ControlButton icon="repeat.1" label="Loop line" on={looping} disabled={loopDisabled} onPress={onLoop} />
      <ControlButton icon="person.wave.2.fill" label="Shadow" on={shadowOn} disabled={shadowDisabled} onPress={onShadow} />
      {speed
        ? <ControlButton text={rateLabel(speed.rate)} label={`Speed: ${rateLabel(speed.rate)}. Changes to the next speed`} on={speed.rate !== 1} onPress={speed.onNext} />
        : <ControlButton text={rateLabel(slow ? slowRate : 1)} label={`Slower, ${slowRate} times`} on={slow} onPress={onSlow} />}
      <ControlButton icon="magnifyingglass" label="Search" on={searching} onPress={onSearch} />
      <ControlButton icon="eye.slash" label="Hide text" on={hidden} onPress={onHidden} />
      <ControlButton icon="captions.bubble.fill" label="English" on={english} onPress={onEnglish} />
    </View>
  );
}
