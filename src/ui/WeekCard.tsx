import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { shiftWeek, studyWeekStart, weekKey, weekRange } from '../core/week';
import { useApp } from './AppContext';
import { sendMisses } from './missSync';
import { Banner } from './kit';
import { Reveal } from './motion';
import { useTheme } from './theme';
import { useStudyToday } from './vacationPrefs';
import { useWeekState } from './weekStorage';

/**
 * Today's card for the weekly review (src/core/week.ts): from Monday's study day, the week just finished
 * is ready, until its review is opened. Shown only when cards were studied in it.
 */
export function WeekCard() {
  const c = useTheme();
  const { repo, reader } = useApp();
  const { today, dayStartsAtHour } = useStudyToday();
  const weekState = useWeekState();
  const last = shiftWeek(studyWeekStart(new Date(), dayStartsAtHour), -1, dayStartsAtHour);
  const key = weekKey(last);
  const [studied, setStudied] = useState<{ key: string; any: boolean } | null>(null);
  const unseen = !!weekState && weekState.seen !== key;
  // The phone's misses, sent while Today shows, so the weekly review and Claude's weekly_review have them.
  useEffect(() => { if (reader.api) void sendMisses(reader.api, repo); }, [reader.api, repo, today]);

  useEffect(() => {
    if (!unseen || studied?.key === key) return;
    let live = true;
    const end = shiftWeek(last, 1, dayStartsAtHour).getTime();
    Promise.all([repo.listReviews(last), repo.ankiReviewLog(last)]).then(
      ([reviews, revlog]) => {
        const any = reviews.some((r) => Date.parse(r.reviewedAt) < end) || revlog.some((r) => r.id < end);
        if (live) setStudied({ key, any });
      },
      () => undefined,
    );
    return () => { live = false; };
  }, [unseen, key, today, repo]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!unseen || studied?.key !== key || !studied.any) return null;
  return (
    <Reveal>
      <Banner
        icon="calendar"
        iconColor={c.accent}
        title={`Your week: ${weekRange(last)}`}
        hint="Words learned, your time and what you missed most, and a focus for this week."
        onPress={() => router.push('/week')}
        accessibilityHint="Opens the weekly review"
      />
    </Reveal>
  );
}
