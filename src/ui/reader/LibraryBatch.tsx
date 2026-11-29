import React from 'react';
import { Text, View } from 'react-native';
import { batchTotals, minutesText, skippedNote, type Checked } from '../../reader/library';
import { costText } from '../../reader/ownText';
import { Card, Help, Meter } from '../kit';
import { space, type, useTheme } from '../theme';

/**
 * What a batch of episodes or videos would give, checked and not yet added (docs/read-and-listen/
 * architecture.md, "Playlists"): each one's length and how much of it is known, the total price of
 * translating them, and anything left out with the reason. Shared by the podcast and playlist screens.
 */
export function BatchReview({ checked, skipped }: { checked: readonly Checked[]; skipped: readonly { title: string; why: string }[] }) {
  const c = useTheme();
  const totals = batchTotals(checked);
  const left = skippedNote(skipped);
  return (
    <>
      <Card style={{ gap: space.s }}>
        <Text style={{ ...type.overline, color: c.textSecondary }}>{`${totals.count} to prepare`}</Text>
        {checked.map((item) => (
          <View key={item.key} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
            <Text style={{ ...type.subhead, color: c.text, flex: 1 }}>{item.title}</Text>
            <Text style={{ ...type.subhead, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{`${Math.round(item.coverage * 100)}% known`}</Text>
          </View>
        ))}
      </Card>
      <Card style={{ gap: space.xs }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
          <Text style={{ ...type.subhead, color: c.text, flex: 1 }}>{`${minutesText(totals.seconds)}, translating`}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{costText(totals.costUsd)}</Text>
        </View>
        <Help>They're made one after another in the background and show on your shelf as each one is ready. One that is already there isn't made again.</Help>
      </Card>
      {left ? <Help>{left}</Help> : null}
    </>
  );
}

/** How far a batch has got, while it checks or adds. */
export function BatchProgress({ label, done, total }: { label: string; done: number; total: number }) {
  const c = useTheme();
  return (
    <Card style={{ gap: space.s }}>
      <Text style={{ ...type.overline, color: c.textSecondary }}>{label}</Text>
      <Meter value={total ? done / total : 0} color={c.accent} label={`${done} of ${total}`} />
      <Help>{`${done} of ${total}`}</Help>
    </Card>
  );
}
