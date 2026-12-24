import React from 'react';
import { View } from 'react-native';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Divider, Icon, Text } from '../kit';
import { MIN_TAP, space, type, useTheme } from '../theme';

/** A row in a `Group` that opens to show what's under it (a series' Last time, Story so far). As tall and as far in as a `NavRow`. */
export function FoldRow({ title, first, open, onToggle, children }: { title: string; first?: boolean; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View>
      <HoverPressable
        onPress={() => { haptic.select(); onToggle(); }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={title}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: MIN_TAP + space.m, paddingVertical: space.m, paddingHorizontal: space.l, backgroundColor: pressed ? c.fill : 'transparent' })}
      >
        {first ? null : <Divider inset={space.l} />}
        <Text style={{ ...type.body, color: c.text, flex: 1 }}>{title}</Text>
        <Icon name={open ? 'chevron.up' : 'chevron.down'} size={14} color={c.textTertiary} weight="semibold" />
      </HoverPressable>
      {open ? <View style={{ gap: space.s, paddingHorizontal: space.l, paddingBottom: space.l }}>{children}</View> : null}
    </View>
  );
}
