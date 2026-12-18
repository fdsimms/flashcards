import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { recallVsExpected, sessionSummary, type AnswerRecord } from '../core/session';
import { durationText } from '../core/stats';
import { secondsPerCard } from '../core/todaySummary';
import { hairline, radius, smooth, space, useTheme } from './theme';
import { Figure } from './Figure';

const percent = (share: number) => `${Math.round(share * 100)}%`;

/**
 * What this session did, shown when the queue is empty: cards answered, time, and how many were Again,
 * and under them the share of reviews recalled next to what FSRS predicted for those same reviews,
 * left out when there are too few of them for the gap to mean anything (`recallVsExpected`).
 */
export function SessionSummary({ history, delay = 0 }: { history: AnswerRecord[]; delay?: number }) {
  return <SessionTiles {...sessionSummary(history)} recall={recallVsExpected(history) ?? undefined} delay={delay} />;
}

/** The tiles themselves, for a session that isn't a list of `AnswerRecord`s (WaniKani's `unit` is "item"). */
export function SessionTiles({ answered, again, takenMs, recall, delay = 0, unit = 'card', againLabel = 'Again' }: {
  answered: number; again: number; takenMs: number; delay?: number; unit?: string; againLabel?: string;
  /** Recall on reviews, a second row of the card. */
  recall?: { reviews: number; recalled: number; expected: number };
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
      accessibilityLabel={`This session: ${answered} ${answered === 1 ? unit : `${unit}s`}, ${durationText(takenMs)}${pace ? `, ${pace} seconds per ${unit}` : ''}, ${again} ${againLabel === 'Again' ? 'answered Again' : againLabel.toLowerCase()}${recall ? `. Recall on ${recall.reviews} reviews: you recalled ${percent(recall.recalled)}, expected ${percent(recall.expected)}` : ''}`}
      style={{ alignSelf: 'stretch', marginTop: space.xl, borderRadius: radius.l, ...smooth, backgroundColor: c.surface, borderWidth: hairline, borderColor: c.border }}
    >
      <View style={{ flexDirection: 'row', paddingVertical: space.l }}>
        {tile(answered, answered === 1 ? unit : `${unit}s`)}
        {tile(durationText(takenMs), 'studying')}
        {pace ? tile(`${pace} s`, `per ${unit}`) : null}
        {tile(again, againLabel)}
      </View>
      {recall ? (
        <View style={{ flexDirection: 'row', paddingVertical: space.l, borderTopWidth: hairline, borderTopColor: c.border }}>
          <Figure centered value={percent(recall.recalled)} label="recalled" style={{ flex: 1 }} />
          <Figure centered value={percent(recall.expected)} label="expected" color={c.textSecondary} style={{ flex: 1 }} />
        </View>
      ) : null}
    </View>
  );
}
