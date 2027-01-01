import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { overdueReviews, parseCatchUp, resolveCatchUp, type CatchUpLimit, type CatchUpPrefs } from '../core/catchUp';
import { addCalendarDays, studyDayKey, studyDayStart } from '../core/day';
import { answerTimes, DEFAULT_REVIEW_SECONDS, MIN_BORROWED } from '../core/dailyGoal';
import { PASS_RATE_DAYS } from '../core/forecast';
import { skillCardIds } from '../core/skillTag';
import { answersFrom } from '../core/stats';
import { activeMode } from '../core/vacation';
import type { Card, Note } from '../core/types';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { loadVacation } from './vacationPrefs';

/**
 * Catching up's phone side (src/core/catchUp.ts has the rules): the setting and whether it's under way, kept in the
 * Keychain like vacation's, so it stays out of a backup and never reaches Anki.
 */

const KEY = 'catchUp.prefs';

let current: CatchUpPrefs | undefined;
const listeners = new Set<(prefs: CatchUpPrefs) => void>();
/** Told only when the user changes something, which is when the decks need counting again. */
const changed = new Set<() => void>();

async function load(): Promise<CatchUpPrefs> {
  const read = current ?? parseCatchUp(await SecureStore.getItemAsync(KEY).catch(() => null));
  current ??= read;
  return current;
}

/** Saves what the user chose (throwing when the Keychain won't take it), then tells everything showing it. */
export async function saveCatchUp(prefs: CatchUpPrefs): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(prefs));
  current = prefs;
  for (const l of listeners) l(prefs);
  for (const l of changed) l();
}

/** What `queueInput` applies now, for the deck list, Review and Stats alike. */
export async function loadCatchUpLimit(repo: Repo & AnkiLink, data: { notes: Iterable<Note>; cards: Card[]; now: Date; dayStartsAtHour: number }): Promise<CatchUpLimit | undefined> {
  const { cards, now, dayStartsAtHour: h } = data;
  const before = await load();
  if (!before.on && before.activeDay === undefined) return undefined;
  const today = studyDayKey(now, h);
  // What a review takes is worked out once a day: it reads a month of answers.
  let timed: Pick<CatchUpPrefs, 'seconds' | 'secondsDay'> | undefined;
  if (before.secondsDay !== today) {
    const since = addCalendarDays(studyDayStart(now, h), -PASS_RATE_DAYS);
    const [reviews, revlog] = await Promise.all([repo.listReviews(since), repo.ankiReviewLog(since)]);
    const times = answerTimes(answersFrom({ revlog, reviews, cards }), now, h);
    timed = { seconds: times.reviews >= MIN_BORROWED ? times.reviewSecs : DEFAULT_REVIEW_SECONDS, secondsDay: today };
  }
  const vacation = await loadVacation();
  // Read again: a setting may have been saved while the answers were read.
  const prefs = { ...(await load()), ...timed };
  const resolved = resolveCatchUp(prefs, {
    overdue: overdueReviews(cards, skillCardIds([...data.notes], cards), now, h),
    seconds: prefs.seconds ?? DEFAULT_REVIEW_SECONDS, now, dayStartsAtHour: h, onVacation: activeMode(vacation, today) !== 'off',
  });
  if (resolved.prefs.activeDay !== before.activeDay || timed) {
    current = resolved.prefs;
    await SecureStore.setItemAsync(KEY, JSON.stringify(current)).catch(() => undefined);
    for (const l of listeners) l(current);
  }
  return resolved.limit;
}

/** The setting as it is now, following every save; undefined until it's been read. */
export function useCatchUpPrefs(): CatchUpPrefs | undefined {
  const [prefs, setPrefs] = useState<CatchUpPrefs | undefined>(current);
  useEffect(() => {
    let live = true;
    load().then((p) => { if (live) setPrefs(p); });
    listeners.add(setPrefs);
    return () => { live = false; listeners.delete(setPrefs); };
  }, []);
  return prefs;
}

/** Counts the deck list again whenever the setting is saved (AppContext calls this in one line). */
export function useCatchUpRefresh(refresh: () => Promise<void>): void {
  useEffect(() => {
    const l = () => { refresh(); };
    changed.add(l);
    return () => { changed.delete(l); };
  }, [refresh]);
}

/** What Today's card says, as the deck list last counted it; undefined while not catching up. */
export interface CatchUpStatus { waiting: number; lifted: boolean }
let status: CatchUpStatus | undefined;
const statusListeners = new Set<(s: CatchUpStatus | undefined) => void>();

export function publishCatchUp(next: CatchUpStatus | undefined): void {
  status = next;
  for (const l of statusListeners) l(next);
}

export function useCatchUpStatus(): CatchUpStatus | undefined {
  const [s, setS] = useState(status);
  useEffect(() => {
    statusListeners.add(setS);
    setS(status);
    return () => { statusListeners.delete(setS); };
  }, []);
  return s;
}
