import React, { useState } from 'react';
import { View } from 'react-native';
import type { CramReadiness, PracticeLine } from '../../core/cram';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Divider, Group, Icon, Meter, Text } from '../kit';
import { MIN_TAP, radius, space, type, useTheme } from '../theme';

/** A line of the cram, with where it stands: ready, missed in the last round, or still to practice. */
export interface LineStanding { line: PracticeLine; state: 'ready' | 'missed' | 'todo' }

/**
 * Where the cram's practice stands, on its Next card: a bar of the share that's ready (`practiceProgress`) and
 * under it how many are ready and the rest (`cramReadiness`). By word: the words started but still to practice and
 * the ones never started. By line: the lines still to practice. Counts of none are left out, so a cram with
 * everything ready says only that. On paper.
 */
export function CramReadinessMeter({ readiness }: { readiness: CramReadiness }) {
  const c = useTheme();
  const { unit, total, solid, toPractice, unseen } = readiness;
  const parts = [
    { key: 'solid', text: `${solid} ready`, ink: c.goodInk },
    ...(toPractice ? [{ key: 'practice', text: `${toPractice} to practice`, ink: c.warningInk }] : []),
    ...(unseen ? [{ key: 'new', text: `${unseen} new to start`, ink: c.countNew }] : []),
  ];
  return (
    <View style={{ gap: space.xs + 2 }}>
      <Meter value={total ? solid / total : 0} color={c.good} label={`${solid} of ${total} ${unit === 'line' ? 'lines' : 'words'} ready`} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space.m }}>
        {parts.map((p) => <Text key={p.key} style={{ ...type.footnote, fontWeight: '600', color: p.ink }}>{p.text}</Text>)}
      </View>
    </View>
  );
}

/** Show the lines, first on a cram's sheet: a row that opens to each line of the cram, with a dot for where it stands. */
export function CramLines({ lines }: { lines: LineStanding[] }) {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const dot = (state: LineStanding['state']) => (state === 'ready' ? c.good : state === 'missed' ? c.danger : c.warning);
  return (
    <Group>
      <HoverPressable
        onPress={() => { haptic.tap(); setOpen(!open); }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({ minHeight: MIN_TAP, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l, paddingVertical: space.s, backgroundColor: pressed ? c.fill : 'transparent' })}
      >
        <Text style={{ ...type.body, color: c.text, flex: 1 }}>{open ? 'Hide the lines' : `Show the ${lines.length === 1 ? 'line' : `${lines.length} lines`}`}</Text>
        <Icon name={open ? 'chevron.up' : 'chevron.down'} size={14} color={c.textTertiary} weight="semibold" />
      </HoverPressable>
      {(open ? lines : []).map(({ line, state }) => (
        <View
          key={line.id}
          accessible
          accessibilityLabel={`${line.text}, ${line.english}. ${state === 'ready' ? 'Ready' : state === 'missed' ? 'Missed last time' : 'To practice'}.`}
          style={{ flexDirection: 'row', gap: space.s, paddingVertical: space.s, paddingHorizontal: space.l }}
        >
          <Divider inset={space.l} />
          <View style={{ width: 8, height: 8, marginTop: space.s, borderRadius: radius.pill, backgroundColor: dot(state) }} />
          <View style={{ flex: 1 }}>
            <Text style={{ ...type.body, color: c.text }}>{line.text}</Text>
            <Text style={{ ...type.footnote, color: c.textSecondary }}>{line.kind === 'answer' && line.question ? `${line.question.english} ${line.english}` : line.english}</Text>
          </View>
        </View>
      ))}
    </Group>
  );
}
