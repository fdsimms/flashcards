// A course unit's check (docs/grammar.md, "A course for each language"): about five minutes once the unit's words
// and grammar are in Review, in three parts of `PART_QUESTIONS` each. Listen is a short dialogue on the unit's scene,
// heard and not shown; Say is English sentences from its frames and points, said aloud and checked as Sentences
// checks them; Read is a short text on the scene. `PASS_AT` right passes a part, a part missed comes back in Today's
// plan (`missedPart`), and a level is done once every unit of it has passed (`levelsPassed`).
//
// It tests the unit's own goals with what the app can already check, and that is all it does: nothing here or in its
// screens rates, schedules or writes a card (tests/tools/noGrading.test.ts). The results are kept on the phone
// (unitCheckStorage.ts); the course's progress is still read from the cards, never from a check.
import type { Language, ReaderText } from '../reader/api';
import type { Particle } from '../reader/lessons';
import { partQuestions, type CheckQuestion, type Random } from '../reader/check';
import { compareTyped } from '../core/typedCompare';
import type { CourseProgress, UnitProgress } from './courses';
import { COURSE_DONE_SHARE } from './courses';
import { frameQuestionKey, frameView, drawFrameQuestion, type FrameFiller, type FrameQuestion } from './frames';
import { drawPointQuestion } from './grammarCards';

export type CheckPart = 'listen' | 'say' | 'read';
/** The parts, in the order they're taken. */
export const CHECK_PARTS: readonly CheckPart[] = ['listen', 'say', 'read'];
export const PART_QUESTIONS = 3;
/** Right answers that pass a part. */
export const PASS_AT = 2;
/** A part as the results screen names it. */
export const PART_NAMES: Record<CheckPart, string> = { listen: 'Listening', say: 'Speaking', read: 'Reading' };

/** A part's last result, and whether it has ever passed (a pass isn't taken back by a later try). */
export interface PartResult { right: number; of: number; at: number; passed: boolean }

/** A unit's check as the phone keeps it: each part's latest result. */
export interface UnitCheckRecord {
  language: Language;
  unit: string;
  parts: Partial<Record<CheckPart, PartResult>>;
}

/** The record of `unit` in `language`, if it has been taken. */
export const checkRecord = (records: readonly UnitCheckRecord[], language: Language, unit: string): UnitCheckRecord | undefined =>
  records.find((r) => r.language === language && r.unit === unit);

/** The records with one part's result added: `right` of `of`, at `now` (epoch ms). */
export function recordPart(records: readonly UnitCheckRecord[], language: Language, unit: string, part: CheckPart, right: number, of: number, now: number): UnitCheckRecord[] {
  const was = checkRecord(records, language, unit);
  const result: PartResult = { right, of, at: now, passed: (was?.parts[part]?.passed ?? false) || right >= PASS_AT };
  const next: UnitCheckRecord = { language, unit, parts: { ...was?.parts, [part]: result } };
  return [...records.filter((r) => r !== was), next];
}

export const partPassed = (r: UnitCheckRecord | undefined, part: CheckPart): boolean => !!r?.parts[part]?.passed;

/** Every part of the unit's check has passed. */
export const unitPassed = (r: UnitCheckRecord | undefined): boolean => CHECK_PARTS.every((p) => partPassed(r, p));

/** The parts taken and not passed yet, in the order they're taken. */
export const missedParts = (r: UnitCheckRecord | undefined): CheckPart[] => CHECK_PARTS.filter((p) => r?.parts[p] && !r.parts[p]!.passed);

/** What a unit's check, audio lesson and scene say while they wait for the unit's words and grammar. */
export const UNIT_LOCKED = "Opens once this unit's words and grammar are in Review";

/**
 * Whether a unit's check is open: its words and grammar are in Review. A unit that is done always is; otherwise nine in
 * ten of its words have been answered (as many as make a unit done), and every grammar point and frame card it has
 * has been answered too. A point with no card ('none') doesn't hold it back, as it doesn't hold back the unit.
 */
