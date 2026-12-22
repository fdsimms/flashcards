import { useEffect, useState } from 'react';
import { DEFAULT_NEW_SECONDS, DEFAULT_REVIEW_SECONDS, studyPace, type StudyPace } from '../core/dailyGoal';
import { PASS_RATE_DAYS } from '../core/forecast';
import { answersFrom, calendarStart } from '../core/stats';
import type { Card, Note } from '../core/types';
import { reviewWrites } from '../core/writeQueue';
import type { AppRepo } from './AppContext';

/**
 * How long a review and a new word take the learner in `deck` (`studyPace`), from the answers of the last month,
 * for Today's plan. Undefined until it's read. Read once a study day for a deck, and only while `wanted`: the
 * day's plan is kept once made, so most of the time nobody asks. When it can't be read it's the defaults, so
 * a plan is still made.
 */
export function useStudyPace(repo: AppRepo, deck: string | undefined, collection: { notes: Note[]; cards: Card[]; loaded: boolean }, { day, dayStartsAtHour, wanted }: { day: string; dayStartsAtHour: number; wanted: boolean }): StudyPace | undefined {
  const [pace, setPace] = useState<{ deck: string; day: string; seconds: StudyPace }>();
  const known = !!pace && pace.deck === deck && pace.day === day;
  const { notes, cards, loaded } = collection;
  useEffect(() => {
    if (!deck || !loaded || !wanted || known) return undefined;
    let live = true;
    const now = new Date();
    const since = calendarStart(now, dayStartsAtHour, PASS_RATE_DAYS);
    reviewWrites.idle()
      .then(() => Promise.all([repo.listReviews(since), repo.ankiReviewLog(since)]))
      .then(([reviews, revlog]) => studyPace({ notes, cards }, deck, answersFrom({ revlog, reviews, cards }), now, dayStartsAtHour))
      .catch(() => ({ review: DEFAULT_REVIEW_SECONDS, new: DEFAULT_NEW_SECONDS }))
      .then((seconds) => { if (live) setPace({ deck, day, seconds }); });
    return () => { live = false; };
  }, [repo, deck, day, dayStartsAtHour, loaded, notes, cards, wanted, known]);
  return known ? pace.seconds : undefined;
}
