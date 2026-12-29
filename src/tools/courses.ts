import type { Card, Note } from '../core/types';
import type { Language } from '../reader/api';
import { isOmnilanguage, speechLangFor } from '../core/cards';
import { headword } from '../core/forms';
import { hasSettled } from '../core/progress';
import { SKILL_WORDS_TAG } from '../core/priority';
import { GRAMMAR_STEP_PREFIX, LISTENING_STEP_PREFIX, REPLYING_STEP_PREFIX, setAsideOf, SKILL_DRILL_TAG, SKILL_TAG } from '../core/skillTag';
import { FRENCH_COURSE } from './courses/french';
import { GERMAN_COURSE } from './courses/german';
import { GREEK_COURSE } from './courses/greek';
import { JAPANESE_COURSE } from './courses/japanese';
import { NORWEGIAN_COURSE } from './courses/norwegian';
import { POLISH_COURSE } from './courses/polish';
import { RUSSIAN_COURSE } from './courses/russian';
import { SPANISH_COURSE } from './courses/spanish';
import { THAI_COURSE } from './courses/thai';
import type { ScriptMode } from './script';
import type { ToolId } from './tools';

// Imports nothing from frames.ts or skills.ts: grammarCards.ts sorts by `coursePosition` while skills.ts is still
// loading (GRAMMAR_STEPS), so this module must load on its own.

/** A deck or one of its subdecks (deckTree.ts's `isInDeck`, which this module can't import without a cycle). */
const inDeck = (name: string, deck: string): boolean => name === deck || name.startsWith(`${deck}::`);

/** A frame's step id, as skills.ts makes it (`FRAMES_STEP_PREFIX`; tests/tools/courses.test.ts holds them together). */
export const frameStepId = (language: Language, frame: string): string => `frames-${language}-${frame}`;

/** The two cards each unit has besides its words, grammar and sentences: a conversation to follow, and a line to reply to (unitTalk.ts). */
export type TalkKind = 'listening' | 'replying';
export const TALK_KINDS: readonly TalkKind[] = ['listening', 'replying'];
const TALK_PREFIX: Record<TalkKind, string> = { listening: LISTENING_STEP_PREFIX, replying: REPLYING_STEP_PREFIX };

/** A unit's Listening or Replying card's step id. A unit's id names its language ("th-family"), so the step's is one language's too. */
export const talkStepId = (kind: TalkKind, unit: string): string => `${TALK_PREFIX[kind]}${unit}`;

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
 * - Its frames are Sentence frames practiced as cards of their own, by frame id, released in course order
 *   (`courseFramePosition`).
 * - It has a Listening and a Replying card (`TALK_KINDS`), on its scene and its words.
 * - Its tools are the Practice tools that fit it, opened from Today's card in the course's language. They never touch a
 *   card, so they don't count toward the unit.
 */
