import { useEffect, useState } from 'react';
import type { NoteStore } from '../../anki/noteService';
import { studyDayKey, studyDayStart } from '../../core/day';
import { introducedTodayCards } from '../../core/queue';
import type { Card } from '../../core/types';
import { reviewWrites } from '../../core/writeQueue';
import type { AnkiLink } from '../../db/ankiLink';

/** What a cram's Next card needs of today's answers: the repo, which may or may not be linked to a collection. */
export type CramAnswersRepo = NoteStore & Partial<Pick<AnkiLink, 'ankiReviewLog'>>;

/** The cards first answered today, here or on another device (`introducedTodayCards`), loaded after any answer still being written. */
export async function loadIntroducedToday(repo: CramAnswersRepo, cards: Card[], now: Date, dayStartsAtHour: number): Promise<Set<string>> {
  await reviewWrites.idle();
  const since = studyDayStart(now, dayStartsAtHour);
  const [reviews, revlog] = await Promise.all([repo.listReviews(since), repo.ankiReviewLog?.(since) ?? []]);
  return introducedTodayCards({ cards, reviews, revlog, now, dayStartsAtHour });
}

/**
 * The cards first answered today, for a cram's Next card (`cramStarting`): read again when the cards change
 * or the study day does, and empty until they're read, so a card never offers more new words than are left.
 */
export function useCramIntroduced(repo: CramAnswersRepo, cards: Card[], now: Date, dayStartsAtHour: number): Set<string> {
  const [introduced, setIntroduced] = useState<Set<string>>(new Set());
  const day = studyDayKey(now, dayStartsAtHour);
  useEffect(() => {
    let live = true;
    loadIntroducedToday(repo, cards, now, dayStartsAtHour).then((s) => { if (live) setIntroduced(s); }, () => undefined);
    return () => { live = false; };
  }, [repo, cards, day, dayStartsAtHour]); // eslint-disable-line react-hooks/exhaustive-deps
  return introduced;
}
