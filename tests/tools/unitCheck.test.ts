import { describe, expect, it } from 'vitest';
import type { Card, Note } from '../../src/core/types';
import type { ReaderText } from '../../src/reader/api';
import { courseProgress, unitMet, type CourseProgress, type UnitProgress } from '../../src/tools/courses';
import { POLISH_COURSE } from '../../src/tools/courses/polish';
import type { FrameFiller } from '../../src/tools/frames';
import {
  canDo, CHECK_PARTS, checkLines, checkOpen, checkRow, checkToTake, levelsPassed, missedPart, missedParts, parseUnitChecks, partHelp, partsToTake, partWords,
  recordPart, saidRight, sayQuestions, textPartQuestions, unitPassed, type UnitCheckRecord,
} from '../../src/tools/unitCheck';
import { omniNote } from '../support/fixtures';

const DECK = '👅 Languages::💈 Polski';
const word = (id: string, entry: string): Note => ({ ...omniNote({ Entry: entry, Meaning: entry, Language: 'Polish', Transliteration: '' }), id, deck: `${DECK}::Tier 1` });
const card = (noteId: string, at: 'new' | 'learning' | number): Card => ({
  id: `c-${noteId}`, noteId, kind: 'front', suspended: false, retired: false,
  sched: { state: at === 'new' ? 0 : at === 'learning' ? 1 : 2, scheduledDays: typeof at === 'number' ? at : 0 },
} as unknown as Card);

const empty = courseProgress('pl', DECK, [], [], new Set())!;
/** The course with its units changed as `change` says. */
const withUnits = (change: (u: UnitProgress, i: number) => Partial<UnitProgress>, current?: number): CourseProgress =>
  ({ ...empty, units: empty.units.map((u, i) => ({ ...u, ...change(u, i) })), current });
const passAll = (records: UnitCheckRecord[], unit: string): UnitCheckRecord[] =>
  (['listen', 'say', 'read'] as const).reduce((r, part) => recordPart(r, 'pl', unit, part, 3, 3, 1), records);

