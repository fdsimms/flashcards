import React from 'react';
import { View } from 'react-native';
import { rateLabel } from '../../reader/prefs';
import type { MediaRate } from '../../reader/playbackRate';
import type { SFSymbol } from 'expo-symbols';
import { haptic } from '../haptics';
import { Icon, Tappable, Text } from '../kit';
import { MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';
import { SpeedMenu } from './SpeedMenu';

/**
 * Watch's controls as one row of buttons, each with its name under its symbol, the same ones the video's theater mode
 * has as symbols alone: Loop line, Shadow, the speed, Search, Hide text and English. A video also gets Theater at the
 * start. The podcast puts the row in its player, above the play button; a video puts it under the picture.
 */
export function WatchControls({ rate, rates, onRate, looping, loopDisabled, onLoop, shadowOn, shadowDisabled, onShadow, searching, onSearch, hidden, onHidden, english, onEnglish, onTheater, theaterDisabled }: {
  rate: MediaRate;
  rates: readonly MediaRate[];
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
  return (
    <View style={{ flexDirection: 'row', gap: 3 }}>
      {onTheater ? <Control icon="arrow.up.left.and.arrow.down.right" name="Theater" disabled={theaterDisabled} onPress={onTheater} /> : null}
      <Control icon="repeat.1" name="Loop" label="Loop line" on={looping} disabled={loopDisabled} onPress={onLoop} />
      <Control icon="person.wave.2.fill" name="Shadow" on={shadowOn} disabled={shadowDisabled} onPress={onShadow} />
      <SpeedMenu rate={rate} rates={rates} onRate={onRate} style={{ flex: 1 }}>
        <Face name="Speed" value={rateLabel(rate)} on={rate !== 1} />
      </SpeedMenu>
      <Control icon="magnifyingglass" name="Search" on={searching} onPress={onSearch} />
      <Control icon="eye.slash" name="Hide" label="Hide text" on={hidden} onPress={onHidden} />
      <Control icon="captions.bubble.fill" name="English" on={english} onPress={onEnglish} />
    </View>
  );
}

/** One of the row: a tick rather than a tap, since each turns something on or off. */
function Control({ icon, name, label = name, on = false, disabled = false, onPress }: { icon: SFSymbol; name: string; /** What VoiceOver says, where the name on it is cut to fit. */ label?: string; on?: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Tappable
      onPress={() => { haptic.select(); onPress(); }}
      disabled={disabled}
      restOpacity={disabled ? 0.4 : 1}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected: on }}
      scaleTo={0.94}
      style={{ flex: 1 }}
    >
      <Face icon={icon} name={name} on={on} />
    </Tappable>
  );
}

/** A name grows a little with the system text size, then shrinks to stay on its line: seven of them share a phone's width. */
const FIT = { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.65, maxFontSizeMultiplier: 1.2 } as const;

/** What a button of the row looks like: its symbol, or the speed itself (`value`), over its name, and filled while `on`. */
function Face({ icon, value, name, on }: { icon?: SFSymbol; value?: string; name: string; on: boolean }) {
  const c = useTheme();
  const ink = on ? c.onAccent : c.text;
  return (
    <View style={{ minHeight: MIN_TAP + space.s, paddingVertical: space.xs, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: radius.m, ...smooth, backgroundColor: on ? c.accent : c.fill }}>
      <View style={{ minHeight: 22, justifyContent: 'center' }}>
        {icon ? <Icon name={icon} size={19} color={ink} weight="semibold" /> : <Text {...FIT} style={{ ...type.callout, fontWeight: '700', color: ink }}>{value}</Text>}
      </View>
      <Text {...FIT} style={{ ...type.caption, fontWeight: '600', color: ink }}>{name}</Text>
    </View>
  );
}
