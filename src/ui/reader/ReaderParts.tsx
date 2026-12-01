import React from 'react';
import type { SFSymbol } from 'expo-symbols';
import { Text, View } from 'react-native';
import { haptic } from '../haptics';
import { Icon, Tappable } from '../kit';
import { hairline, MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';
import { Figure } from '../Figure';

export function ChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary }}>{label}</Text>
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

/** A line's replay and explain buttons: a full tap target, filled when on. */
export function RoundButton({ icon, accessibilityLabel, on, expanded, onPress }: {
  icon: SFSymbol;
  accessibilityLabel: string;
  on: boolean;
  /** For a button that shows something under the line (an explanation): whether it's showing. */
  expanded?: boolean;
  onPress: () => void;
}) {
  const c = useTheme();
  const fg = on ? c.accentInk : c.textSecondary;
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      scaleTo={0.92}
      style={{
        minWidth: MIN_TAP, minHeight: MIN_TAP, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
        backgroundColor: on ? c.accentFill : c.fill,
      }}
    >
      <Icon name={icon} size={16} color={fg} weight="semibold" />
    </Tappable>
  );
}

export function Stat({ value, label }: { value: string; label: string }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.surface, borderColor: c.border, borderWidth: hairline, borderRadius: radius.m, ...smooth, padding: space.m }}>
      <Figure value={value} label={label} />
    </View>
  );
}