describe('a unit check', () => {
  it('passes a part at two of three, and keeps a pass when the part is taken again', () => {
    let r = recordPart([], 'pl', 'pl-cafe', 'listen', 3, 3, 10);
    r = recordPart(r, 'pl', 'pl-cafe', 'say', 1, 3, 10);
    r = recordPart(r, 'pl', 'pl-cafe', 'read', 2, 3, 10);
    expect(missedParts(r[0])).toEqual(['say']);
    expect(unitPassed(r[0])).toBe(false);
    expect(partsToTake(r[0])).toEqual(['say']);
    r = recordPart(r, 'pl', 'pl-cafe', 'say', 2, 3, 20);
    expect(unitPassed(r[0])).toBe(true);
    r = recordPart(r, 'pl', 'pl-cafe', 'say', 0, 3, 30);
    expect(unitPassed(r[0])).toBe(true);
    expect(r).toHaveLength(1);
    expect(partsToTake(undefined)).toEqual(['listen', 'say', 'read']);
  });

  it("leaves a part alone when there were too few questions to pass it", () => {
    const before = recordPart([], 'pl', 'pl-cafe', 'say', 1, 3, 10);
    expect(recordPart(before, 'pl', 'pl-cafe', 'listen', 1, 1, 20)).toEqual(before);
    expect(recordPart([], 'pl', 'pl-cafe', 'read', 0, 0, 20)).toEqual([]);
    expect(missedParts(recordPart(before, 'pl', 'pl-cafe', 'read', 2, 2, 20)[0])).toEqual(['say']);
  });

  it('opens once nine in ten of the words have been answered and the grammar cards are in Review', () => {
    const hello = empty.units[0];
    const words = hello.words.length;
    const answered = Math.ceil(words * 0.9);
    expect(unitMet({ ...hello, started: answered - 1, points: [{ point: 'pl.czy', state: 'learning' }] })).toBe(false);
    expect(unitMet({ ...hello, started: answered, points: [{ point: 'pl.czy', state: 'new' }] })).toBe(false);
    expect(unitMet({ ...hello, started: answered, points: [{ point: 'pl.czy', state: 'learning' }] })).toBe(true);
    // A point with no card, or one the learner stopped, doesn't hold it back, as it doesn't hold back the unit.
    expect(unitMet({ ...hello, started: answered, points: [{ point: 'pl.czy', state: 'none' }] })).toBe(true);
    expect(unitMet({ ...hello, started: answered, points: [{ point: 'pl.czy', state: 'stopped' }] })).toBe(true);
    expect(unitMet({ ...hello, done: true })).toBe(true);
  });

  it('waits to be taken in the first unit open and not passed, earlier ones first for a deck that skipped ahead', () => {
    const p = withUnits((u, i) => ({ done: i < 3 }), 3);
    expect(checkToTake(p, [])).toBe(0);
    const passed = [0, 1, 2].reduce((r, i) => passAll(r, POLISH_COURSE[i].id), [] as UnitCheckRecord[]);
    expect(checkToTake(p, passed.slice(0, 1))).toBe(1);
    expect(checkToTake(p, passed)).toBeUndefined();
  });

  it("says on each unit's own card what its check is waiting on", () => {
    const p = withUnits((u, i) => ({ done: i <= 3 }), 4);
    const id = POLISH_COURSE[3].id;
    expect(checkRow(p, 4, [])).toEqual({ detail: "Opens once this unit's words and grammar are in Review", open: false, done: false, missed: false });
    expect(checkRow(p, 3, [])).toEqual({ detail: 'About 5 minutes', open: true, done: false, missed: false });
    const missed = recordPart([], 'pl', id, 'say', 1, 3, 5);
    expect(checkRow(p, 3, missed)).toEqual({ detail: 'Speaking to take again', open: true, done: false, missed: true });
    expect(checkRow(p, 3, recordPart(missed, 'pl', id, 'read', 0, 3, 5)).detail).toBe('2 parts to take again');
    expect(checkRow(p, 3, passAll([], id))).toEqual({ detail: 'Passed', open: true, done: true, missed: false });
  });

  it('opens for its sentences once a text has covered the rest and most of the unit is in Review', () => {
    const id = POLISH_COURSE[4].id;
    const words = POLISH_COURSE[4].words.length;
    const at = (started: number, state: 'new' | 'learning' = 'learning') => withUnits((_, i) => (i === 4 ? { started, points: [{ point: 'pl.czy', state }], frames: [] } : { done: i < 4 }), 4);
    const read = recordPart(recordPart([], 'pl', id, 'listen', 3, 3, 1), 'pl', id, 'read', 2, 3, 1);
    const open = (p: CourseProgress, r: UnitCheckRecord[]) => checkOpen(p.units[4], r[0]);
    const most = Math.ceil(words * 0.8);
    expect(open(at(most), read)).toBe(true);
    expect(open(at(most), [])).toBe(false);
    expect(open(at(most), recordPart([], 'pl', id, 'listen', 3, 3, 1))).toBe(false);
    expect(open(at(Math.floor(words / 2)), read)).toBe(false);
    expect(open(at(most, 'new'), read)).toBe(false);
    // The rest of the units' checks are passed, so this one's sentences are what Today names.
    const others = POLISH_COURSE.slice(0, 4).reduce((r, u) => passAll(r, u.id), read);
    expect(checkToTake(at(most), others)).toBe(4);
    expect(checkToTake(at(3), others)).toBeUndefined();
    expect(partsToTake(read[0])).toEqual(['say']);
  });

  it("says on the unit's page what a text covers, then how each part stands", () => {
    const id = POLISH_COURSE[4].id;
    const locked = "Opens once this unit's words and grammar are in Review";
    const p = withUnits((_, i) => ({ done: i < 4 }), 4);
    const met = withUnits(() => ({ done: true }));
    expect(checkLines(p, 4, [], undefined)).toEqual([locked]);
    expect(checkLines(met, 4, [], undefined)).toEqual(['About 5 minutes']);
    expect(checkLines(p, 4, [], 'The episode')).toEqual(['The episode covers Listening and Reading', 'Then 3 sentences to say']);
    const heard = recordPart([], 'pl', id, 'listen', 3, 3, 1);
    expect(checkLines(met, 4, heard, 'The episode')).toEqual(['Listening passed', 'Reading still to take', '3 sentences to say']);
    expect(checkLines(met, 4, recordPart(heard, 'pl', id, 'read', 1, 3, 1), undefined)).toEqual(['Listening passed', 'Reading to take again', '3 sentences to say']);
    const read = recordPart(heard, 'pl', id, 'read', 3, 3, 1);
    expect(checkLines(p, 4, read, undefined)).toEqual(['Listening passed', 'Reading passed', '3 sentences to say', locked]);
    expect(checkLines(met, 4, recordPart(read, 'pl', id, 'say', 1, 3, 1), undefined).at(-1)).toBe('Speaking to take again');
    expect(checkLines(met, 4, passAll([], id), undefined)).toEqual(['Passed']);
  });

  it('says a level is done once every unit of it has passed', () => {
    const a1 = POLISH_COURSE.filter((u) => u.level === 'A1').reduce((r, u) => passAll(r, u.id), [] as UnitCheckRecord[]);
    expect(levelsPassed(empty, [])).toEqual([]);
    expect(levelsPassed(empty, a1)).toEqual(['A1']);
    expect(levelsPassed(empty, a1.slice(1))).toEqual([]);
  });

  it('checks off what each passed unit is for, then the unit under way', () => {
    const at = { ...empty, current: 2 };
    const goal = (i: number) => POLISH_COURSE[i].goal;
    expect(canDo(at, [])).toEqual([{ unit: 2, goal: goal(2), done: false }]);
    expect(canDo(at, passAll(passAll([], 'pl-hello'), 'pl-cafe'))).toEqual([{ unit: 0, goal: goal(0), done: true }, { unit: 2, goal: goal(2), done: true }]);
    // One part passed isn't the unit, and a language with no course has nothing.
    expect(canDo(at, recordPart([], 'pl', 'pl-hello', 'say', 3, 3, 1)).map((g) => g.unit)).toEqual([2]);
    expect(canDo({ ...empty, current: undefined }, [])).toEqual([]);
    expect(canDo(undefined, [])).toEqual([]);
  });

  it('brings back the part missed last', () => {
    let r = recordPart([], 'pl', 'pl-hello', 'read', 0, 3, 10);
    r = recordPart(r, 'pl', 'pl-family', 'say', 1, 3, 20);
    expect(missedPart([empty], r, undefined)).toEqual({ language: 'pl', unit: 1, part: 'say', at: 20 });
    // An episode waiting for a unit takes its Listening and Reading again, never its sentences.
    expect(missedPart([empty], r, 'pl-family')).toMatchObject({ unit: 1, part: 'say' });
    r = recordPart(r, 'pl', 'pl-family', 'say', 3, 3, 30);
    expect(missedPart([empty], r, undefined)).toEqual({ language: 'pl', unit: 0, part: 'read', at: 10 });
    expect(missedPart([empty], r, 'pl-hello')).toBeUndefined();
    expect(missedPart([empty], recordPart(r, 'pl', 'pl-hello', 'read', 2, 3, 40), undefined)).toBeUndefined();
    for (const part of CHECK_PARTS) expect(partHelp(part)).toMatch(/take this part again\.$/);
  });

  it('reads back what it saved, and nothing from a broken value', () => {
    const r = recordPart([], 'pl', 'pl-hello', 'listen', 2, 3, 10);
    expect(parseUnitChecks(JSON.stringify(r))).toEqual(r);
    expect(parseUnitChecks('nope')).toEqual([]);
    expect(parseUnitChecks('[{"unit": 3}]')).toEqual([]);
    expect(parseUnitChecks(null)).toEqual([]);
  });
});

