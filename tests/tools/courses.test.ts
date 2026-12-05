import { describe, expect, it } from 'vitest';
import type { Card, Note } from '../../src/core/types';
import { SKILL_DRILL_TAG, SKILL_TAG } from '../../src/core/skillTag';
import {
  COURSES, courseDeck, coursePointOrder, coursePosition, courseProgress, coursesIn, courseSuggestions, courseWordsIn, courseWordsWanted, frameStepId, pointsSettled, unitShare, wordsUnit,
} from '../../src/tools/courses';
import { POLISH_COURSE } from '../../src/tools/courses/polish';
import { BUILTIN_PATTERNS } from '../../src/tools/frames';
import { DRILL_STEPS } from '../../src/tools/skills';
import { omniNote } from '../support/fixtures';

const DECK = '👅 Languages::💈 Polski';
const word = (id: string, entry: string, deck = `${DECK}::Tier 1`): Note => ({ ...omniNote({ Entry: entry, Meaning: entry, Language: 'Polish', Transliteration: '' }), id, deck });
const skill = (id: string, step: string): Note => ({ id, deck: `${DECK}::Skills`, model: 'Basic', fields: { Front: step, Back: '' }, tags: [SKILL_TAG, `${SKILL_DRILL_TAG}${step}`] });
/** A card: new, being learned (state 1), or reviewed `days` out (state 2). */
const card = (noteId: string, at: 'new' | 'learning' | number, over: Partial<Card> = {}): Card => ({
  id: `c-${noteId}-${Math.random()}`, noteId, kind: 'front', suspended: false, retired: false,
  sched: { state: at === 'new' ? 0 : at === 'learning' ? 1 : 2, scheduledDays: typeof at === 'number' ? at : 0 },
  ...over,
} as unknown as Card);

const unitWords = (i: number) => POLISH_COURSE[i].words.map(([w]) => w);

describe('the Polish course', () => {
  it('is 24 units, twelve A1 then twelve A2, of about twenty words, with no word in two units', () => {
    expect(POLISH_COURSE.length).toBe(24);
    expect(POLISH_COURSE.map((u) => u.level)).toEqual([...Array(12).fill('A1'), ...Array(12).fill('A2')]);
    expect(new Set(POLISH_COURSE.map((u) => u.id)).size).toBe(24);
    for (const u of POLISH_COURSE) expect(u.words.length, u.id).toBeGreaterThanOrEqual(18);
    const all = POLISH_COURSE.flatMap((u) => u.words.map(([w]) => w.toLowerCase()));
    expect(all.filter((w, i) => all.indexOf(w) !== i)).toEqual([]);
  });

  it('teaches only points a Polish pattern practices, and frames Polish says as frames of their own', () => {
    const patterns = Object.values(BUILTIN_PATTERNS.pl ?? {});
    for (const u of POLISH_COURSE) {
      for (const p of u.points) expect(patterns.some((x) => x.point === p), `${u.id} ${p}`).toBe(true);
      for (const f of u.frames ?? []) {
        expect(BUILTIN_PATTERNS.pl?.[f], `${u.id} ${f}`).toBeDefined();
        expect(BUILTIN_PATTERNS.pl?.[f]?.point, `${u.id} ${f}`).toBeUndefined();
      }
    }
  });

  it('orders the points as the units teach them', () => {
    expect(coursePointOrder('pl')).toEqual(['pl.czy', 'pl.accusative', 'pl.negation', 'pl.genitive', 'pl.locative', 'pl.past', 'pl.instrumental', 'pl.dative', 'pl.imperfective', 'pl.future', 'pl.conditional', 'pl.perfective']);
    expect(coursePosition('pl', 'pl.past')).toBe(5);
    expect(coursePosition('pl', 'pl.future')).toBe(9);
    expect(coursePosition('pl', 'pl.modals')).toBeUndefined();
    expect(coursePosition('th', 'th.yes_no')).toBeUndefined();
  });

  it("names a frame's step as skills.ts does", () => {
    const ids = new Set(DRILL_STEPS.map((s) => s.id));
    for (const u of POLISH_COURSE) for (const f of u.frames ?? []) expect(ids.has(frameStepId('pl', f)), f).toBe(true);
  });
});

