import { useEffect, useState } from 'react';
import { DAY_STARTS_AT_HOUR } from '../../core/config';
import { addCalendarDays } from '../../core/day';
import { RECENT_DAYS } from '../../core/listenWords';
import type { ReaderText } from '../../reader/api';
import { heardWords, NO_HEARD, startedNotes, type Heard } from '../../reader/heardWords';
import { spokenLanguage } from '../../reader/languages';
import { useApp } from '../AppContext';

/**
 * Heard in the wild's words for a video or an episode (src/reader/heardWords.ts), read from the
 * collection on the phone once the text is open, so a word answered a minute ago counts. None while
 * reading, for a language the deck has no cards in, and on a failed read. Reads only.
 */
export function useHeardWords(text: ReaderText | null): Heard & { dayStartsAtHour: number } {
  const { repo } = useApp();
  const [heard, setHeard] = useState<Heard & { dayStartsAtHour: number }>({ ...NO_HEARD, dayStartsAtHour: DAY_STARTS_AT_HOUR });
  const id = text?.id;
  const lines = text?.lines;
  const language = spokenLanguage(text?.language);
  useEffect(() => {
    setHeard((h) => ({ ...NO_HEARD, dayStartsAtHour: h.dayStartsAtHour }));
    if (!lines || !language) return;
    let live = true;
    const since = addCalendarDays(new Date(), -RECENT_DAYS);
    Promise.all([repo.listNotes(), repo.listCards(), repo.listReviews(since), repo.collectionSettings()]).then(([notes, cards, reviews, settings]) => {
      if (!live) return;
      setHeard({ ...heardWords(lines, notes, startedNotes(cards, reviews), language), dayStartsAtHour: settings.dayStartsAtHour });
    }, () => undefined);
    return () => { live = false; };
    // The text's id, not its object: translating again reads the text anew with the same words.
  }, [repo, id, language]); // eslint-disable-line react-hooks/exhaustive-deps
  return heard;
}
