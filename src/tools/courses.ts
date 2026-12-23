import type { Card, Note } from '../core/types';
import type { Language } from '../reader/api';
import { isOmnilanguage, speechLangFor } from '../core/cards';
import { headword } from '../core/forms';
import { hasSettled } from '../core/progress';
import { SKILL_WORDS_TAG } from '../core/priority';
import { GRAMMAR_STEP_PREFIX, SKILL_DRILL_TAG, SKILL_TAG } from '../core/skillTag';
import { POLISH_COURSE } from './courses/polish';
import { THAI_COURSE } from './courses/thai';
import type { ScriptMode } from './script';
import type { ToolId } from './tools';

// Imports nothing from frames.ts or skills.ts: grammarCards.ts sorts by `coursePosition` while skills.ts is still
// loading (GRAMMAR_STEPS), so this module must load on its own.

/** A deck or one of its subdecks (deckTree.ts's `isInDeck`, which this module can't import without a cycle). */
const inDeck = (name: string, deck: string): boolean => name === deck || name.startsWith(`${deck}::`);

/** A frame's step id, as skills.ts makes it (`FRAMES_STEP_PREFIX`; tests/tools/courses.test.ts holds them together). */
export const frameStepId = (language: Language, frame: string): string => `frames-${language}-${frame}`;

/**
 * A course for a language (docs/grammar.md, "A course for each language"): units in order, each a scene with its
 * words, its grammar points and its frames. It is data, written once and checked by the owner, never made up on the
 * fly. It decides what comes next and nothing else: the course's progress is read from the cards each time, never
 * stored, and the daily limits and progress gate still decide how many new cards come.
 *
 * - A unit's words are its scene's, as a dictionary lists them with a short English meaning. One the deck has is
 *   matched by its headword; one it doesn't is offered first in Suggested words (`courseSuggestions`).
 * - Its points are grammar points with a card (a frame pattern names them), released in course order
 *   (`coursePointOrder`, which grammarCards.ts's `pointFrames` sorts by).
 * - Its frames are Sentence frames practiced as cards of their own, by frame id.
 * - Its tools are the Practice tools that fit it, opened from Today's card in the course's language. They never touch a
 *   card, so they don't count toward the unit.
 */
export interface CourseUnit {
  id: string;
  /** As Today's card names it: "At a café". */
  title: string;
  /** What the learner can do by the unit's end, starting with the verb: "Order food at a stall, say what you want". Said on the course card and checked off on Your level once the unit's check is passed. */
  goal: string;
  /** The CEFR level the unit belongs to, for "A1 done" once every unit of it is. */
  level: 'A1' | 'A2';
  /** A Situations scene for it, in a few words. */
  scene: string;
  points: readonly string[];
  frames?: readonly string[];
  /** Each word as a dictionary lists it, and its meaning. */
  words: readonly (readonly [string, string])[];
  tools: readonly CourseTool[];
}

/** A Practice tool for a unit, opened on one of Reading the script's modes or one of Hearing sounds' groups if it names one. */
export interface CourseTool {
  tool: ToolId;
  mode?: ScriptMode;
  group?: string;
}

export const COURSES: Readonly<Partial<Record<Language, readonly CourseUnit[]>>> = { pl: POLISH_COURSE, th: THAI_COURSE };

/** Share of a unit's words that must have settled before the next unit opens (WaniKani's rule for a level). */
export const COURSE_DONE_SHARE = 0.9;

/** How a word is compared with a note's headword: lowercased, spaces made one, a trailing "?" or "!" left off. */
export const courseKey = (word: string): string => word.toLocaleLowerCase().replace(/\s+/g, ' ').replace(/[?!.]+$/, '').trim();

/** The points of a language's course in the order its units teach them, each once. */
export function coursePointOrder(language: Language): string[] {
  const out: string[] = [];
  for (const unit of COURSES[language] ?? []) for (const p of unit.points) if (!out.includes(p)) out.push(p);
  return out;
}

/** Where a point comes in its language's course, if it does: what grammar cards are released by, ahead of the catalog's level. */
export function coursePosition(language: Language, point: string): number | undefined {
  const i = coursePointOrder(language).indexOf(point);
  return i < 0 ? undefined : i;
}

/** A unit's word, as the deck has it. */
export interface CourseWord {
  word: string;
  meaning: string;
  /** The deck's notes with this headword (usually one). None: the word isn't in the deck yet. */
  noteIds: string[];
  /** A card of it has been answered. */
  started: boolean;
  /** A card of it has settled (`hasSettled`): a review a week or more out, now or at some time before it was last forgotten. */
  settled: boolean;
  /**
   * Not started, with a new card the course can bring up. False for a word whose cards are all suspended, and for one of
   * the skills' own words (a number, a day), which comes with those, at their share and in their own order.
   */
  waiting: boolean;
}

