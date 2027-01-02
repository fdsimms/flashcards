import { Host, Menu, Picker, Text as SwiftText } from '@expo/ui/swift-ui';
import { accessibilityLabel, contentShape, frame, menuOrder, pickerStyle, shapes, tag } from '@expo/ui/swift-ui/modifiers';
import React, { useState } from 'react';
import { StyleSheet, useColorScheme, View, type StyleProp, type ViewStyle } from 'react-native';
import { VIDEO_RATES, type MediaRate } from '../../reader/playbackRate';
import { rateLabel } from '../../reader/prefs';
import { haptic } from '../haptics';
import { Text } from '../kit';
import { radius, type, useTheme } from '../theme';

/**
 * A speed button that opens iOS's own menu of the speeds. The button is drawn by the app
 * (`children`), so it looks like its neighbors, with the menu laid over it, unseen, to take the tap.
 */
export function SpeedMenu({ rate, rates, onRate, style, children }: {
  rate: MediaRate;
  /** The speeds this player takes (PODCAST_RATES or VIDEO_RATES). */
  rates: readonly MediaRate[];
  onRate: (rate: MediaRate) => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const c = useTheme();
  const dark = useColorScheme() === 'dark';
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    <View style={style} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSize({ width, height }); }}>
      <View accessibilityElementsHidden pointerEvents="none">{children}</View>
      <Host colorScheme={dark ? 'dark' : 'light'} seedColor={c.accent} style={StyleSheet.absoluteFill}>
        <Menu
          modifiers={[menuOrder('fixed'), accessibilityLabel(`Speed: ${rateLabel(rate)}`)]}
          label={<SwiftText modifiers={[frame(size), contentShape(shapes.rectangle())]}> </SwiftText>}
        >
          <Picker
            modifiers={[pickerStyle('inline')]}
            selection={rate}
            onSelectionChange={(r: MediaRate) => { if (r !== rate) { haptic.select(); onRate(r); } }}
          >
            {rates.map((r) => <SwiftText key={r} modifiers={[tag(r)]}>{rateLabel(r)}</SwiftText>)}
          </Picker>
        </Menu>
      </Host>
    </View>
  );
}

/** The round speed button of a video's theater mode and of a video with no lines yet (WatchVideo), filled when the speed isn't 1×. */
export function SpeedCircle({ rate, onRate, size, fill, ink }: {
  rate: MediaRate;
  onRate: (rate: MediaRate) => void;
  size: number;
  /** The button's fill and text at 1×; any other speed takes the accent. */
  fill: string;
  ink: string;
}) {
  const c = useTheme();
  const on = rate !== 1;
  return (
    <SpeedMenu rate={rate} rates={VIDEO_RATES} onRate={onRate}>
      <View style={{ minWidth: size, minHeight: size, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.accent : fill }}>
        <Text style={{ ...type.footnote, fontWeight: '600', color: on ? c.onAccent : ink }}>{rateLabel(rate)}</Text>
      </View>
    </SpeedMenu>
  );
}
