import { COURSES } from '../src/tools/courses';
import { fillersFor, frameSaying, MIN_FILLERS, type FrameFiller } from '../src/tools/frames';
import { framesOfPoint, pointMissing } from '../src/tools/grammarCards';
import { fillersIn } from '../src/tools/skills';
import type { Card, Note } from '../src/core/types';
import type { Language } from '../src/reader/api';
import { LANGUAGES } from '../src/reader/languages';
import { newSchedState } from '../src/core/scheduler';
import type { SimWord } from './wordList';

/** For each unit of a language's course, its words and every earlier unit's as sentences see them once they are all known (`fillersIn`). */
export function wordsByUnit(language: Language, list: ReadonlyMap<string, SimWord>): FrameFiller[][] {
  const course = COURSES[language]!;
  const deck = LANGUAGES[language].name;
  const settled = { ...newSchedState(new Date(2026, 0, 5)), state: 2 as const, scheduledDays: 30 };
  return course.map((_, i) => {
    const words = course.slice(0, i + 1).flatMap((u) => u.words.map(([w]) => list.get(w)!));
    const notes = words.map((w, n): Note => ({ id: `n${n}`, deck, model: 'Omnilanguage', tags: w.tags, fields: w.fields }));
    const cards = notes.map((n): Card => ({ id: `c${n.id}`, noteId: n.id, kind: 'forward', suspended: false, retired: false, sched: settled }));
    return fillersIn(notes, cards)(deck);
  });
}

/**
 * For each grammar point and sentence of a language's course, the first unit by whose end the course has taught the
 * words its card waits for (`pointMissing` for a point, five fitting words for a sentence). A later unit than its own means the card can't start on time however fast anyone
 * studies. It leans on the simulator's own tags for the words (words.ts, thaiWords.ts), which can differ from a real note's.
 */
export function readyBy(language: Language, list: ReadonlyMap<string, SimWord>): { unit: number; id: string; what: 'point' | 'frame'; ready: number | undefined; have: number }[] {
  const course = COURSES[language]!;
  const upTo = wordsByUnit(language, list);
  const have = (frames: string[], unit: number) => new Set(frames.flatMap((f) => { const s = frameSaying(language, f); return s ? fillersFor(upTo[unit], s).map((x) => `${f}|${x.text}`) : []; })).size;
  return course.flatMap((u, unit) => [
    ...u.points.map((id) => ({ id, what: 'point' as const, frames: framesOfPoint(language, id, false) })),
    ...(u.frames ?? []).map((id) => ({ id, what: 'frame' as const, frames: [id] })),
  ].map(({ id, what, frames }) => {
    const ready = course.findIndex((_, i) => (what === 'point' ? !pointMissing(language, id, upTo[i], false) : have(frames, i) >= MIN_FILLERS));
    return { unit, id, what, have: have(frames, unit), ready: ready < 0 ? undefined : ready };
  }));
}
