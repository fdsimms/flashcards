import { COURSES } from '../src/tools/courses';
import { framesOfPoint } from '../src/tools/grammarCards';
import type { Learner, Way } from './learner';
import { hash } from './learner';

/**
 * A test outside Franki: for each unit of the Polish course, sentences never shown in the app, each one pattern the unit
 * teaches with two of its words and one from an earlier unit. The score is the chance of getting the whole sentence, so
 * two learners can be told apart without the luck of one test. It says which way of studying did better, not what
 * level anyone reached. The sentences are the same for every arm, and the test itself teaches nothing.
 */
export interface UnitScore { unit: string; read: number; listen: number; say: number }

interface Sentence { pattern: string; words: string[] }

function sentences(unitIndex: number): Sentence[] {
  const course = COURSES.pl!;
  const unit = course[unitIndex];
  const patterns = [...unit.points.flatMap((p) => framesOfPoint('pl', p, false)), ...(unit.frames ?? [])];
  const earlier = course.slice(0, unitIndex).flatMap((u) => u.words.map(([w]) => w));
  const own = unit.words.map(([w]) => w);
  return patterns.flatMap((pattern) => [0, 1, 2].map((n) => {
    const h = (k: string) => hash(`${unit.id}|${pattern}|${n}|${k}`);
    const first = own[h('a') % own.length];
    const second = own.filter((w) => w !== first)[h('b') % (own.length - 1)];
    return { pattern, words: [first, second, ...(earlier.length ? [earlier[h('c') % earlier.length]] : [])] };
  }));
}

/** The exam's score per unit at `at`. */
export function exam(learner: Learner, at: Date): UnitScore[] {
  const now = at.getTime() / 1000;
  const all = (words: string[], way: Way) => words.reduce((p, w) => p * learner.knows(w, way, now), 1);
  return COURSES.pl!.map((u, i) => {
    const list = sentences(i);
    const mean = (f: (s: Sentence) => number) => list.reduce((sum, s) => sum + f(s), 0) / Math.max(1, list.length);
    // Known words carry half a sentence's meaning without its grammar.
    const follows = (s: Sentence) => 0.5 + 0.5 * learner.knowsPattern(`understand:${s.pattern}`, now);
    return {
      unit: u.id,
      read: mean((s) => all(s.words, 'see') * follows(s)),
      listen: mean((s) => all(s.words, 'hear') * follows(s)),
      say: mean((s) => all(s.words, 'say') * learner.knowsPattern(`say:${s.pattern}`, now)),
    };
  });
}

/** How many of `words` the learner would know if asked now, each way. */
export function wordsKnown(learner: Learner, words: Iterable<string>, at: Date): Record<Way, number> {
  const now = at.getTime() / 1000;
  const out = { see: 0, say: 0, hear: 0 };
  for (const w of words) if (learner.hasStudied(w)) for (const way of ['see', 'say', 'hear'] as const) out[way] += learner.knows(w, way, now);
  return out;
}
