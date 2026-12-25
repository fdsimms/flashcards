import type { SFSymbol } from 'expo-symbols';
import React from 'react';
import type { AccessibilityValue } from 'react-native';
import { Icon, Tappable } from '../kit';
import { radius, useTheme } from '../theme';

/** Across a control beside Play. */
export const ROUND = 48;

/**
 * A player's control (the reader's, a lesson's, Now Playing's, Watch's): a round patch of the table with a symbol on
 * it, dark while `on`. It gives no haptic of its own, since some tick and some tap: the caller's `onPress` does.
 */
export function RoundButton({ icon, iconSize = 18, size = ROUND, label, value, on, disabled = false, onPress, children }: {
  icon?: SFSymbol;
  iconSize?: number;
  size?: number;
  label: string;
  /** What it's set to, for one with more to say than on or off. */
  value?: AccessibilityValue;
  /** Whether it's on, for one that turns something on and off. */
  on?: boolean;
  disabled?: boolean;
  onPress: () => void;
  /** The control's own drawing, where SF Symbols has none. */
  children?: React.ReactNode;
}) {
  const c = useTheme();
  return (
    <Tappable
      onPress={onPress}
      disabled={disabled}
      restOpacity={disabled ? 0.4 : 1}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={value}
      accessibilityState={on === undefined || value ? { disabled } : { disabled, selected: on }}
      scaleTo={0.92}
      inGhost="waits"
      style={{ width: size, height: size, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.accent : c.fill }}
    >
      {icon ? <Icon name={icon} size={iconSize} color={on ? c.onAccent : c.text} weight="semibold" /> : children}
    </Tappable>
  );
}