describe('progress, read from the cards', () => {
  const hello = unitWords(0);

  it('finds the deck over the Tier subdecks, and matches words by headword whatever their case', () => {
    const notes = [word('a', 'Cześć'), word('b', 'tak', `${DECK}::Tier 2`), skill('s', 'grammar-pl.czy')];
    expect(courseDeck(notes, 'pl')).toBe(DECK);
    expect(courseDeck(notes, 'de')).toBeUndefined();
    const p = courseProgress('pl', DECK, notes, [card('a', 'new'), card('b', 30)])!;
    expect(p.units[0].inDeck).toBe(2);
    expect(p.units[0].words.find((w) => w.word === 'cześć')?.noteIds).toEqual(['a']);
    expect(p.units[0].settled).toBe(1);
    expect(p.units[0].points).toEqual([{ point: 'pl.czy', state: 'none' }]);
    expect(courseProgress('th', DECK, notes, [])).toBeUndefined();
  });

  it('reads a point or frame card as waiting, new, learning or settled, and none when there is no card', () => {
    const notes = [skill('g', 'grammar-pl.czy'), skill('f', frameStepId('pl', 'want-to'))];
    const at = (g: Card[], f: Card[]) => { const p = courseProgress('pl', DECK, notes, [...g, ...f])!; return [p.units[0].points[0].state, p.units[2].frames[0].state]; };
    expect(at([card('g', 'new', { suspended: true })], [])).toEqual(['waiting', 'none']);
    expect(at([card('g', 'learning')], [card('f', 'new')])).toEqual(['learning', 'new']);
    expect(at([card('g', 3)], [card('f', 9)])).toEqual(['learning', 'settled']);
  });

  it('calls a unit done once nine in ten of its words and its grammar have settled', () => {
    const notes = [...hello.map((w, i) => word(`w${i}`, w)), skill('g', 'grammar-pl.czy')];
    const settledWords = (n: number) => hello.map((_, i) => card(`w${i}`, i < n ? 10 : 'new'));
    expect(courseProgress('pl', DECK, notes, [...settledWords(18), card('g', 10)])!.units[0].done).toBe(true);
    expect(courseProgress('pl', DECK, notes, [...settledWords(17), card('g', 10)])!.units[0].done).toBe(false);
    expect(courseProgress('pl', DECK, notes, [...settledWords(20), card('g', 'learning')])!.units[0].done).toBe(false);
    // With no grammar card at all, nothing in Review could settle it, so it doesn't hold the unit back.
    const noGrammar = courseProgress('pl', DECK, notes.slice(0, -1), settledWords(18))!;
    expect(noGrammar.units[0].done).toBe(true);
    expect(noGrammar.current).toBe(1);
  });

  it("wants the first unit's unstarted words, then the next unit's once every word of it is started", () => {
    const notes = [word('a', 'cześć'), word('b', 'tak'), word('c', 'rodzina'), word('d', 'mama'), word('z', 'zebra')];
    const first = courseProgress('pl', DECK, notes, [card('a', 'learning'), card('b', 'new'), card('c', 'new'), card('d', 'new'), card('z', 'new')])!;
    expect(wordsUnit(first)?.unit.id).toBe('pl-hello');
    expect([...courseWordsWanted(first)]).toEqual(['b']);
    // Started is enough: the next unit's words don't wait for these to settle.
    const next = courseProgress('pl', DECK, notes, [card('a', 'learning'), card('b', 'learning'), card('c', 'new'), card('d', 'new'), card('z', 'new')])!;
    expect(wordsUnit(next)?.unit.id).toBe('pl-family');
    expect([...courseWordsWanted(next)].sort()).toEqual(['c', 'd']);
    expect([...courseWordsWanted(undefined)]).toEqual([]);
    expect([...courseWordsIn(notes, [card('a', 'learning'), card('b', 'new')])]).toEqual(['b']);
  });

  it("offers the words the deck lacks from the current unit on, in course order, and none from a unit that's done", () => {
    const notes = [word('a', 'tak')];
    const p = courseProgress('pl', DECK, notes, [card('a', 'new')])!;
    const offered = courseSuggestions(p, 500);
    expect(offered[0]).toEqual({ word: 'cześć', meaning: 'hi; bye', unit: 'Hello' });
    expect(offered.some((w) => w.word === 'tak')).toBe(false);
    expect(offered.length).toBe(POLISH_COURSE.flatMap((u) => u.words).length - 1);
    expect(courseSuggestions(p).length).toBe(60);
    expect(courseSuggestions(undefined)).toEqual([]);
    const fromSecond = courseSuggestions({ ...p, current: 1 }, 1);
    expect(fromSecond[0].unit).toBe('Family');
  });

  it("measures a unit's words against the share it needs, and its grammar card as one word", () => {
    const notes = [...hello.map((w, i) => word(`w${i}`, w)), skill('g', 'grammar-pl.czy')];
    const at = (n: number, g: Card) => courseProgress('pl', DECK, notes, [...hello.map((_, i) => card(`w${i}`, i < n ? 10 : 'new')), g])!.units[0];
    expect(unitShare(at(0, card('g', 'new')))).toBe(0);
    expect(unitShare(at(9, card('g', 10)))).toBeCloseTo(10 / 19);
    expect(unitShare(at(20, card('g', 'learning')))).toBeCloseTo(18 / 19);
    expect(unitShare(at(18, card('g', 10)))).toBe(1);
  });

  it('counts the grammar points settled, each once', () => {
    const notes = [skill('g', 'grammar-pl.czy'), skill('h', 'grammar-pl.past')];
    expect(pointsSettled(courseProgress('pl', DECK, notes, [card('g', 10), card('h', 'learning')])!)).toEqual({ settled: 1, of: 12 });
  });

  it('lists a course for each language with one and notes in the collection', () => {
    expect(coursesIn([word('a', 'tak')], []).map((p) => p.language)).toEqual(['pl']);
    expect(coursesIn([omniNote()], [])).toEqual([]);
    expect(Object.keys(COURSES)).toEqual(['pl']);
  });
});
