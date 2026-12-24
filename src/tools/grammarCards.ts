import type { Language } from '../reader/api';
import { isInDeck } from '../core/deckTree';
import { GRAMMAR_POINTS, grammarPoint } from '../core/grammar';
import { GRAMMAR_STEP_PREFIX, SKILL_DRILL_TAG, SKILL_TAG } from '../core/skillTag';
import type { Note } from '../core/types';
import { CATEGORY_LABELS, FRAME_PATTERNS, KEEP_FILLERS, drawFrameQuestion, fillersFor, frameQuestionKey, frameSaying, framesIn, type FrameFiller, type FrameQuestion } from './frames';
import { moreWords } from './skillWords';
import { chooseExamples } from './frameLesson';
import { pickOther } from './random';
import { coursePosition } from './courses';

/**
 * A grammar point as a card in Review: the frames whose pattern names the point (`FramePattern.point`), asked a few
 * at a time with the learner's own words in the slot, so every showing is new short sentences to say and never a gap
 * to fill. The card's first showing opens with the point's lesson (its explanation from the catalog, and examples
 * made here from the same frames). The plain sentences come first; the negative and past ones (`later`) join once
 * the card has settled. Like every drill, nothing here rates or schedules: the learner's tap on the card is the rating.
 */

/**
 * How many new grammar cards a deck has waiting to be started (released, never answered), for sizing the day: each opens
 * with its lesson. A count for Today's plan only; which cards come up is the queue's to say.
 */
export function newLessons(notes: Iterable<Pick<Note, 'id' | 'deck' | 'tags'>>, cards: Iterable<{ noteId: string; suspended?: boolean; retired?: boolean; sched: { state: number } }>, deck: string): number {
  const grammar = new Set<string>();
  for (const n of notes) if (isInDeck(n.deck, deck) && n.tags.includes(SKILL_TAG) && n.tags.some((t) => t.startsWith(`${SKILL_DRILL_TAG}${GRAMMAR_STEP_PREFIX}`))) grammar.add(n.id);
  let count = 0;
  for (const c of cards) if (grammar.has(c.noteId) && c.sched.state === 0 && !c.suspended && !c.retired) count++;
  return count;
}

/** How many sentences a grammar card asks each time it comes up. */
export const GRAMMAR_QUESTIONS = 4;

/** How many different sentences a point needs before its card is released: a round that asks none of them twice. */
export const MIN_SENTENCES = GRAMMAR_QUESTIONS;
/** And from how many different words, since a point with four patterns could make its round from a single one. */
export const MIN_WORDS = 3;

/** A point's frames in a language, by frame id: the plain ones, and the ones that join later. */
export interface PointFrames { point: string; title: string; base: string[]; later: string[] }

/**
 * The grammar point whose card asks a language's pattern for `frameId`, if any: the point the pattern names, when that
 * point has a card (`framesOfPoint`). A pattern naming a point with no plain sentence yet is still a frame of its own.
 */
export function framePoint(language: Language, frameId: string): string | undefined {
  const point = FRAME_PATTERNS[language]?.[frameId]?.point;
  return point && framesOfPoint(language, point, false).length > 0 ? point : undefined;
}

/**
 * The points a language has cards for, in the order they're learned: its course's order first (`coursePosition`,
 * src/tools/courses.ts), then the catalog's `level` for a point no unit teaches or a language with no course. Each
 * is a point some pattern names and that has a plain sentence to start with. A point the catalog doesn't have is left out.
 * `releasable` starts each once the ones before it have settled, and the MCP writes their notes in this order
 * (frames_catalog.json's `course`).
 */
export function pointFrames(language: Language): PointFrames[] {
  const by = new Map<string, PointFrames>();
  for (const saying of framesIn(language)) {
    const id = saying.pattern.point;
    const point = id ? grammarPoint(id) : undefined;
    if (!id || !point || point.language !== language) continue;
    const found = by.get(id) ?? { point: id, title: point.name, base: [], later: [] };
    (saying.pattern.later ? found.later : found.base).push(saying.frame.id);
    by.set(id, found);
  }
  const level = (id: string) => GRAMMAR_POINTS.find((p) => p.id === id)?.level ?? Number.MAX_SAFE_INTEGER;
  const course = (id: string) => coursePosition(language, id) ?? Number.MAX_SAFE_INTEGER;
  return [...by.values()].filter((p) => p.base.length > 0).sort((a, b) => course(a.point) - course(b.point) || level(a.point) - level(b.point));
}

/**
 * The frames a point's card asks: the plain ones, with the later ones once `later` is set; none for a point with no card
 * (`pointFrames`). Read for the one point, since every question drawn asks for it and `pointFrames` works out and sorts them all.
 */
