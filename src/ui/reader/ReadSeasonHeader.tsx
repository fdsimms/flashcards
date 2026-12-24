import React from 'react';
import { View } from 'react-native';
import { haptic } from '../haptics';
import { Icon, Tappable, Text } from '../kit';
import { space, type, useTheme } from '../theme';

/** A season's title on a story's page, with what's read in it. With several seasons, tapping it folds or opens the season (`onToggle`). */
export function ReadSeasonHeader({ title, summary, open, onToggle }: { title: string; summary: string; open: boolean; onToggle?: () => void }) {
  const c = useTheme();
  const words = (
    <>
      <Text accessibilityRole={onToggle ? undefined : 'header'} style={{ ...type.sheetTitle, color: c.text, flex: 1 }}>{title}</Text>
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{summary}</Text>
    </>
  );
  const row = { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingVertical: space.s } as const;
  if (!onToggle) return <View style={row}>{words}</View>;
  return (
    <Tappable
      onPress={() => { haptic.tap(); onToggle(); }}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${title}. ${summary}`}
      accessibilityHint={open ? 'Hides its episodes' : 'Shows its episodes'}
      scaleTo={1}
      style={row}
    >
      {words}
      <Icon name={open ? 'chevron.up' : 'chevron.down'} size={14} color={c.textTertiary} weight="semibold" />
    </Tappable>
  );
}