export function checkOpens(u: UnitProgress): boolean {
  if (u.done) return true;
  const cardsIn = [...u.points, ...u.frames].every((p) => p.state === 'none' || p.state === 'learning' || p.state === 'settled');
  return cardsIn && u.started >= Math.ceil(u.words.length * COURSE_DONE_SHARE);
}

/**
 * The unit the course card's check row is about: the first unit before or at the current one whose check is open and
 * not passed (a deck that skipped ahead still has its earlier checks to take), else the current unit. Undefined
 * once every unit is done and passed.
 */
export function checkUnit(p: CourseProgress, records: readonly UnitCheckRecord[]): number | undefined {
  const last = p.current ?? p.units.length - 1;
  for (let i = 0; i <= last; i++) {
    const u = p.units[i];
    if (checkOpens(u) && !unitPassed(checkRecord(records, p.language, u.unit.id))) return i;
  }
  return p.current;
}

/** The check row of Today's course card: which unit's check, and what it's waiting on. */
export interface CheckRow { unit: number; title: string; detail: string; open: boolean; done: boolean }

export function checkRow(p: CourseProgress, records: readonly UnitCheckRecord[]): CheckRow | undefined {
  const i = checkUnit(p, records);
  if (i === undefined) return undefined;
  const u = p.units[i];
  const record = checkRecord(records, p.language, u.unit.id);
  const title = i === p.current ? 'Unit check' : `Unit ${i + 1} check`;
  if (unitPassed(record)) return { unit: i, title, detail: 'Passed', open: true, done: true };
  if (!checkOpens(u)) return { unit: i, title, detail: UNIT_LOCKED, open: false, done: false };
  const missed = missedParts(record);
  const detail = missed.length === 1 ? `${PART_NAMES[missed[0]]} to take again`
    : missed.length ? `${missed.length} parts to take again`
    : i === p.current ? 'About 5 minutes' : u.unit.title;
  return { unit: i, title, detail, open: true, done: false };
}

/** The parts the check asks this time: the ones not passed yet, or all three the first time. */
export function partsToTake(r: UnitCheckRecord | undefined): CheckPart[] {
  const left = CHECK_PARTS.filter((p) => !partPassed(r, p));
  return left.length ? left : [...CHECK_PARTS];
}

/** The levels every unit of which has passed its check, in course order: "A1 done". */
export function levelsPassed(p: CourseProgress, records: readonly UnitCheckRecord[]): ('A1' | 'A2')[] {
  const levels = [...new Set(p.units.map((u) => u.unit.level))];
  return levels.filter((level) => p.units.filter((u) => u.unit.level === level).every((u) => unitPassed(checkRecord(records, p.language, u.unit.id))));
}

/** What the learner can do in the language, by its course: each unit whose check is passed, then the unit under way. */
export interface CanDo { unit: number; goal: string; done: boolean }

export function canDo(p: CourseProgress | undefined, records: readonly UnitCheckRecord[]): CanDo[] {
  return (p?.units ?? []).flatMap((u, unit) => {
    const done = unitPassed(checkRecord(records, p!.language, u.unit.id));
    return done || unit === p?.current ? [{ unit, goal: u.unit.goal, done }] : [];
  });
}

/**
 * The part that comes back in Today's plan: the one missed most recently in one of `courses`, with the unit it
 * belongs to. Undefined when no part is waiting to be taken again.
 */
export function missedPart(courses: readonly CourseProgress[], records: readonly UnitCheckRecord[]): { language: Language; unit: number; part: CheckPart; at: number } | undefined {
  let found: { language: Language; unit: number; part: CheckPart; at: number } | undefined;
  for (const p of courses) {
    p.units.forEach((u, unit) => {
      const r = checkRecord(records, p.language, u.unit.id);
      for (const part of missedParts(r)) {
        const at = r!.parts[part]!.at;
        if (!found || at > found.at) found = { language: p.language, unit, part, at };
      }
    });
  }
  return found;
}

