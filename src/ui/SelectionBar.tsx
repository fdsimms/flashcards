import { Stack } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import type { SFSymbol } from 'expo-symbols';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { MIN_TAP, space, type, useTheme } from './theme';

/**
 * The circle at a row's trailing edge while selecting several (docs/read-and-listen/architecture.md,
 * "Selecting several"): an empty ring on every row, filled with a tick on the picked ones, so a list with
 * nothing picked yet still reads as one being picked from. It takes the place of the row's ⋮.
 */
export function SelectionDot({ selected }: { selected: boolean }) {
  const c = useTheme();
  return (
    <View style={{ width: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: selected ? c.accent : c.textSecondary, backgroundColor: selected ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {selected ? <Icon name="checkmark" size={12} color={c.onAccent} weight="bold" /> : null}
      </View>
    </View>
  );
}

export type SelectionAction = { icon: SFSymbol; label: string; onPress: () => void };

/** The bar pinned under a list while selecting several: its actions, each an icon over its name, off while nothing is picked. */
export function SelectionBar({ actions, count }: { actions: readonly SelectionAction[]; count: number }) {
  const c = useTheme();
  const off = count === 0;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
      {actions.map((a) => (
        <Tappable
          key={a.label}
          disabled={off}
          restOpacity={off ? 0.4 : 1}
          onPress={() => { haptic.tap(); a.onPress(); }}
          accessibilityRole="button"
          accessibilityLabel={`${a.label}, ${count} selected`}
          accessibilityState={{ disabled: off }}
          style={{ minWidth: MIN_TAP + space.l, minHeight: MIN_TAP, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: space.xs }}
        >
          <Icon name={a.icon} size={20} color={c.accentInk} />
          <Text style={{ ...type.caption, fontWeight: '600', color: c.accentInk }}>{a.label}</Text>
        </Tappable>
      ))}
    </View>
  );
}

/**
 * The header while selecting several: Done to stop on the left, All on the right (None once all are
 * picked). A plain function, called inside a screen's toolbar, since `Stack.Toolbar` drops a component's.
 */
export function selectionToolbar({ allPicked, onDone, onAll }: { allPicked: boolean; onDone: () => void; onAll: () => void }) {
  return (
    <>
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button icon="xmark" accessibilityLabel="Stop selecting" onPress={onDone} />
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button accessibilityLabel={allPicked ? 'Select none' : 'Select all'} onPress={onAll}>{allPicked ? 'None' : 'All'}</Stack.Toolbar.Button>
      </Stack.Toolbar>
    </>
  );
}