describe('the Say part', () => {
  const verb = (id: string, text: string, meaning: string): FrameFiller => ({ id, text, meaning, categories: ['action'] });
  const unitVerbs = [verb('a', 'pić', 'to drink'), verb('b', 'jeść', 'to eat'), verb('c', 'płacić', 'to pay')];
  const sequence = (values: number[]) => { let i = 0; return () => values[i++ % values.length]; };

  it("asks three different sentences from the unit's frames, with its own words", () => {
    const qs = sayQuestions('pl', empty, 2, unitVerbs, [], 'khrap', sequence([0, 0.4, 0.8, 0.2]));
    expect(qs).toHaveLength(3);
    expect(new Set(qs.map((q) => q.key)).size).toBe(3);
    for (const q of qs) {
      expect(['Chcę', 'Muszę', 'Mogę'].some((v) => q.text.startsWith(v)), q.text).toBe(true);
      expect(/^I (want|need) to |^I can /.test(q.english), q.english).toBe(true);
    }
  });

  it('asks from the units before it when the unit teaches no frame or point of its own', () => {
    // Every Polish unit teaches one now, so the work unit is shown with none.
    const work = POLISH_COURSE.findIndex((u) => u.id === 'pl-work');
    const bare = { ...empty, units: empty.units.map((u, i) => (i === work ? { ...u, points: [], frames: [] } : u)) };
    const qs = sayQuestions('pl', bare, work, [], unitVerbs, 'khrap', sequence([0.1, 0.5, 0.9]));
    expect(qs.length).toBe(3);
  });

  it('asks fewer when there are no words to make them with', () => {
    // Unit 1's name sentence brings its own names, and is asked once however many it has.
    expect(sayQuestions('pl', empty, 2, [], [], 'khrap').map((q) => q.english)).toEqual([expect.stringMatching(/^My name is /)]);
  });

  it('counts a sentence said with the same words as right, whatever its case and punctuation', () => {
    const q = { key: 'k', english: 'I want to drink.', text: 'Chcę pić' };
    expect(saidRight(q, 'chcę pić.')).toBe(true);
    expect(saidRight(q, 'Chcę jeść')).toBe(false);
    expect(saidRight(q, '  ')).toBe(false);
  });
});

