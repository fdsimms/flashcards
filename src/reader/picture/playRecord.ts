// How each role-play with the tutor went (play.ts), and when it's worth doing again: sooner after one that needed help, later each
// time it goes well (the owner's choice, 2 January 2027). It's a timing of its own, and never reaches a card. Pure, so it's tested.
import { dayKeyOf, studyDayStart } from '../../core/day';
import type { Language, SituationFeedback } from '../api';
import { linesRight } from '../notMistake';
import type { Chat } from '../situations';
import { fixesWent, goalsDone, type RolePlay } from './play';

/** The last time a place was played, and what it was like. */
export interface PlayDone {
  language: Language;
  /** What was asked for, which the next one is written from, and the place Claude made of it. */
  place: string;
  title: string;
  /** When it was finished, in ms since the epoch. */
  at: number;
  /** How many of its goals got done, and of the learner's lines were right. */
  goals: number;
  done: number;
  lines: number;
  right: number;
  /** Lines gone over that weren't put right without help. */
  helped: number;
  /** How many times in a row it has gone well, this one included. */
  streak: number;
  /** The same before this time, to count it from again when this one is put right. */
  before: number;
}
export type Went = 'help' | 'nearly' | 'own';

const DAY_MS = 24 * 60 * 60 * 1000;
/** In how many days it comes back: after one that needed help, one that nearly went well, and each time in a row it did. */
const AFTER: Record<Exclude<Went, 'own'>, number> = { help: 1, nearly: 4 }, WELL = [9, 21, 45] as const;
/** The share of lines right that counts as going well, and as nearly. */
const WELL_RIGHT = 0.8, NEARLY_RIGHT = 0.5;
/** Played again this soon, going well counts once: it's the same lesson, fresh in mind. */
const SOON_MS = DAY_MS / 2;
/** The most places kept; the ones longest ago go. */
export const PLAYS_KEPT = 60;

/** How one went: everything got done with most of it right and no help, or most of it. */
export function wentIn(p: Pick<PlayDone, 'goals' | 'done' | 'lines' | 'right' | 'helped'>): Went {
  const right = p.lines ? p.right / p.lines : 0;
  if (p.done >= p.goals && right >= WELL_RIGHT && !p.helped) return 'own';
  return p.done * 2 >= p.goals && right >= NEARLY_RIGHT && p.helped < 2 ? 'nearly' : 'help';
}
export const WENT: Record<Went, string> = { help: 'With help', nearly: 'Getting there', own: 'On your own' };

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const same = (p: Pick<PlayDone, 'language' | 'place'>, language: Language, place: string) => p.language === language && sameText(p.place, place);

/** When it's worth doing again. */
export const dueAt = (p: PlayDone): number => { const went = wentIn(p); return p.at + (went === 'own' ? WELL[Math.min(p.streak, WELL.length) - 1] ?? WELL[0] : AFTER[went]) * DAY_MS; };

/** One just finished, `before` being the last time it was played. */
export function playDone(chat: Pick<Chat, 'lines' | 'language'>, p: RolePlay, feedback: Pick<SituationFeedback, 'lines'>, now: number, before?: PlayDone): PlayDone {
  const one = {
    language: chat.language, place: p.place, title: p.title, at: now, goals: p.goals.length, done: goalsDone(chat, p).length,
    lines: feedback.lines.length, right: linesRight(feedback), helped: fixesWent(chat, p).filter((f) => f.how === 'help').length,
  };
  return counted({ ...one, before: before?.streak ?? 0 });
}
const counted = (one: Omit<PlayDone, 'streak'>): PlayDone => ({ ...one, streak: wentIn(one) === 'own' ? one.before + 1 : 0 });

/**
 * The record with one on top. `instead`: when it was kept before, for one that has gone on since or been corrected, which counts once:
 * the streak is then the one from before that time. One that has been played again since is left as it is.
 */
export function withPlayed(all: readonly PlayDone[], chat: Pick<Chat, 'lines' | 'language'>, p: RolePlay, feedback: Pick<SituationFeedback, 'lines'>, now: number, instead?: number): PlayDone[] {
  const last = all.find((x) => same(x, chat.language, p.place));
  if (last && last.at > now) return [...all];
  const before = last && (last.at === instead || now - last.at < SOON_MS) ? { ...last, streak: last.before } : last;
  return [playDone(chat, p, feedback, now, before), ...all.filter((x) => x !== last)].slice(0, PLAYS_KEPT);
}

/** With the one from `at` counted again: a line in it was said to be no mistake, or that was taken back. */
export const withPlayRight = (all: readonly PlayDone[], at: number, feedback: Pick<SituationFeedback, 'lines'>): PlayDone[] => all.map((p) => (p.at === at ? counted({ ...p, right: linesRight(feedback) }) : p));

/** A language's, the one due soonest first. */
export const playsIn = (all: readonly PlayDone[], language: Language): PlayDone[] => all.filter((p) => p.language === language).sort((a, b) => dueAt(a) - dueAt(b));

/** When it comes back, as a row says it: Today, Tomorrow, Monday, In 9 days, In 2 weeks. */
export function dueSaid(p: PlayDone, now: Date, dayStartsAtHour: number): string {
  const start = (d: Date) => studyDayStart(d, dayStartsAtHour), due = start(new Date(dueAt(p)));
  const days = Math.round((Date.parse(`${dayKeyOf(due)}T12:00`) - Date.parse(`${dayKeyOf(start(now))}T12:00`)) / DAY_MS);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days < 7) return due.toLocaleDateString('en-US', { weekday: 'long' });
  return days < 14 ? `In ${days} days` : `In ${Math.round(days / 7)} weeks`;
}

/** The record as it was saved, leaving out what can't be read. */
export function readPlays(v: unknown): PlayDone[] {
  return (Array.isArray(v) ? v : []).flatMap((x): PlayDone[] => {
    const p = x as Partial<PlayDone> | null, n = (k: keyof PlayDone) => { const val = p?.[k]; return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : 0; };
    return p && typeof p.language === 'string' && typeof p.place === 'string' && p.place && typeof p.title === 'string' && p.title && typeof p.at === 'number'
      ? [{ language: p.language, place: p.place, title: p.title, at: p.at, goals: n('goals'), done: n('done'), lines: n('lines'), right: n('right'), helped: n('helped'), streak: n('streak'), before: n('before') }] : [];
  });
}
