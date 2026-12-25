import React from 'react';
import { View } from 'react-native';
import type { SkillRow } from '../tools/skills';
import { HeaderAction, Icon, Meter, Text } from './kit';
import { hairline, space, type, useTheme } from './theme';

/**
 * One drill step's row on a Skills list (Skill cards, Sentence frames): its title, what it is waiting for or
 * when it is next due, and a bar, a lock, a check or the Stop practicing / Start again button at the end.
 */
export function SkillRowView({ row, first, changing, onAction }: { row: SkillRow; first: boolean; /** The note being stopped or started again, whose button spins. */ changing?: string; onAction?: (noteId: string, stop: boolean) => void }) {
  const c = useTheme();
  return (
    <View accessible={!row.action} accessibilityLabel={`${row.title}. ${row.detail}${row.meter !== undefined ? `. ${row.meter} percent` : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, borderTopWidth: first ? 0 : hairline, borderTopColor: c.border }}>
      <View style={{ flex: 1, gap: space.xs }}>
        <Text style={{ ...type.body, color: row.locked || row.covered || row.action?.kind === 'start' ? c.textSecondary : c.text }}>{row.title}</Text>
        <Text style={{ ...type.footnote, color: row.clean ? c.goodInk : c.textSecondary }}>{row.detail}</Text>
      </View>
      {row.action && onAction ? (
        <HeaderAction
          label={row.action.kind === 'stop' ? 'Stop practicing' : 'Start again'}
          accessibilityLabel={`${row.action.kind === 'stop' ? 'Stop practicing' : 'Start again'}: ${row.title}`}
          busy={changing === row.action.noteId}
          onPress={() => onAction(row.action!.noteId, row.action!.kind === 'stop')}
        />
      ) : row.covered ? <Icon name="checkmark" size={14} color={c.textTertiary} /> : row.locked ? <Icon name="lock" size={14} color={c.textTertiary} /> : row.meter !== undefined ? (
        <Meter width={64} value={row.meter / 100} color={row.meter >= 80 ? c.good : c.warning} />
      ) : null}
    </View>
  );
}
