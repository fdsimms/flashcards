import type { SFSymbol } from 'expo-symbols';
import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { selectedText } from '../core/selection';
import { Button, Icon, Tappable, Text, TextButton } from './kit';
import { radius, smooth, space, type, useTheme } from './theme';

export interface SelectAction { label: string; /** Drawn as a tile, the symbol over the label. */ icon?: SFSymbol; hint?: string; destructive?: boolean; /** Under way: a spinner in place of its symbol, and nothing else can be started. */ busy?: boolean; onPress: () => void }

/**
 * The bar at the bottom of a list in Select mode (the screen's `footer`): how many rows are picked,
 * Select all or Deselect all, and what to do with them. An action does nothing until a row is picked.
 * `status` is a line saying what the last action did, with Undo for it when it can be taken back.
 */
export function SelectBar({ count, total, onSelectAll, onClear, actions, status }: {
  count: number;
  total: number;
  onSelectAll: () => void;
  onClear: () => void;
  actions: SelectAction[];
  status?: { text: string; onUndo?: () => void };
}) {
  const c = useTheme();
  const all = count > 0 && count === total;
  const working = actions.some((a) => a.busy);
  return (
    <View style={{ gap: space.m }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ ...type.headline, color: c.text }}>{selectedText(count)}</Text>
        <TextButton label={all ? 'Deselect all' : 'Select all'} onPress={all ? onClear : onSelectAll} />
      </View>
      {status ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.s }}>
          <Text accessibilityLiveRegion="polite" style={{ ...type.subhead, color: c.goodInk, flex: 1 }}>{status.text}</Text>
          {status.onUndo ? <TextButton label="Undo" onPress={status.onUndo} /> : null}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: space.s }}>
        {actions.map((a) => (a.icon ? <ActionTile key={a.label} action={a} icon={a.icon} disabled={count === 0 || working} /> : (
          <Button
            key={a.label}
            size="small"
            variant={a.destructive ? 'destructive' : 'secondary'}
            label={a.label}
            hint={a.hint}
            disabled={count === 0 || working}
            busy={a.busy}
            onPress={a.onPress}
            style={{ flex: 1 }}
          />
        )))}
      </View>
    </View>
  );
}

/** One of four or so things to do in one row on a phone, where a wide button's label wouldn't fit. */
function ActionTile({ action, icon, disabled }: { action: SelectAction; icon: SFSymbol; disabled: boolean }) {
  const c = useTheme();
  const ink = action.destructive ? c.danger : c.text;
  return (
    <Tappable
      onPress={action.onPress}
      disabled={disabled}
      restOpacity={disabled && !action.busy ? 0.45 : 1}
      accessibilityRole="button"
      accessibilityLabel={action.label}
      accessibilityHint={action.hint}
      accessibilityState={{ disabled, busy: !!action.busy }}
      style={{ flex: 1, minHeight: 58, alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingVertical: space.s, paddingHorizontal: 2, borderRadius: radius.l, ...smooth, backgroundColor: action.destructive ? c.dangerFill : c.fill }}
    >
      {/* Both are 20 points square, so the tile keeps its size. */}
      {action.busy ? <ActivityIndicator size="small" color={ink} /> : <Icon name={icon} size={20} color={ink} weight="semibold" />}
      <Text style={{ ...type.footnote, fontWeight: '600', color: ink, textAlign: 'center' }}>{action.label}</Text>
    </Tappable>
  );
}
