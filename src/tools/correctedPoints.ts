import { GRAMMAR_STEP_PREFIX } from '../core/skillTag';
import type { Language } from '../reader/api';
import { LANGUAGE_ORDER } from '../reader/languages';
import { lessonStepId } from './lessonFirst';

/**
 * The grammar points the learner was last corrected on (Situations, One-minute talk, Sentences, Replying cards, the journal), as Read &
 * Listen's server last listed them (`GET /api/corrections/points`, corrections.py). One whose card hasn't started is the
 * language's next lesson: it is released ahead of its turn (`releasable`, skills.ts) and gets the day's first place for a
 * new drill card (`noteRank`, drillOrder.ts). It only chooses which lesson comes next. Nothing here rates a card.
 */
export interface CorrectedPoint {
  language: Language;
  /** A grammar point's id. */
  point: string;
  /** What the learner said or wrote, and the same line with its mistakes fixed. */
  written: string;
  corrected: string;
  /** ISO instant. */
  at: string;
}

let points: readonly CorrectedPoint[] = [];

/** Replaces the list, newest first (`parseCorrectedPoints`). */
export function setCorrectedPoints(list: readonly CorrectedPoint[]): void { points = list; }

/** A language's corrected points, the newest mistake first. */
export const correctedPoints = (language: Language): readonly CorrectedPoint[] => points.filter((p) => p.language === language);

/** What the server sends, or the phone's copy of it: a case ending's mistake is its case's lesson, and what no lesson teaches is left out, as is anything malformed. */
export function parseCorrectedPoints(raw: unknown): CorrectedPoint[] {
  if (!Array.isArray(raw)) return [];
  const out: CorrectedPoint[] = [];
  for (const r of raw) {
    if (!(LANGUAGE_ORDER as readonly string[]).includes(r?.language) || typeof r.kind !== 'string' || typeof r.written !== 'string' || typeof r.corrected !== 'string' || typeof r.at !== 'string') continue;
    const language = r.language as Language;
    const point = r.case ? lessonStepId(language, String(r.case))?.slice(GRAMMAR_STEP_PREFIX.length) : r.kind.startsWith(`${language}.`) ? r.kind as string : undefined;
    if (!point || out.some((p) => p.point === point)) continue;
    out.push({ language, point, written: r.written, corrected: r.corrected, at: r.at });
  }
  return out;
}
