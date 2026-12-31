import React, { useEffect, useRef } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { upcomingLessons, upcomingReviews } from '../wanikani/upcoming';
import { Card, Meter, Text } from './kit';
import { space, type, useTheme } from './theme';
import { FORCED_AGAIN_MS } from './useWaniKaniStats';
import type { WaniKaniState } from './useWaniKani';

/** The text size past which each bar takes a line of its own. */
const STACK_FONT_SCALE = 1.35;

/**
 * "Coming up" on WaniKani's done screen: when the next reviews arrive and the lessons still to do.
 * A row's bar is the total waiting by then, its new batch in green (the owner picked bars over a
 * table and a timeline, 31 December 2026).
 * `lessonsOffered` leaves the lessons line out when the screen already offers them.
 */
export function WaniKaniUpcoming({ wanikani, lessonsOffered }: { wanikani: WaniKaniState; lessonsOffered: boolean }) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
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
  const showReviews = reviews.rows.length > 0 || reviews.none;
  if (!showReviews && !lessons) return null;
  const number = { ...type.body, fontVariant: ['tabular-nums' as const] };
  // Every bar is drawn against the most that will be waiting by the last row.
  const most = reviews.rows[reviews.rows.length - 1]?.total ?? 0;
  // With large text the columns leave a bar no room beside them, so it goes under its row.
  const stacked = fontScale > STACK_FONT_SCALE;

  return (
    <View style={{ alignSelf: 'stretch', marginTop: space.l, gap: space.s }}>
      {showReviews ? (
        <Card>
          <Text style={{ ...type.headline, color: c.text }}>Coming up</Text>
          {reviews.rows.map((r, i) => {
            const time = r.at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
            const when = r.tomorrow ? `Tomorrow ${time}` : time;
            const bar = (
              <Meter
                value={r.total / most}
                color={c.countDue}
                before={{ value: (r.total - r.count) / most, color: c.textTertiary }}
                style={stacked ? undefined : { flex: 1 }}
              />
            );
            return (
              <React.Fragment key={r.at.getTime()}>
                {i === 0 || r.tomorrow !== reviews.rows[i - 1].tomorrow ? (
                  <Text accessibilityRole="header" style={{ ...type.overline, color: c.textSecondary }}>{r.tomorrow ? 'Tomorrow' : 'Today'}</Text>
                ) : null}
                <View accessible accessibilityLabel={`${when}: ${r.count} more ${r.count === 1 ? 'review' : 'reviews'}, ${r.total} total`} style={{ gap: space.xs }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                    <Text style={{ ...number, color: c.text, minWidth: 80 * fontScale, flex: stacked ? 1 : undefined }}>{time}</Text>
                    {stacked ? null : bar}
                    <Text style={{ ...number, fontWeight: '600', color: c.countDue, minWidth: 36 * fontScale, textAlign: 'right' }}>+{r.count.toLocaleString()}</Text>
                    <Text style={{ ...number, color: c.textSecondary, minWidth: 30 * fontScale, textAlign: 'right' }}>{r.total.toLocaleString()}</Text>
                  </View>
                  {stacked ? bar : null}
                </View>
              </React.Fragment>
            );
          })}
          {most ? <Text style={{ ...type.footnote, color: c.textSecondary }}>Bars show the total waiting by then</Text> : null}
          {reviews.more ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${reviews.more.toLocaleString()} more ${reviews.more === 1 ? 'review' : 'reviews'} later in the next 24 hours`}</Text> : null}
          {reviews.none ? <Text style={{ ...type.body, color: c.textSecondary }}>No reviews in the next 24 hours</Text> : null}
        </Card>
      ) : null}
      {lessons ? (
        <Card>
          <View accessible accessibilityLabel={`${lessons.label}: ${lessons.count}`} style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.m }}>
            <Text style={{ ...number, color: c.text, flex: 1 }}>{lessons.label}</Text>
            <Text style={{ ...number, fontWeight: '600', color: c.countNew }}>{lessons.count.toLocaleString()}</Text>
          </View>
        </Card>
      ) : null}
    </View>
  );
}