/** Where a unit's grammar point or frame is: no card for it in the deck, its card waiting to be released, new, being learned, or settled (`hasSettled`, so it stays settled once it has been). */
export type CourseCardState = 'none' | 'waiting' | 'new' | 'learning' | 'settled';

export interface UnitProgress {
  unit: CourseUnit;
  words: CourseWord[];
  points: { point: string; state: CourseCardState }[];
  frames: { frame: string; state: CourseCardState }[];
  /** Words in the deck, started, and settled. */
  inDeck: number;
  started: number;
  settled: number;
  /**
   * `COURSE_DONE_SHARE` of its words settled, and every point and frame whose card is in the deck. One with no card
   * ('none': its Skill cards switch is off) doesn't hold the unit back, since nothing in Review could settle it. A word
   * forgotten later still counts, so a finished unit stays finished: read from the cards as they stand, the course
   * went back to an earlier unit whenever one of its words slipped.
   */
  done: boolean;
}

export interface CourseProgress {
  language: Language;
  /** The deck it reads (`courseDeck`). */
  deck: string;
  units: UnitProgress[];
  /** The first unit not done, or undefined once every unit is. Decks already well into the language skip ahead, as a unit that is done counts whatever order it was done in. */
  current?: number;
}

const cardState = (cards: readonly Card[], once: ReadonlySet<string>): CourseCardState => {
  const live = cards.filter((c) => !c.retired);
  if (!live.length) return 'none';
  if (live.some((c) => hasSettled(c, once))) return 'settled';
  if (live.some((c) => c.sched.state !== 0)) return 'learning';
  return live.every((c) => c.suspended) ? 'waiting' : 'new';
};

/**
 * A language's course as the deck stands: each unit's words matched to the notes under `deck` (skill notes left out),
 * and its points' and frames' cards (the skill notes tagged with their step), read the same way the Skill cards screen
 * reads them. `once` is the cards that have settled at some time (`settledOnce`, src/core/progress.ts). Undefined when the
 * language has no course.
 */
export function courseProgress(language: Language, deck: string, notes: readonly Note[], cards: readonly Card[], once: ReadonlySet<string>): CourseProgress | undefined {
  const units = COURSES[language];
  if (!units) return undefined;
  const byNote = new Map<string, Card[]>();
  for (const c of cards) (byNote.get(c.noteId) ?? byNote.set(c.noteId, []).get(c.noteId)!).push(c);
  const words = new Map<string, Note[]>();
  const steps = new Map<string, Card[]>();
  for (const n of notes) {
    if (!inDeck(n.deck, deck)) continue;
    if (n.tags.includes(SKILL_TAG)) {
      for (const t of n.tags) if (t.startsWith(SKILL_DRILL_TAG)) steps.set(t.slice(SKILL_DRILL_TAG.length), [...(steps.get(t.slice(SKILL_DRILL_TAG.length)) ?? []), ...(byNote.get(n.id) ?? [])]);
      continue;
    }
    const key = courseKey(headword(n));
    if (key) words.set(key, [...(words.get(key) ?? []), n]);
  }
  const progress = units.map((unit): UnitProgress => {
    const ws = unit.words.map(([word, meaning]): CourseWord => {
      const found = words.get(courseKey(word)) ?? [];
      const own = found.flatMap((n) => (byNote.get(n.id) ?? []).filter((c) => !c.retired));
      const started = own.some((c) => c.sched.state !== 0);
      const waiting = !started && found.some((n) => !n.tags.includes(SKILL_WORDS_TAG) && (byNote.get(n.id) ?? []).some((c) => !c.retired && !c.suspended));
      return { word, meaning, noteIds: found.map((n) => n.id), started, settled: own.some((c) => hasSettled(c, once)), waiting };
    });
    const points = unit.points.map((point) => ({ point, state: cardState(steps.get(`${GRAMMAR_STEP_PREFIX}${point}`) ?? [], once) }));
    const frames = (unit.frames ?? []).map((frame) => ({ frame, state: cardState(steps.get(frameStepId(language, frame)) ?? [], once) }));
    const settled = ws.filter((w) => w.settled).length;
    return {
      unit, words: ws, points, frames,
      inDeck: ws.filter((w) => w.noteIds.length).length,
      started: ws.filter((w) => w.started).length,
      settled,
      done: settled >= Math.ceil(ws.length * COURSE_DONE_SHARE) && [...points, ...frames].every((p) => p.state === 'settled' || p.state === 'none'),
    };
  });
  const current = progress.findIndex((u) => !u.done);
  return { language, deck, units: progress, current: current < 0 ? undefined : current };
}

