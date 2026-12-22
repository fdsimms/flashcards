import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { upcomingLessons, upcomingReviews } from '../wanikani/upcoming';
import { Card, Text } from './kit';
import { hairline, space, type, useTheme } from './theme';
import { FORCED_AGAIN_MS } from './useWaniKaniStats';
import type { WaniKaniState } from './useWaniKani';

/**
 * "Coming up" on WaniKani's done screen: when the next reviews arrive and the lessons still to do.
 * `lessonsOffered` leaves the lessons line out when the screen already offers them.
 */
export function WaniKaniUpcoming({ wanikani, lessonsOffered }: { wanikani: WaniKaniState; lessonsOffered: boolean }) {
  const c = useTheme();
  // Read again as the screen appears, and once more when a read allows it: one made moments before the
  // session ended doesn't have the times its answers gave.
  const refresh = useRef(wanikani.refreshStats);
  refresh.current = wanikani.refreshStats;
  useEffect(() => {
    refresh.current();
    const again = setTimeout(() => refresh.current(), FORCED_AGAIN_MS);
    return () => clearTimeout(again);
  }, []);

  const { stats, prefs } = wanikani;
  const report = stats?.report;
  if (!stats || !report) return null;
  const reviews = upcomingReviews(report.upcoming, stats.savedAt, new Date(), wanikani.counts?.reviews ?? 0);
  const lessons = lessonsOffered ? null : upcomingLessons(wanikani.lessonsAvailable, prefs.newPerDay, wanikani.startedToday, wanikani.apprentice ?? 0, prefs.maxApprentice);
  if (!reviews.rows.length && !reviews.none && !lessons) return null;
  const number = { ...type.body, fontVariant: ['tabular-nums' as const] };

  return (
    <Card style={{ alignSelf: 'stretch', marginTop: space.l }}>
      <Text style={{ ...type.headline, color: c.text }}>Coming up</Text>
      {reviews.rows.map((r) => {
        const time = r.at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
        const when = r.tomorrow ? `Tomorrow ${time}` : time;
        return (
          <View key={r.at.getTime()} accessible accessibilityLabel={`${when}: ${r.count} more ${r.count === 1 ? 'review' : 'reviews'}, ${r.total} total`} style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.m }}>
            <Text style={{ ...number, color: c.text, flex: 1 }}>{when}</Text>
            <Text style={{ ...number, fontWeight: '600', color: c.countDue }}>+{r.count.toLocaleString()}</Text>
            <Text style={{ ...number, color: c.textSecondary, minWidth: 72, textAlign: 'right' }}>{r.total.toLocaleString()} total</Text>
          </View>
        );
      })}
      {reviews.more ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${reviews.more.toLocaleString()} more ${reviews.more === 1 ? 'review' : 'reviews'} later in the next 24 hours`}</Text> : null}
      {reviews.none ? <Text style={{ ...type.body, color: c.textSecondary }}>No reviews in the next 24 hours</Text> : null}
      {lessons ? (
        <View accessible accessibilityLabel={`${lessons.label}: ${lessons.count}`} style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.m, borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m }}>
          <Text style={{ ...number, color: c.text, flex: 1 }}>{lessons.label}</Text>
          <Text style={{ ...number, fontWeight: '600', color: c.countNew }}>{lessons.count.toLocaleString()}</Text>
        </View>
      ) : null}
    </Card>
  );
}
