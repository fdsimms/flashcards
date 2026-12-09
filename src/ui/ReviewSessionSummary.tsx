import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { sessionSummary, type AnswerRecord } from '../core/session';
import { durationText } from '../core/stats';
import { secondsPerCard } from '../core/todaySummary';
import { hairline, radius, smooth, space, useTheme } from './theme';
import { Figure } from './Figure';

/** What this session did, shown when the queue is empty: cards answered, time, and how many were Again. */
export function SessionSummary({ history, delay = 0 }: { history: AnswerRecord[]; delay?: number }) {
  return <SessionTiles {...sessionSummary(history)} delay={delay} />;
}

/** The tiles themselves, for a session that isn't a list of `AnswerRecord`s (WaniKani's `unit` is "item"). */
export function SessionTiles({ answered, again, takenMs, delay = 0, unit = 'card', againLabel = 'Again' }: {
  answered: number; again: number; takenMs: number; delay?: number; unit?: string; againLabel?: string;
}) {
  const c = useTheme();
  const pace = secondsPerCard(answered, takenMs);
  // The counts roll up from 0 once the summary has appeared (the end of a session is a small payoff).
  const [counting, setCounting] = useState(false);
  useEffect(() => { const t = setTimeout(() => setCounting(true), delay + 80); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const tile = (value: string | number, label: string) => (
    <Figure centered value={typeof value === 'number' && !counting ? 0 : value} label={label} style={{ flex: 1 }} />
  );
  return (
    <View
      accessible
      accessibilityLabel={`This session: ${answered} ${answered === 1 ? unit : `${unit}s`}, ${durationText(takenMs)}${pace ? `, ${pace} seconds per ${unit}` : ''}, ${again} ${againLabel === 'Again' ? 'answered Again' : againLabel.toLowerCase()}`}
      style={{ flexDirection: 'row', alignSelf: 'stretch', marginTop: space.xl, paddingVertical: space.l, borderRadius: radius.l, ...smooth, backgroundColor: c.surface, borderWidth: hairline, borderColor: c.border }}
    >
      {tile(answered, answered === 1 ? unit : `${unit}s`)}
      {tile(durationText(takenMs), 'studying')}
      {pace ? tile(`${pace} s`, `per ${unit}`) : null}
      {tile(again, againLabel)}
    </View>
  );
}