/** What helps before a part is taken again, as the results screen and the plan say it. */
export function partHelp(part: CheckPart, u: UnitProgress): string {
  if (part === 'say') return `A Situations scene: ${u.unit.scene}. Then this part again.`;
  if (part === 'listen') return "This unit's audio lesson, then this part again.";
  return "A text with this unit's words, then this part again.";
}

// ==== Say ====

/** A sentence to say: the English shown and the sentence it's checked against. */
export interface SayQuestion { key: string; english: string; text: string; roman?: string }

/** One thing Say can ask from: a grammar point's frames or a frame of its own. */
type Ask = { point: string } | { frame: string };

const asksOf = (u: UnitProgress): Ask[] => [...u.unit.points.map((point) => ({ point })), ...(u.unit.frames ?? []).map((frame) => ({ frame }))];

/**
 * `PART_QUESTIONS` sentences for unit `unit`'s Say part, each different: from its own points and frames first, going
 * round them, then from the units before it, latest first, for a unit that teaches none of its own (or too few to make
 * three). A sentence is made with one of the unit's own words where one fits (`unitFillers`), else with any word
 * that has settled (`fillers`). Fewer when there aren't enough words for three.
 */
export function sayQuestions(language: Language, p: CourseProgress, unit: number, unitFillers: readonly FrameFiller[], fillers: readonly FrameFiller[], particle: Particle, random: Random = Math.random): SayQuestion[] {
  const own = asksOf(p.units[unit]);
  const earlier = p.units.slice(0, unit).reverse().flatMap(asksOf);
  const out: SayQuestion[] = [];
  const seen = new Set<string>();
  const draw = (ask: Ask, words: readonly FrameFiller[], previous?: FrameQuestion) => ('point' in ask
    ? drawPointQuestion(language, ask.point, words, false, previous, random)
    : drawFrameQuestion(language, ask.frame, words, previous, random));
  let previous: FrameQuestion | undefined;
  for (const asks of [own, earlier]) {
    // A few rounds, as a frame with one word can draw the same sentence twice.
    for (let i = 0; asks.length && out.length < PART_QUESTIONS && i < asks.length * 4; i++) {
      const ask = asks[i % asks.length];
      const q = draw(ask, unitFillers, previous) ?? draw(ask, fillers, previous);
      if (!q || seen.has(frameQuestionKey(q))) continue;
      const view = frameView(language, q, particle);
      if (!view) continue;
      seen.add(frameQuestionKey(q));
      previous = q;
      const roman = view.roman ? `${view.roman.before}${view.roman.slot}${view.roman.after}` : undefined;
      out.push({ key: frameQuestionKey(q), english: view.english, text: view.text, ...(roman ? { roman } : {}) });
    }
  }
  return out;
}

/** Whether what was said (or typed) is the sentence: the same words, as Sentences counts it right without asking Claude. */
export const saidRight = (q: SayQuestion, heard: string): boolean => !!heard.trim() && compareTyped(q.text, heard).sameWords;

// ==== Listen and Read ====

/** The questions of a Listen or Read part on its text: what happens in it, with lines to recognize by ear where there aren't three. */
export const textPartQuestions = (text: ReaderText, random: Random = Math.random): CheckQuestion[] => partQuestions(text, PART_QUESTIONS, random);

/** A part's words for its text: Listen practices the first half of the unit's words being studied and Read the rest, so each part gets a text of its own. */
export function partWords(u: UnitProgress, part: 'listen' | 'read'): string[] {
  const words = u.words.filter((w) => w.started).map((w) => w.word);
  const half = Math.ceil(words.length / 2);
  return part === 'listen' ? words.slice(0, half) : words.slice(half);
}

// ==== Stored ====

export function parseUnitChecks(raw: string | null): UnitCheckRecord[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((r): r is UnitCheckRecord => !!r && typeof r === 'object'
      && typeof (r as UnitCheckRecord).language === 'string' && typeof (r as UnitCheckRecord).unit === 'string'
      && !!(r as UnitCheckRecord).parts && typeof (r as UnitCheckRecord).parts === 'object');
  } catch {
    return [];
  }
}
