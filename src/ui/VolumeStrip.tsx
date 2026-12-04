import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { volumeText } from '../core/volumeWarning';
import { haptic } from './haptics';
import { CloseButton, Icon, Tappable, Text } from './kit';
import { useReduceMotion } from './motion';
import { lift, radius, smooth, space, type, useTheme } from './theme';

/**
 * Review's volume warning (src/core/volumeWarning.ts), above Show answer where Undo's strip goes: the volume,
 * live as the side buttons move it, Quiet mode's choices, and a close button that plays the card at this
 * volume. The card's sound waits while it shows; Review takes it away once the volume is under the level.
 */
export function VolumeStrip({ volume, onQuiet, onClose }: { volume: number; onQuiet: () => void; onClose: () => void }) {
  const c = useTheme();
  const reduce = useReduceMotion();
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: reduce ? 0 : 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = volumeText(volume);
  return (
    <Animated.View
      pointerEvents="box-none"
      style={{
        marginHorizontal: space.l + space.m + 2, marginBottom: space.s,
        opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
      }}
    >
      <View
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: 'row', alignItems: 'center', gap: space.s,
          backgroundColor: c.raised, borderRadius: radius.l, ...smooth, borderWidth: 1, borderColor: c.raisedEdge,
          paddingLeft: space.m + 2, paddingRight: space.xs, paddingVertical: space.s, minHeight: 56, ...lift(c, 'high'),
        }}
      >
        <Icon name="speaker.wave.3.fill" size={20} color={c.warning} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityLabel={`${text}. This card's sound waits until you turn it down or close this.`} style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{text}</Text>
          <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ ...type.caption, color: c.textDim }}>Sound plays when you close this</Text>
        </View>
        <Tappable
          onPress={() => { haptic.tap(); onQuiet(); }}
          accessibilityRole="button"
          accessibilityLabel="Quiet mode"
          accessibilityHint="Opens the choices for Quiet mode"
          scaleTo={0.95}
          style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: space.m, borderRadius: radius.m, ...smooth, backgroundColor: c.accentFill }}
        >
          <Text style={{ ...type.subhead, fontWeight: '600', color: c.accentInk }}>Quiet mode</Text>
        </Tappable>
        <CloseButton label="Play at this volume" onPress={onClose} />
      </View>
    </Animated.View>
  );
}
