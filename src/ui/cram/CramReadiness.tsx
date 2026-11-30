import React from 'react';
import { Text, View } from 'react-native';
import type { CramReadiness } from '../../core/cram';
import { Card, Meter } from '../kit';
import { radius, space, type, useTheme } from '../theme';

/**
 * Where the cram's words stand, between its stage track and its Next card: a bar of the share that's solid
 * (`practiceProgress`) and a legend with the rest, the words started but still to practice and the ones never
 * started (`cramReadiness`). Counts of none are left out of the legend, so a cram with everything solid says only that.
 */
export function CramReadinessCard({ readiness }: { readiness: CramReadiness }) {
  const c = useTheme();
  const { total, solid, toPractice, unseen } = readiness;
  const parts = [
    { key: 'solid', text: `${solid} solid`, fill: c.good, ink: c.goodInk },
    ...(toPractice ? [{ key: 'practice', text: `${toPractice} to practice`, fill: c.warning, ink: c.warningInk }] : []),
    ...(unseen ? [{ key: 'new', text: `${unseen} new to start`, fill: c.countNew, ink: c.countNew }] : []),
  ];
  return (
    <Card>
      <Meter value={total ? solid / total : 0} color={c.good} label={`${solid} of ${total} words solid`} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m, rowGap: space.xs }}>
        {parts.map((p) => (
          <View key={p.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
            <View style={{ width: 8, height: 8, borderRadius: radius.pill, backgroundColor: p.fill }} />
            <Text style={{ ...type.footnote, color: p.ink }}>{p.text}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}
