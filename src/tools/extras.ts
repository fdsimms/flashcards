import { studyDayStart } from '../core/day';
import { needsSound } from '../core/quietMode';
import type { Language } from '../reader/api';
import { LANGUAGE_ORDER } from '../reader/languages';
import { liveMisses, markList, type Marks } from './marks';
import { TOOLS, type ToolId } from './tools';

/**
 * What Today's plan (plan.ts) knows of practice outside the cards: the drill to offer in a language,
 * picked from what's been missed lately, and what's been done (a drill's answers, a text read), so an
 * item ticks off wherever it was done. Pure, so it's tested; extrasStorage.ts keeps the state on the phone.
 *
 * This was Daily extras, a strip of its own on Today with its own settings, until Today's plan took
 * its place (30 November 2026): its drill picking and its record of what's done are what's left.
 * Nothing here touches a card: it never grades, schedules or writes anything.
 */

/**
 * The Practice tools the plan may offer as its drill: the ones that record their answers (marks.ts), so
 * the plan can see it was done, and that no deck covers. Time, dates, money and numbers are skill cards
 * (skills.ts), which come up in their deck, so they aren't offered here as well. Which case is in for
 * the journal's sake: a case ending the journal finds wrong counts as a miss there (src/reader/journal.ts,
 * `mistakePatterns` in cases.ts), so a language whose writing keeps getting cases wrong is offered it.
 */
export const EXTRA_TOOLS = ['counting', 'script', 'hearing', 'writing', 'cases'] as const satisfies readonly ToolId[];
export type ExtraTool = (typeof EXTRA_TOOLS)[number];
export type ExtraKind = ExtraTool | 'read';

/** How many answers a drill needs before it counts as done. */
export const EXTRA_ANSWERS = 5;

/** A drill or a text, in a language: what `isDone` asks about. */
export interface Extra {
  language: Language;
  kind: ExtraKind;
}

/** What's been done: answers and texts, as times, so "today" is decided by the study day. */
export interface ExtraState {
  /** Each drill's latest answers, by `${tool}|${language}`, newest last. */
  answers: Record<string, number[]>;
  /** When a text in each language was last finished. */
  reads: Partial<Record<Language, number>>;
}

export const EMPTY_EXTRA_STATE: ExtraState = { answers: {}, reads: {} };

const KEPT_ANSWERS = 2 * EXTRA_ANSWERS;

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Anything unreadable is left out. A day's plan kept by Daily extras (`plan`) is dropped: nothing reads it now. */
export function parseExtraState(raw: string | null): ExtraState {
  let saved: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (isRecord(parsed)) saved = parsed;
  } catch {
    // Not JSON: nothing is done yet.
  }
  const answers: Record<string, number[]> = {};
  if (isRecord(saved.answers)) {
    for (const [key, times] of Object.entries(saved.answers)) {
      if (Array.isArray(times)) answers[key] = times.filter((t): t is number => typeof t === 'number').slice(-KEPT_ANSWERS);
    }
  }
  const reads: Partial<Record<Language, number>> = {};
  if (isRecord(saved.reads)) {
    for (const l of LANGUAGE_ORDER) {
      const t = (saved.reads as Record<string, unknown>)[l];
      if (typeof t === 'number') reads[l] = t;
    }
  }
  return { answers, reads };
}

/** `state` with one drill answer at `now`. */
export function recordAnswer(state: ExtraState, tool: ToolId, language: Language, now: number): ExtraState {
  const key = `${tool}|${language}`;
  return { ...state, answers: { ...state.answers, [key]: [...(state.answers[key] ?? []), now].slice(-KEPT_ANSWERS) } };
}

/** `state` with a text in `language` finished at `now`. */
export function recordRead(state: ExtraState, language: Language, now: number): ExtraState {
  return { ...state, reads: { ...state.reads, [language]: now } };
}

/** Whether `extra` has been done in the study day starting at `start`. */
export function isDone(state: ExtraState, extra: Extra, start: number): boolean {
  if (extra.kind === 'read') return (state.reads[extra.language] ?? 0) >= start;
  return (state.answers[`${extra.kind}|${extra.language}`] ?? []).filter((t) => t >= start).length >= EXTRA_ANSWERS;
}

const toolLanguages = (tool: ExtraTool): Language[] => TOOLS.find((t) => t.id === tool)?.languages ?? [];

/** A small stable number from text, to break ties the same way all day without a random draw. */
function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

export interface DrillInput {
  language: Language;
  marks: Marks;
  /**
   * Whether the language's Counting things has nothing to ask yet: its counters are words to learn
   * (Thai, Japanese) and the deck knows none of them (`knownCountNouns` is empty). It isn't offered
   * then, since it couldn't be done.
   */
  noCounters: boolean;
  /** Quiet mode: a drill that needs sound isn't offered. */
  quiet: boolean;
  now: Date;
  dayStartsAtHour: number;
}

/**
 * The drills on offer in `language` today, the one missed most lately first, ties broken the same way
 * all study day (so the plan doesn't change its mind on a reload). The plan's is the first; the rest are
 * what it can be swapped for (planSwap.ts). Empty when the language has none.
 */
export function drillsFor({ language, marks, noCounters, quiet, now, dayStartsAtHour }: DrillInput): { tool: ExtraTool; missed: boolean }[] {
  const start = studyDayStart(now, dayStartsAtHour).getTime();
  return EXTRA_TOOLS
    .filter((t) => toolLanguages(t).includes(language) && !(t === 'counting' && noCounters) && !(quiet && needsSound(t)))
    .map((tool) => ({ tool, misses: liveMisses(marks[markList(tool, language)], now.getTime()) }))
    .sort((a, b) => b.misses - a.misses || hash(`${start}|${language}|${a.tool}`) - hash(`${start}|${language}|${b.tool}`))
    .map(({ tool, misses }) => ({ tool, missed: misses > 0 }));
}