/**
 * The unit whose words come next: the first with a word still waiting (`CourseWord.waiting`). The next unit's words start
 * once the current one's are all introduced, whether or not they have settled (the design's soft gate), so words keep
 * coming while the grammar catches up. A word that can't come up doesn't hold the next unit back: a hundred, which waits
 * for the numbers before it, kept the units after its own waiting for weeks.
 */
export function wordsUnit(progress: CourseProgress): UnitProgress | undefined {
  return progress.units.find((u) => u.words.some((w) => w.waiting));
}

/** The notes a course wants started first: the waiting words of `wordsUnit`. They come ahead of other new cards, within the day's limit (priority.ts, `boostFor`). */
export function courseWordsWanted(progress: CourseProgress | undefined): Set<string> {
  const unit = progress && wordsUnit(progress);
  return new Set(unit ? unit.words.filter((w) => w.waiting).flatMap((w) => w.noteIds) : []);
}

/**
 * The course's words the deck doesn't have, for the top of Suggested words: the current unit's first, then the units
 * after it, in course order. Words of a unit already done aren't offered.
 */
export function courseSuggestions(progress: CourseProgress | undefined, limit = 60): { word: string; meaning: string; unit: string }[] {
  if (!progress) return [];
  const from = progress.current ?? progress.units.length;
  return progress.units.slice(from)
    .flatMap((u) => u.words.filter((w) => !w.noteIds.length).map((w) => ({ word: w.word, meaning: w.meaning, unit: u.unit.title })))
    .slice(0, limit);
}

/**
 * How far along a unit is, 0 to 1, for Today's meter: its words settled out of the `COURSE_DONE_SHARE` it needs, and
 * its points and frames settled, each counted as one word. 1 once it is done.
 */
export function unitShare(u: UnitProgress): number {
  if (u.done) return 1;
  const cards = [...u.points, ...u.frames].filter((p) => p.state !== 'none');
  const need = Math.ceil(u.words.length * COURSE_DONE_SHARE) + cards.length;
  const have = Math.min(u.settled, Math.ceil(u.words.length * COURSE_DONE_SHARE)) + cards.filter((p) => p.state === 'settled').length;
  return need ? have / need : 1;
}

/** How many of the course's grammar points have settled in Review, of how many it teaches (Your level). */
export function pointsSettled(progress: CourseProgress): { settled: number; of: number } {
  const states = new Map<string, CourseCardState>();
  for (const u of progress.units) for (const p of u.points) if (!states.has(p.point)) states.set(p.point, p.state);
  return { settled: [...states.values()].filter((s) => s === 'settled').length, of: states.size };
}

/**
 * The deck a language's course reads: the one every note of the language sits under (Polski, over its Tier subdecks),
 * skill notes left out. Undefined when the collection has no notes in the language.
 */
export function courseDeck(notes: Iterable<Note>, language: Language): string | undefined {
  let deck: string[] | undefined;
  for (const n of notes) {
    if (n.tags.includes(SKILL_TAG) || !isOmnilanguage(n) || speechLangFor(n)?.split('-')[0] !== language) continue;
    const parts = n.deck.split('::');
    if (!deck) { deck = parts; continue; }
    let i = 0;
    while (i < deck.length && i < parts.length && deck[i] === parts[i]) i++;
    deck = deck.slice(0, i);
  }
  return deck?.length ? deck.join('::') : undefined;
}

/** Every course's progress in the collection, by language, for the languages with a course and notes. `once` as `courseProgress` takes it. */
export function coursesIn(notes: Iterable<Note>, cards: readonly Card[], once: ReadonlySet<string>): CourseProgress[] {
  const all = [...notes];
  return (Object.keys(COURSES) as Language[]).flatMap((language) => {
    const deck = courseDeck(all, language);
    const progress = deck ? courseProgress(language, deck, all, cards, once) : undefined;
    return progress ? [progress] : [];
  });
}

/** The notes every course wants started first (`courseWordsWanted`): what the deck list and Review pass `boostFor` as `courseWords`. It asks only which words have started, so it needs no history. */
export function courseWordsIn(notes: Iterable<Note>, cards: readonly Card[]): Set<string> {
  return new Set(coursesIn(notes, cards, new Set()).flatMap((p) => [...courseWordsWanted(p)]));
}
