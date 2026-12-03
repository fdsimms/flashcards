import React, { useState } from 'react';
import { Text, View } from 'react-native';
import type { CramReadiness, PracticeLine } from '../../core/cram';
import { withThaiLineHeight } from '../../core/script';
import { haptic } from '../haptics';
import { Card, Meter, TextButton } from '../kit';
import { radius, space, type, useTheme } from '../theme';

/** A line on the readiness card, with where it stands: ready, missed in the last round, or still to practice. */
export interface LineStanding { line: PracticeLine; state: 'ready' | 'missed' | 'todo' }

/**
 * Where the cram's practice stands, under its Next card: a bar of the share that's
 * ready (`practiceProgress`) and a legend with the rest (`cramReadiness`). By word: the words started but
 * still to practice and the ones never started. By line: the lines still to practice, and Show the lines opens
 * each line with a dot for where it stands, so the card stays short above the plan. Counts of none are left out of
 * the legend, so a cram with everything ready says only that.
 */
export function CramReadinessCard({ readiness, lines = [] }: { readiness: CramReadiness; lines?: LineStanding[] }) {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const { unit, total, solid, toPractice, unseen } = readiness;
  const byLine = unit === 'line';
  const parts = [
    { key: 'solid', text: `${solid} ${byLine ? 'ready' : 'solid'}`, fill: c.good, ink: c.goodInk },
    ...(toPractice ? [{ key: 'practice', text: `${toPractice} to practice`, fill: c.warning, ink: c.warningInk }] : []),
    ...(unseen ? [{ key: 'new', text: `${unseen} new to start`, fill: c.countNew, ink: c.countNew }] : []),
  ];
  const dot = (state: LineStanding['state']) => (state === 'ready' ? c.good : state === 'missed' ? c.danger : c.warning);
  return (
    <Card>
      <Meter value={total ? solid / total : 0} color={c.good} label={`${solid} of ${total} ${byLine ? 'lines ready' : 'words solid'}`} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m, rowGap: space.xs }}>
        {parts.map((p) => (
          <View key={p.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
            <View style={{ width: 8, height: 8, borderRadius: radius.pill, backgroundColor: p.fill }} />
            <Text style={{ ...type.footnote, color: p.ink }}>{p.text}</Text>
          </View>
        ))}
      </View>
      {lines.length ? (
        <TextButton
          chevron={open ? 'up' : 'down'}
          label={open ? 'Hide the lines' : `Show the ${lines.length === 1 ? 'line' : `${lines.length} lines`}`}
          onPress={() => { haptic.tap(); setOpen(!open); }}
          style={{ alignSelf: 'flex-start' }}
        />
      ) : null}
      {(open ? lines : []).map(({ line, state }) => (
        <View
          key={line.id}
          accessible
          accessibilityLabel={`${line.text}, ${line.english}. ${state === 'ready' ? 'Ready' : state === 'missed' ? 'Missed last time' : 'To practice'}.`}
          style={{ flexDirection: 'row', gap: space.s, paddingTop: space.s, borderTopWidth: 1, borderTopColor: c.border }}
        >
          <View style={{ width: 8, height: 8, marginTop: space.s, borderRadius: radius.pill, backgroundColor: dot(state) }} />
          <View style={{ flex: 1 }}>
            <Text style={{ ...withThaiLineHeight(type.body, line.text), color: c.text }}>{line.text}</Text>
            <Text style={{ ...type.footnote, color: c.textSecondary }}>{line.kind === 'answer' && line.question ? `${line.question.english} ${line.english}` : line.english}</Text>
          </View>
        </View>
      ))}
    </Card>
  );
}
