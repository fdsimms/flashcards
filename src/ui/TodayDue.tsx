import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { todayProgress } from '../core/todaySummary';
import { Text } from './kit';
import { RollingNumber, useReduceMotion } from './motion';
import { radius, space, type, useTheme } from './theme';
import { DUE_COLUMN } from './DeckCardRow';
import { DISCLOSURE } from './deckLayout';
import { SHEET_PAD } from './TableSheet';
import type { StudiedToday } from './useTodaySummary';

/**
 * Over the decks on Today's sheet: how far through today's cards the learner is and what they've studied,
 * with the totals across every deck when the rows under it don't already say them (`totals`).
 */
export function TodayDue({ due, fresh, studied, totals, toggleSlot }: { due: number; fresh: number; studied?: StudiedToday; totals: boolean; /** The rows keep room for a show/hide button at their right edge, so the total does too, over their counts. */ toggleSlot: boolean }) {
  const c = useTheme();
  const waiting = due + fresh;
  return (
    <View
      accessible
      accessibilityLabel={[waiting ? `Today: ${due} due, ${fresh} new` : 'Nothing is due today', ...(studied?.facts ?? [])].join('. ')}
      style={{ paddingHorizontal: SHEET_PAD, gap: space.s }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s, paddingRight: toggleSlot ? DISCLOSURE + space.xs : 0 }}>
        <Text style={{ ...type.sheetTitle, color: c.text, flex: 1 }}>{waiting ? 'Due today' : 'Studied today'}</Text>
        {totals && fresh ? <Text style={{ ...type.subhead, fontWeight: '700', color: c.countNew, fontVariant: ['tabular-nums'] }}>{`${fresh.toLocaleString()} new`}</Text> : null}
        {totals ? (
          <View style={{ minWidth: DUE_COLUMN, alignItems: 'flex-end' }}>
            <RollingNumber value={due} style={{ ...type.sheetTitle, color: due ? c.text : c.textDim, fontVariant: ['tabular-nums'] }} />
          </View>
        ) : null}
      </View>
      {studied ? (
        <>
          <ProgressTrack value={todayProgress(studied.answered, waiting)} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m, rowGap: space.xs }}>
            {studied.facts.map((fact) => <Text key={fact} style={{ ...type.footnote, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{fact}</Text>)}
          </View>
        </>
      ) : null}
    </View>
  );
}

/**
 * How far through today's cards: answers given against those plus what's still waiting
 * (`todayProgress`). Grows to a new value rather than jumping, at once when Reduce Motion is on.
 */
function ProgressTrack({ value }: { value: number }) {
  const c = useTheme();
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(value)).current;
  useEffect(() => {
    if (reduce) { v.setValue(value); return undefined; }
    const run = Animated.timing(v, { toValue: value, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    run.start();
    return () => run.stop();
  }, [value, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View accessible={false} style={{ height: space.s, borderRadius: radius.pill, backgroundColor: c.fill, overflow: 'hidden' }}>
      <Animated.View style={{ height: '100%', borderRadius: radius.pill, backgroundColor: c.countDue, width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
}
