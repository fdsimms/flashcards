import React from 'react';
import { View } from 'react-native';
import { haptic } from '../haptics';
import { Icon, Tappable, Text } from '../kit';
import { lift, MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';

/** Room to leave under the last thing in the text, which the pill would otherwise cover. */
export const JUMP_CLEARANCE = space.l + space.m + MIN_TAP;

/**
 * A pill over the bottom of the text, shown while the line being played is scrolled out of view:
 * its arrow points the way to it, and a tap scrolls it back. The reader and Watch keep it away while the
 * line is on screen.
 */
export function ReaderJumpToLine({ label, spoken, side, inset = 0, onPress }: {
  label: string;
  /** What VoiceOver calls it. */
  spoken: string;
  side: 'above' | 'below';
  /** The screen's bottom edge to stay clear of, when nothing is under the text. */
  inset?: number;
  onPress: () => void;
}) {
  const c = useTheme();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: inset + space.m, alignItems: 'center' }}>
      <Tappable
        onPress={() => { haptic.tap(); onPress(); }}
        accessibilityRole="button"
        accessibilityLabel={spoken}
        scaleTo={0.95}
        style={{
          minHeight: MIN_TAP, paddingHorizontal: space.l, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: space.s,
          backgroundColor: c.button, ...smooth, ...lift(c, 'high'),
        }}
      >
        <Icon name={side === 'above' ? 'arrow.up' : 'arrow.down'} size={14} color={c.onButton} weight="semibold" />
        <Text style={{ ...type.subhead, fontWeight: '600', color: c.onButton }}>{label}</Text>
      </Tappable>
    </View>
  );
}