export interface CourseUnit {
  id: string;
  /** As Today's card names it: "At a café". */
  title: string;
  /** What the learner can do by the unit's end, starting with the verb: "Order food at a stall, say what you want". Said on the course card and checked off on Your level once the unit is done. */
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

export const COURSES: Readonly<Partial<Record<Language, readonly CourseUnit[]>>> = { de: GERMAN_COURSE, el: GREEK_COURSE, es: SPANISH_COURSE, fr: FRENCH_COURSE, ja: JAPANESE_COURSE, nb: NORWEGIAN_COURSE, pl: POLISH_COURSE, ru: RUSSIAN_COURSE, th: THAI_COURSE };

/** Share of a unit's words that must be answered before the course moves on (`unitMet`), and settled before it is done (WaniKani's rule for a level). */
export const COURSE_DONE_SHARE = 0.9;

/** Share of a unit's words that keeps it behind a learner who has met a later one (`behind`): under `COURSE_DONE_SHARE`, for the words a unit gains later. */
const BEHIND_SHARE = 0.75;

/** An article an Entry can keep (Spanish el agua, French l'eau), which the course's word is written without. Not Norwegian's en, which starts phrases (en gang). */
const ENTRY_ARTICLE = /^(?:(?:el|la|los|las|le|les|der|die|das|ο|η|το|οι|τα) |l['’])(?=\S)/;

/** How a word is compared with a note's headword: lowercased, spaces made one, an article before it and a trailing "?" (Greek's is ";") or "!" left off. */
export const courseKey = (word: string): string => word.toLocaleLowerCase().replace(/\s+/g, ' ').replace(/^[¿¡]+/, '').replace(/[?!.;\u037e]+$/, '').trim().replace(ENTRY_ARTICLE, '');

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

/** The unit of its language's course, counted from 0, that a grammar, sentence, Listening or Replying card's step belongs to; undefined for a step no unit teaches and for a language with no course. */
export function courseUnitOf(language: Language, stepId: string): number | undefined {
  const course = COURSES[language];
  if (!course) return undefined;
  let units = unitsOfSteps.get(course);
  if (!units) {
    unitsOfSteps.set(course, units = new Map());
    for (const [i, u] of course.entries()) {
      const steps = [...u.points.map((p) => `${GRAMMAR_STEP_PREFIX}${p}`), ...(u.frames ?? []).map((f) => frameStepId(language, f)), ...TALK_KINDS.map((kind) => talkStepId(kind, u.id))];
      for (const id of steps) if (!units.has(id)) units.set(id, i);
    }
  }
  return units.get(stepId);
}

/** Each course's steps by the unit that teaches them, worked out once: what's released next asks it of every pair of skill cards. */
const unitsOfSteps = new WeakMap<readonly CourseUnit[], Map<string, number>>();

/** Where a frame comes in its language's course, if it does, counting every unit's frames in order: what `releasable` starts sentence cards by. */
export function courseFramePosition(language: Language, frame: string): number | undefined {
  const i = (COURSES[language] ?? []).flatMap((u) => u.frames ?? []).indexOf(frame);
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

/** Where a unit's grammar point, frame, or Listening or Replying card is: no card for it in the deck, its card stopped by the learner, waiting to be released, new, being learned, or settled (`hasSettled`, so it stays settled once it has been). */
export type CourseCardState = 'none' | 'stopped' | 'waiting' | 'new' | 'learning' | 'settled';

/** Whether a card counts toward its unit: one that isn't in the deck, or that the learner stopped, never comes up in Review, so nothing there could finish it. */
const counts = (state: CourseCardState): boolean => state !== 'none' && state !== 'stopped';

export interface UnitProgress {
  unit: CourseUnit;
  words: CourseWord[];
  points: { point: string; state: CourseCardState }[];
  frames: { frame: string; state: CourseCardState }[];
  /** Its Listening and Replying cards. They come up once its words have been started (`unitsStarted`), so they count toward its being done and never hold up the next unit. */
  talks: { kind: TalkKind; state: CourseCardState }[];
  /** Words in the deck, started, and settled. */
  inDeck: number;
  started: number;
  settled: number;
  /**
   * `COURSE_DONE_SHARE` of its words settled, and every point, frame, and Listening or Replying card in the deck. One with no card
   * ('none': its Skill cards switch is off) or a stopped one doesn't hold the unit back (`counts`). A word
   * forgotten later still counts, so a finished unit stays finished: read from the cards as they stand, the course
   * went back to an earlier unit whenever one of its words slipped.
   */
  done: boolean;
  /** Not all met, but the learner is past it: most of its words are started and a later unit is met (`BEHIND_SHARE`). */
  behind?: boolean;
}

export interface CourseProgress {
  language: Language;
  /** The deck it reads (`courseDeck`). */
  deck: string;
  units: UnitProgress[];
  /** The unit under way: the first not all met (`unitMet`), or undefined once every unit is. Decks already well into the language skip ahead, as a unit that is met counts whatever order it was met in. */
  current?: number;
}

/**
 * Whether everything in a unit has been met: nine in ten of its words answered at least once (as many as make a unit
 * done), and every grammar point and frame card it has (`counts`). The course moves on to the next unit
 * then. Waiting for all of it to be learned kept Unit 1 on screen for about six weeks, while the
 * words of Units 2 to 6 were already coming (seen in `npm run sim`). A unit that is done is met, and so is one that is `behind`.
 */
export function unitMet(u: Pick<UnitProgress, 'done' | 'words' | 'points' | 'frames' | 'started' | 'behind'>): boolean {
  return u.done || !!u.behind || (startedShare(u, COURSE_DONE_SHARE) && grammarMet(u));
}

const grammarMet = (u: Pick<UnitProgress, 'points' | 'frames'>): boolean =>
  [...u.points, ...u.frames].every((p) => !counts(p.state) || p.state === 'learning' || p.state === 'settled');

const startedShare = (u: { words: { length: number }; started: number }, share: number): boolean => u.started >= Math.ceil(u.words.length * share);

/** What of a card a course reads. */
export type CourseCard = Pick<Card, 'id' | 'noteId' | 'suspended' | 'retired'> & { sched: Pick<Card['sched'], 'state' | 'scheduledDays'> };

const cardState = (cards: readonly CourseCard[], once: ReadonlySet<string>, stopped: ReadonlySet<string>): CourseCardState => {
  const live = cards.filter((c) => !c.retired);
  if (!live.length) return 'none';
  if (live.some((c) => hasSettled(c, once))) return 'settled';
  if (live.every((c) => stopped.has(c.noteId))) return 'stopped';
  if (live.some((c) => c.sched.state !== 0)) return 'learning';
  return live.every((c) => c.suspended) ? 'waiting' : 'new';
};

/**
 * A language's course as the deck stands: each unit's words matched to the notes under `deck` (skill notes left out),
 * and its points' and frames' cards (the skill notes tagged with their step), read the same way the Skill cards screen
 * reads them. `once` is the cards that have settled at some time (`settledOnce`, src/core/progress.ts). Undefined when the
 * language has no course.
 */
export function courseProgress(language: Language, deck: string, notes: readonly Note[], cards: readonly CourseCard[], once: ReadonlySet<string>): CourseProgress | undefined {
  return progressOf(language, deck, notes, cardsByNote(cards), once);
}

function cardsByNote(cards: readonly CourseCard[]): ReadonlyMap<string, readonly CourseCard[]> {
  const byNote = new Map<string, CourseCard[]>();
  for (const c of cards) {
    const own = byNote.get(c.noteId);
    if (own) own.push(c); else byNote.set(c.noteId, [c]);
  }
  return byNote;
}

/** Each note's headword as `courseKey` has it, read once: a note is replaced when it's edited, never changed in place. */
const noteKeys = new WeakMap<Note, string>();
function noteKey(n: Note): string {
  let key = noteKeys.get(n);
  if (key === undefined) noteKeys.set(n, key = courseKey(headword(n)));
  return key;
}

function progressOf(language: Language, deck: string, notes: readonly Note[], byNote: ReadonlyMap<string, readonly CourseCard[]>, once: ReadonlySet<string>): CourseProgress | undefined {
  const units = COURSES[language];
  if (!units) return undefined;
  const words = new Map<string, Note[]>();
  const steps = new Map<string, CourseCard[]>();
  const stopped = new Set<string>();
  for (const n of notes) {
    if (!inDeck(n.deck, deck)) continue;
    if (n.tags.includes(SKILL_TAG)) {
      // The only way a card here is set aside: no step covers a point or one of the course's frames.
      if (setAsideOf(n.tags) === 'stopped') stopped.add(n.id);
      for (const t of n.tags) if (t.startsWith(SKILL_DRILL_TAG)) steps.set(t.slice(SKILL_DRILL_TAG.length), [...(steps.get(t.slice(SKILL_DRILL_TAG.length)) ?? []), ...(byNote.get(n.id) ?? [])]);
      continue;
    }
    const key = noteKey(n);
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
    const points = unit.points.map((point) => ({ point, state: cardState(steps.get(`${GRAMMAR_STEP_PREFIX}${point}`) ?? [], once, stopped) }));
    const frames = (unit.frames ?? []).map((frame) => ({ frame, state: cardState(steps.get(frameStepId(language, frame)) ?? [], once, stopped) }));
    const talks = TALK_KINDS.map((kind) => ({ kind, state: cardState(steps.get(talkStepId(kind, unit.id)) ?? [], once, stopped) }));
    const settled = ws.filter((w) => w.settled).length;
    return {
      unit, words: ws, points, frames, talks,
      inDeck: ws.filter((w) => w.noteIds.length).length,
      started: ws.filter((w) => w.started).length,
      settled,
      done: settled >= Math.ceil(ws.length * COURSE_DONE_SHARE) && [...points, ...frames, ...talks].every((p) => p.state === 'settled' || !counts(p.state)),
    };
  });
  // A unit most of whose words are started, with a later unit met, stays behind the learner. The course changes: a few words
  // and a card added to Unit 1 would otherwise take someone weeks past it back there. The card still comes in Review, and
  // the words are still suggested.
  const lastMet = progress.reduce((last, u, i) => (unitMet(u) ? i : last), -1);
  progress.forEach((u, i) => { if (i < lastMet && !unitMet(u) && startedShare(u, BEHIND_SHARE)) u.behind = true; });
  const current = progress.findIndex((u) => !unitMet(u));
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

/** A unit's name in full: "Unit 3: At a café". */
const unitName = (units: readonly CourseUnit[], i: number): string => `Unit ${i + 1}: ${units[i].title}`;
export const unitTitle = (p: CourseProgress, i: number): string => unitName(p.units.map((u) => u.unit), i);
/** The same from the unit's id, as a Listening or Replying card's chip has it. */
export function unitTitleOf(language: Language, unit: string): string | undefined {
  const units = COURSES[language] ?? [];
  const i = units.findIndex((u) => u.id === unit);
  return i < 0 ? undefined : unitName(units, i);
}

/**
 * Which of a language's units have had their words started, by unit, from the headwords with a card answered: as many as
 * the course moves on at (`unitMet`), or as many as keep a unit behind a learner whose later unit has (`behind`).
 */
export function unitsStarted(language: Language, started: Iterable<string>): boolean[] {
  const have = new Set([...started].map(courseKey));
  return wordsStarted((COURSES[language] ?? []).map((u) => ({ words: u.words, started: u.words.filter(([word]) => have.has(courseKey(word))).length })));
}
/** The same of units whose words have been counted: a course's `units`. */
export function wordsStarted(units: readonly { words: { length: number }; started: number }[]): boolean[] {
  const last = units.reduce((at, u, i) => (startedShare(u, COURSE_DONE_SHARE) ? i : at), -1);
  return units.map((u, i) => startedShare(u, i < last ? BEHIND_SHARE : COURSE_DONE_SHARE));
}

/** A word of the course the deck doesn't have, with the unit that teaches it: its id, and its name in full as Suggested words' heading over it. */
export interface CourseSuggestion { word: string; meaning: string; unit: string; unitTitle: string }

/**
 * The course's words the deck doesn't have, for the top of Suggested words, in course order from the first unit not done.
 * A unit the course has moved on from can still lack a word or two, so this doesn't start at the unit under way; words of
 * a unit already done aren't offered. `opened` is the unit whose page Suggested words was opened from: its words come
 * before the rest, so they are on screen and never past `limit`, however many an earlier unit still lacks.
 */
export function courseSuggestions(progress: CourseProgress | undefined, { opened, limit = 60 }: { opened?: string; limit?: number } = {}): CourseSuggestion[] {
  if (!progress) return [];
  const from = progress.units.findIndex((u) => !u.done);
  const words = progress.units.flatMap((u, i) => (from < 0 || i < from ? [] : u.words.filter((w) => !w.noteIds.length)
    .map((w): CourseSuggestion => ({ word: w.word, meaning: w.meaning, unit: u.unit.id, unitTitle: unitTitle(progress, i) }))));
  return [...words.filter((w) => w.unit === opened), ...words.filter((w) => w.unit !== opened)].slice(0, limit);
}

/**
 * How much of a unit has been met, 0 to 1, for its meter: its words answered out of the `COURSE_DONE_SHARE` it needs, and
 * its points' and frames' cards answered, each counted as one word. 1 once the course moves on from it (`unitMet`).
 */
export function unitShare(u: UnitProgress): number {
  if (unitMet(u)) return 1;
  const cards = [...u.points, ...u.frames].filter((p) => counts(p.state));
  const words = Math.ceil(u.words.length * COURSE_DONE_SHARE);
  return (Math.min(u.started, words) + cards.filter((p) => p.state === 'learning' || p.state === 'settled').length) / (words + cards.length);
}

/** The levels every unit of which is done, in course order: "A1 done". */
export const levelsDone = (p: CourseProgress): CourseUnit['level'][] =>
  [...new Set(p.units.map((u) => u.unit.level))].filter((level) => p.units.every((u) => u.unit.level !== level || u.done));

/** What the learner can do in the language, by its course: each unit that is done, then the unit under way. */
export interface CanDo { unit: number; goal: string; done: boolean }

export const canDo = (p: CourseProgress | undefined): CanDo[] =>
  (p?.units ?? []).flatMap((u, unit) => (u.done || unit === p?.current ? [{ unit, goal: u.unit.goal, done: u.done }] : []));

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
export const courseDeck = (notes: Iterable<Note>, language: Language): string | undefined => courseDecks(notes).get(language);

/** `courseDeck` for every language the notes are in, by language, from one pass over them. */
function courseDecks(notes: Iterable<Note>): Map<string, string> {
  // Each language's decks first, since a collection has many notes and few decks.
  const decks = new Map<string, Set<string>>();
  for (const n of notes) {
    if (n.tags.includes(SKILL_TAG) || !isOmnilanguage(n)) continue;
    const language = speechLangFor(n)?.split('-')[0];
    if (language) (decks.get(language) ?? decks.set(language, new Set()).get(language)!).add(n.deck);
  }
  const out = new Map<string, string>();
  for (const [language, names] of decks) {
    let shared: string[] | undefined;
    for (const name of names) {
      const parts = name.split('::');
      if (!shared) { shared = parts; continue; }
      let i = 0;
      while (i < shared.length && i < parts.length && shared[i] === parts[i]) i++;
      shared = shared.slice(0, i);
    }
    if (shared?.length) out.set(language, shared.join('::'));
  }
  return out;
}

/** Every course's progress in the collection, by language, for the languages with a course and notes. `once` as `courseProgress` takes it. */
export function coursesIn(notes: Iterable<Note>, cards: readonly CourseCard[], once: ReadonlySet<string>): CourseProgress[] {
  const all = [...notes];
  const decks = courseDecks(all);
  const byNote = cardsByNote(cards);
  return (Object.keys(COURSES) as Language[]).flatMap((language) => {
    const deck = decks.get(language);
    const progress = deck ? progressOf(language, deck, all, byNote, once) : undefined;
    return progress ? [progress] : [];
  });
}

/** The notes every course wants started first (`courseWordsWanted`): what the deck list and Review pass `boostFor` as `courseWords`. It asks only which words have started, so it needs no history. */
export function courseWordsIn(notes: Iterable<Note>, cards: readonly CourseCard[]): Set<string> {
  return new Set(coursesIn(notes, cards, new Set()).flatMap((p) => [...courseWordsWanted(p)]));
}
