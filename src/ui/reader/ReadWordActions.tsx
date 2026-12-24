import React from 'react';
import { View } from 'react-native';
import type { SFSymbol } from 'expo-symbols';
import { haptic } from '../haptics';
import { Divider, Icon, Text } from '../kit';
import { useSoundingButton } from '../useSoundingButton';
import { hairline, MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';
import { HoverPressable } from '../hover';
import { PlayDot } from '../PlayCircle';

/**
 * The pieces of the reader's word popover that are tapped: the round play button beside the word
 * and the grouped list of actions under it, drawn like an iOS menu (an icon, a label, a chevron
 * where the row goes on to something) so each line reads as a button.
 */

export function WordPlayButton({ onPress }: { onPress: () => void }) {
  const { playing, tap } = useSoundingButton();
  return <PlayDot label="Play word" playing={playing} onPress={() => tap(onPress)} />;
}

/** On paper the rows lie on the popup itself, each under a line, in line with the words over them; elsewhere they share a box. */
export function WordActionGroup({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  if (c.cards) return <View style={{ marginTop: space.s, marginBottom: -space.s, marginHorizontal: -space.l }}>{children}</View>;
  return <View style={{ marginTop: space.m, backgroundColor: c.fill, borderRadius: radius.m, overflow: 'hidden', ...smooth }}>{children}</View>;
}

const ICON = 20;

export function WordActionRow({ icon, label, accessibilityLabel, onPress, first, chevron = true }: {
  icon: SFSymbol;
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  /** The first row in a group has no divider above it. */
  first?: boolean;
  /** A row that does its job in place (a toggle) has no chevron. */
  chevron?: boolean;
}) {
  const c = useTheme();
  const side = c.cards ? space.l : space.m + space.xs;
  return (
    <HoverPressable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => ({
        minHeight: MIN_TAP + space.xs, flexDirection: 'row', alignItems: 'center', gap: space.m,
        // In a box the group is already on the fill color (`WordActionGroup`), so a pressed row darkens to the border color instead.
        paddingHorizontal: side, paddingVertical: space.s, backgroundColor: pressed ? (c.cards ? c.fill : c.border) : 'transparent',
      })}
    >
      {c.cards
        ? <View style={{ position: 'absolute', top: 0, left: side, right: side, height: hairline, backgroundColor: c.border }} />
        : first ? null : <Divider inset={side + ICON + space.m} />}
      <Icon name={icon} size={ICON} color={c.cards ? c.text : c.accent} />
      <Text style={{ ...(c.cards ? type.headline : type.body), color: c.text, flex: 1 }}>{label}</Text>
      {chevron ? <Icon name="chevron.right" size={14} color={c.textTertiary} weight="semibold" /> : null}
    </HoverPressable>
  );
}