export function framesOfPoint(language: Language, point: string, later: boolean): string[] {
  if (grammarPoint(point)?.language !== language) return [];
  const sayings = framesIn(language).filter((s) => s.pattern.point === point);
  const base = sayings.filter((s) => !s.pattern.later);
  if (!base.length) return [];
  return [...base, ...(later ? sayings.filter((s) => s.pattern.later) : [])].map((s) => s.frame.id);
}

/** The frames of `ids` that have a word to ask with. */
const usable = (language: Language, ids: readonly string[], fillers: readonly FrameFiller[]): string[] =>
  ids.filter((id) => { const saying = frameSaying(language, id); return !!saying && fillersFor(fillers, saying).length > 0; });

/**
 * How many different sentences a point's plain frames can make with `fillers`, and the kinds of word they take:
 * what a card is released on (`MIN_SENTENCES`) and kept running on (`KEEP_FILLERS`).
 */
export function pointSentences(language: Language, point: string, fillers: readonly FrameFiller[]): { have: number; words: string } {
  const { have, words } = pointWords(language, point, fillers);
  return { have, words };
}

/** `pointSentences`, with how many different words those sentences use between them. With `enough`, it stops at the first frame that has that many words: no count past it is needed. */
function pointWords(language: Language, point: string, fillers: readonly FrameFiller[], enough = Infinity): { have: number; different: number; words: string } {
  const sayings = framesOfPoint(language, point, false).flatMap((id) => frameSaying(language, id) ?? []);
  const fit: FrameFiller[] = [];
  for (const s of sayings) {
    const found = fillersFor(fillers, s, enough);
    fit.push(...found);
    if (found.length >= enough) break;
  }
  const kinds = [...new Set(sayings.flatMap((s) => s.slot))].map((c) => CATEGORY_LABELS[c]);
  return { have: fit.length, different: new Set(fit.map((f) => f.id)).size, words: `${kinds.join(' or ')} words` };
}

/** As many words as settle every line `pointMissing` draws: one frame with these has the sentences and the different words. */
const POINT_ENOUGH = Math.max(MIN_SENTENCES, MIN_WORDS, KEEP_FILLERS);

/**
 * How many different sentences a point's card can ask: its frames (with the later ones when `later`) times the words
 * that fit each. A round asks no more than this, since past it a sentence could only come up twice.
 */
export function sentenceCount(language: Language, point: string, fillers: readonly FrameFiller[], later: boolean): number {
  return framesOfPoint(language, point, later).reduce((n, id) => { const saying = frameSaying(language, id); return n + (saying ? fillersFor(fillers, saying).length : 0); }, 0);
}

/** What a point's card still waits for, said for a person, or undefined when it has enough: a waiting card needs more than a running one, as a frames card does. */
export function pointMissing(language: Language, point: string, fillers: readonly FrameFiller[], running: boolean): string | undefined {
  const { have, different, words } = pointWords(language, point, fillers, POINT_ENOUGH);
  if (running) return have < KEEP_FILLERS ? moreWords(MIN_SENTENCES - have, words) : undefined;
  const short = Math.max(MIN_SENTENCES - have, MIN_WORDS - different);
  return short > 0 ? moreWords(short, words) : undefined;
}

/**
 * A question for a point's card: one of its frames that has a word, not the frame asked just before while there is
 * another, with a word that fits. Undefined when no frame has a word. `asked` is the round's questions so far
 * (`frameQuestionKey`): a frame with nothing else to ask gives its turn to one that has, or a frame one word fits would
 * ask its one sentence every other question.
 */
export function drawPointQuestion(language: Language, point: string, fillers: readonly FrameFiller[], later: boolean, previous?: FrameQuestion, random: () => number = Math.random, asked: readonly string[] = []): FrameQuestion | undefined {
  const all = usable(language, framesOfPoint(language, point, later), fillers);
  if (!all.length) return undefined;
  const left = (id: string) => fillers.filter((f) => !asked.includes(frameQuestionKey({ frame: id, filler: f })));
  const open = asked.length ? all.filter((id) => usable(language, [id], left(id)).length > 0) : all;
  const ids = open.length ? open : all;
  const last = previous ? ids.indexOf(previous.frame) : -1;
  const frame = ids[pickOther(ids.length, ids.length > 1 && last >= 0 ? last : undefined, random)];
  return drawFrameQuestion(language, frame, open.length ? left(frame) : fillers, previous, random);
}

/** A point's lesson's examples, from its plain frames that have a word (`chooseExamples`), for the round `asked` it opens. */
export const lessonExamples = (language: Language, point: string, fillers: readonly FrameFiller[], asked: readonly FrameQuestion[], random: () => number = Math.random): FrameQuestion[] =>
  chooseExamples(language, usable(language, framesOfPoint(language, point, false), fillers), fillers, asked, random);
