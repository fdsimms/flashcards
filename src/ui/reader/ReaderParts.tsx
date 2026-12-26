import React from 'react';
import { View } from 'react-native';
import { Real } from '../Ghost';
import { haptic } from '../haptics';
import { Icon, Tappable, Text } from '../kit';
import { controlFill, MIN_TAP, radius, space, type, useTheme } from '../theme';

export function ChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Real><Text style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary }}>{label}</Text></Real>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>{children}</View>
    </View>
  );
}

export function ToggleRow({ label, children }: { label: string; children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.m, minHeight: MIN_TAP }}>
      <Text style={{ ...type.subhead, color: c.textSecondary, flexShrink: 1 }}>{label}</Text>
      {children}
    </View>
  );
}

/** A line's play button: a plain mark at the line's right, a full tap target. */
export function LinePlay({ playing, accessibilityLabel, onPress }: { playing: boolean; accessibilityLabel: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      scaleTo={0.9}
      style={{ width: MIN_TAP, minHeight: MIN_TAP, alignItems: 'center', justifyContent: 'center', marginRight: -space.s }}
    >
      <Icon name={playing ? 'pause.fill' : 'play.fill'} size={18} color={c.text} />
    </Tappable>
  );
}

/**
 * A small pill under a line (Translation, Explain), quieter than `TextButton` since every line has them. A full tap
 * target's height. `filled` for the line playing, whose row is already the pill's own color.
 */
export function LineLink({ label, accessibilityLabel, expanded, filled = false, onPress }: { label: string; accessibilityLabel: string; expanded?: boolean; filled?: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      scaleTo={0.96}
      inGhost="waits"
      style={{ minHeight: MIN_TAP, justifyContent: 'center' }}
    >
      <View style={{ paddingHorizontal: space.m, paddingVertical: space.xs, borderRadius: radius.pill, backgroundColor: expanded ? c.accentFill : filled ? c.surface : controlFill(c) }}>
        <Text style={{ ...type.footnote, fontWeight: '600', color: expanded ? c.accentInk : c.text }}>{label}</Text>
      </View>
    </Tappable>
  );
}