describe('the Listen and Read parts', () => {
  it('splits the words being studied between the two texts', () => {
    const notes = [word('a', 'cześć'), word('b', 'tak'), word('c', 'nie'), word('d', 'dzień dobry')];
    const p = courseProgress('pl', DECK, notes, [card('a', 'learning'), card('b', 10), card('c', 'learning'), card('d', 'new')], new Set())!;
    const listen = partWords(p.units[0], 'listen');
    const read = partWords(p.units[0], 'read');
    expect([...listen, ...read].sort()).toEqual(['cześć', 'nie', 'tak']);
    expect(listen.filter((w) => read.includes(w))).toEqual([]);
  });

  it("asks the text's own questions about what happens, then lines to recognize by ear", () => {
    const line = (english: string, audio = true) => ({ speaker: 'A', english, audio, words: ['Ala', 'ma', 'kota', 'dziś'].map((text) => ({ text, status: 'known' })) });
    const text = {
      lines: [line('One.'), line('Two.'), line('Three.'), line('Four.'), line('Five.')],
      questions: [{ line: 1, question: 'Co?', english: 'What?', choices: ['a', 'b', 'c', 'd'].map((t) => ({ text: t, english: t })), answer: 0 }],
    } as unknown as ReaderText;
    const qs = textPartQuestions(text, () => 0.3);
    expect(qs.map((q) => q.kind)).toEqual(['text', 'listen', 'listen']);
    expect(qs.filter((q) => q.kind === 'listen').every((q) => q.line !== 1)).toBe(true);
  });
});
