import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SAVED_LABEL, type SavedState } from '../../reader/downloads';
import { Icon, Text } from '../kit';
import { space, type, useTheme } from '../theme';

/**
 * Whether a shelf text is kept on the phone for offline (src/reader/downloads.ts), the way iOS
 * shows a download: a filled arrow once it's on this iPhone, a spinner while it saves, an outlined
 * arrow while it isn't saved yet. Not a button: texts download by themselves. `labeled` writes
 * the state beside the mark, for the one place there's room (the series card), since a bare
 * spinner doesn't say what it's waiting for.
 */
export function SavedMark({ state, labeled }: { state: SavedState; labeled?: boolean }) {
  const c = useTheme();
  const mark = (
    <View style={{ width: 22, alignItems: 'center' }}>
      {state === 'saving'
        ? <ActivityIndicator size="small" color={c.textSecondary} />
        : <Icon name={state === 'saved' ? 'arrow.down.circle.fill' : 'arrow.down.circle'} size={20} color={c.textSecondary} />}
    </View>
  );
  if (!labeled) return <View accessible accessibilityLabel={SAVED_LABEL[state]}>{mark}</View>;
  return (
    <View accessible accessibilityLabel={SAVED_LABEL[state]} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      {mark}
      <Text style={{ ...type.subhead, color: c.textSecondary, flexShrink: 1 }}>{SAVED_LABEL[state]}</Text>
    </View>
  );
}
