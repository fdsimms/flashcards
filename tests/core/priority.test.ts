import { describe, expect, it } from 'vitest';
import { boostFor, releasedReverseCards, SKILL_WORDS_PERCENT, noteHasAnyTag, noteHasTag, parsePriorityNumber, newWordsPart, planPriorityStamps, priorityMatchCount, prioritySettings, suggestTags, tagCounts, SHARE_PHASE, shareOfDay } from '../../src/core/priority';
import type { Card, DeckSettings, Note } from '../../src/core/types';
import { makeCards } from '../../src/core/cards';
import { omniNote } from '../support/fixtures';

const note = (id: string, deck: string, tags: string[]): Note => ({ id, deck, model: 'Basic', fields: {}, tags });
const NOW = new Date(2026, 10, 12, 12);
const on = (extra: DeckSettings = {}): DeckSettings => ({ priorityFirst: true, priorityTag: 'italki', ...extra });

describe('prioritySettings', () => {
  it('is off until switched on, with the defaults', () => {
    expect(prioritySettings('Thai', new Map())).toMatchObject({ on: false, tags: [], days: 14, percent: 50 });
  });
  it('follows the nearest deck that has its own switch', () => {
    const all = new Map<string, DeckSettings>([['Thai', on()], ['Thai::Food', { priorityFirst: false }]]);
    expect(prioritySettings('Thai::Food::Fruit', all).on).toBe(false);
    expect(prioritySettings('Thai::Verbs', all)).toMatchObject({ on: true, owner: 'Thai', tags: ['italki'] });
  });
});

describe('noteHasTag', () => {
  it('matches like Anki: case-insensitive, and a tag also matches its children', () => {
    expect(noteHasTag(note('1', 'Thai', ['ITALKI']), 'italki')).toBe(true);
    expect(noteHasTag(note('1', 'Thai', ['italki::nov']), 'italki')).toBe(true);
    expect(noteHasTag(note('1', 'Thai', ['italkis']), 'italki')).toBe(false);
    expect(noteHasTag(note('1', 'Thai', ['italki']), ' ')).toBe(false);
  });
});

describe('several tags', () => {
  it('reads a setting saved as a space-separated list, and a single old tag', () => {
    expect(prioritySettings('Thai', new Map([['Thai', on({ priorityTag: 'italki  lesson ITALKI' })]])).tags).toEqual(['italki', 'lesson']);
    expect(prioritySettings('Thai', new Map([['Thai', on()]])).tags).toEqual(['italki']);
  });
  it('matches a note with any of them', () => {
    expect(noteHasAnyTag(note('1', 'Thai', ['lesson']), ['italki', 'lesson'])).toBe(true);
    expect(noteHasAnyTag(note('1', 'Thai', ['verb']), ['italki', 'lesson'])).toBe(false);
    expect(noteHasAnyTag(note('1', 'Thai', ['italki']), [])).toBe(false);
  });
  it('boosts and stamps notes with either tag', () => {
    const notes = [note('a', 'Thai', ['italki']), note('b', 'Thai', ['lesson']), note('c', 'Thai', ['verb'])];
    const settings = new Map([['Thai', on({ priorityTag: 'italki lesson' })]]);
    expect([...boostFor({ notes, settings, now: NOW, slotWords: new Set(), courseWords: new Set() })('Thai')!.tagged!.noteIds].sort()).toEqual(['a', 'b']);
    expect(Object.keys(planPriorityStamps(notes, settings, NOW).get('Thai')!.priorityStamps!).sort()).toEqual(['a', 'b']);
  });
  it('counts the notes in the deck the tags would put first', () => {
    const notes = [note('a', 'Thai', ['italki']), note('b', 'Thai::Food', ['lesson']), note('c', 'Polski', ['italki']), note('d', 'Thai', [])];
    expect(priorityMatchCount(notes, 'Thai', ['italki', 'lesson'])).toBe(2);
    expect(priorityMatchCount(notes, 'Thai', [])).toBe(0);
  });
});

describe('suggestTags', () => {
  const notes = [note('a', 'Thai', ['italki', 'noun']), note('b', 'Thai', ['italki', 'verb']), note('c', 'Thai', ['Noun']), note('d', 'Thai', ['irregular'])];
  it('lists tags containing the text, most used first, counting each spelling once', () => {
    expect(suggestTags(tagCounts(notes), 'i', [], 5)).toEqual([{ tag: 'italki', count: 2 }, { tag: 'irregular', count: 1 }]);
    expect(suggestTags(tagCounts(notes), 'OUN', [], 5)).toEqual([{ tag: 'noun', count: 2 }]);
  });
  it('leaves out chosen tags, lists the most used for an empty query, and stops at the limit', () => {
    expect(suggestTags(tagCounts(notes), '', ['Italki'], 2)).toEqual([{ tag: 'noun', count: 2 }, { tag: 'irregular', count: 1 }]);
  });
});

describe('shareOfDay', () => {
  const days = (percent: number, total: number, phase = 0, n = 20) => Array.from({ length: n }, (_, d) => shareOfDay(percent, total, 20_000 + d, phase));
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  it('is the same every day when the share is a whole number of cards', () => {
    expect(new Set(days(50, 20))).toEqual(new Set([10]));
    expect(new Set(days(50, 0))).toEqual(new Set([0]));
  });
  it('comes out exact over the days when it is not, and never two cards apart from one day to the next', () => {
    expect(days(30, 5, 0, 4)).toEqual([1, 2, 1, 2]);
    for (const total of [1, 2, 3, 5, 7, 11, 19]) for (const percent of [25, 30, 50]) for (const phase of Object.values(SHARE_PHASE)) {
      const list = days(percent, total, phase);
      expect(sum(list)).toBe((percent * total * 20) / 100);
      expect(Math.max(...list) - Math.min(...list)).toBeLessThanOrEqual(1);
    }
  });
  it('gives the groups their extra card on different days', () => {
    expect(days(25, 1, SHARE_PHASE.drills, 4)).not.toEqual(days(25, 1, SHARE_PHASE.skill, 4));
  });
  it('has no end without a limit', () => expect(shareOfDay(50, Number.POSITIVE_INFINITY, 1, 0)).toBe(Number.POSITIVE_INFINITY));
});

describe('boostFor', () => {
  const notes = [note('a', 'Thai', ['italki']), note('b', 'Thai', []), note('c', 'Thai::Food', ['italki']), note('d', 'Polski', ['italki'])];
  it('boosts tagged notes inside the deck, and nothing when off', () => {
    const settings = new Map([['Thai', on()]]);
    expect([...boostFor({ notes, settings, now: NOW, slotWords: new Set(), courseWords: new Set() })('Thai')!.tagged!.noteIds].sort()).toEqual(['a', 'c']);
    expect([...boostFor({ notes, settings, now: NOW, slotWords: new Set(), courseWords: new Set() })('Thai::Food')!.tagged!.noteIds]).toEqual(['c']);
    expect(boostFor({ notes, settings, now: NOW, slotWords: new Set(), courseWords: new Set() })('Polski')).toBeUndefined();
    expect(boostFor({ notes, settings: new Map(), now: NOW, slotWords: new Set(), courseWords: new Set() })('Thai')).toBeUndefined();
  });
  it('ends N days after the tag was first seen', () => {
    const stamps = { a: new Date(2026, 10, 1, 12).toISOString(), c: new Date(2026, 9, 20, 12).toISOString() };
    const settings = new Map([['Thai', on({ priorityStamps: stamps, priorityDays: 14 })]]);
    expect([...boostFor({ notes, settings, now: NOW, slotWords: new Set(), courseWords: new Set() })('Thai')!.tagged!.noteIds]).toEqual(['a']);
  });
  it('does nothing without a tag', () => {
    expect(boostFor({ notes, settings: new Map([['Thai', { priorityFirst: true }]]), now: NOW, slotWords: new Set(), courseWords: new Set() })('Thai')).toBeUndefined();
  });
});

describe('planPriorityStamps', () => {
  const notes = [note('a', 'Thai', ['italki']), note('b', 'Thai', [])];
  it('stamps a tagged note once and keeps its date', () => {
    const first = planPriorityStamps(notes, new Map([['Thai', on()]]), NOW);
    const stamped = first.get('Thai')!;
    expect(stamped.priorityStamps).toEqual({ a: NOW.toISOString() });
    expect(planPriorityStamps(notes, new Map([['Thai', stamped]]), new Date(2026, 10, 20))).toEqual(new Map());
  });
  it('drops the stamp when the tag is removed, so tagging again starts a new window', () => {
    const settings = new Map([['Thai', on({ priorityStamps: { a: NOW.toISOString() } })]]);
    const out = planPriorityStamps([note('a', 'Thai', [])], settings, NOW);
    expect(out.get('Thai')!.priorityStamps).toBeUndefined();
  });
  it('writes nothing for a deck that is off', () => {
    expect(planPriorityStamps(notes, new Map([['Thai', { priorityFirst: false, priorityTag: 'italki' }]]), NOW).size).toBe(0);
  });
});

describe('parsePriorityNumber', () => {
  it('accepts whole numbers in range and says what to fix otherwise', () => {
    expect(parsePriorityNumber(' 14 ', 1, 365)).toEqual({ value: 14 });
    expect(parsePriorityNumber('0', 1, 365)).toEqual({ error: 'Enter a whole number from 1 to 365.' });
    expect(parsePriorityNumber('1.5', 1, 365)).toHaveProperty('error');
  });
});

describe('newWordsPart', () => {
  const part = (over: Partial<Parameters<typeof newWordsPart>[0]> = {}) => newWordsPart({ total: 10, drills: 0, seconds: 0, course: 0, ...over });
  it('is the whole day with nothing but words waiting', () => {
    expect(part()).toBe(1);
    expect(part({ total: 0, seconds: 5 })).toBe(1);
    expect(part({ total: Number.POSITIVE_INFINITY, seconds: 5 })).toBe(1);
  });
  it('leaves out the drills and second cards the day has, up to their shares', () => {
    expect(part({ drills: 1 })).toBe(0.9);
    expect(part({ drills: 9, seconds: 40 })).toBeCloseTo(0.2);
    expect(part({ seconds: 2 })).toBe(0.8);
    expect(part({ total: 1, seconds: 40 })).toBe(0.5);
  });
  it("counts second cards only in the room a course's words leave", () => {
    expect(part({ seconds: 40, course: 30 })).toBe(1);
    expect(part({ seconds: 40, course: 7 })).toBe(0.7);
  });
});

describe('the words a skill needs', () => {
  const notes = [note('w1', 'Thai::Skills', ['skill::words']), note('w2', 'Thai::Skills', ['skill::words']), note('c1', 'Thai::Skills', ['skill']), note('x', 'Thai', []), note('p', 'Polski::Skills', ['skill::words'])];
  const first = (root: string, over: Partial<Parameters<typeof boostFor>[0]> = {}) => boostFor({ notes, settings: new Map(), now: NOW, slotWords: new Set(), courseWords: new Set(), ...over })(root);

  it('come first with no setting on, a quarter of the new words and never the skill cards themselves', () => {
    const boost = first('Thai')!;
    expect(boost).toEqual({ skill: { noteIds: new Set(['w1', 'w2']), percent: SKILL_WORDS_PERCENT, capped: new Set(['w1', 'w2']) } });
    expect(SKILL_WORDS_PERCENT).toBe(25);
  });

  it('take in the words a waiting frame or grammar card could use, with the same share but no cap', () => {
    expect(first('Thai', { slotWords: new Set(['x']) })!.skill).toEqual({ noteIds: new Set(['w1', 'w2', 'x']), percent: SKILL_WORDS_PERCENT, capped: new Set(['w1', 'w2']) });
    expect([...first('Thai', { notes: [notes[3]], slotWords: new Set(['x']) })!.skill!.noteIds]).toEqual(['x']);
  });

  it('stay inside the deck being studied, and give nothing where there are none', () => {
    expect([...first('Polski')!.skill!.noteIds]).toEqual(['p']);
    expect(first('Thai', { notes: [notes[3]] })).toBeUndefined();
  });

  it("keep a share of their own beside the deck's tagged cards and a course's words", () => {
    const tagged = [...notes, note('t', 'Thai', ['italki'])];
    const boost = first('Thai', { notes: tagged, settings: new Map([['Thai', on({ priorityPercent: 60 })]]), courseWords: new Set(['x']) })!;
    expect(boost).toEqual({
      tagged: { noteIds: new Set(['t']), percent: 60 },
      skill: { noteIds: new Set(['w1', 'w2']), percent: SKILL_WORDS_PERCENT, capped: new Set(['w1', 'w2']) },
      course: new Set(['x']),
    });
  });

  it("gives a course's words to the deck the course reads", () => {
    expect([...first('Thai', { courseWords: new Set(['x']) })!.course!]).toEqual(['x']);
    expect(first('Polski', { courseWords: new Set(['x']) })!.course).toBeUndefined();
  });

  it("puts the words a waiting card could use with the course's while its language has some, and leaves another language's with the skills'", () => {
    const all = [...notes, { ...note('y', 'Thai', []), fields: { Language: 'Thai' } }, { ...note('z', 'Thai', []), fields: { Language: 'Thai' } }, { ...note('q', 'Polski', []), fields: { Language: 'Polish' } }].map((n) => ({ ...n, deck: `Languages::${n.deck}` }));
    const boost = first('Languages', { notes: all, slotWords: new Set(['z', 'q']), courseWords: new Set(['y']) })!;
    expect([...boost.course!].sort()).toEqual(['y', 'z']);
    expect([...boost.skill!.noteIds].sort()).toEqual(['p', 'q', 'w1', 'w2']);
  });
});

describe('releasedReverseCards', () => {
  const note = { ...omniNote({ GenerateReverse: 'y', GenerateAudioCard: 'y' }), id: 'w' };
  const cardsOf = (forward: Partial<Card['sched']> & { suspended?: boolean }) => makeCards(note, NOW).map((c) => {
    if (c.kind !== 'forward') return c;
    const { suspended = false, ...sched } = forward;
    return { ...c, suspended, sched: { ...c.sched, ...sched } };
  });
  it("names a started word's new reverse and listening cards", () => {
    expect([...releasedReverseCards(cardsOf({ state: 1 }), [note], new Set())].sort()).toEqual(['w:audio', 'w:reverse']);
    expect([...releasedReverseCards(cardsOf({ state: 2, scheduledDays: 10 }), [note], new Set())].sort()).toEqual(['w:audio', 'w:reverse']);
  });
  it("names nothing for a word not started, a suspended forward card, or a reverse card already started", () => {
    expect(releasedReverseCards(cardsOf({ state: 0 }), [note], new Set()).size).toBe(0);
    expect(releasedReverseCards(cardsOf({ state: 2, suspended: true }), [note], new Set()).size).toBe(0);
    const started = cardsOf({ state: 2 }).map((c) => (c.kind === 'reverse' ? { ...c, sched: { ...c.sched, state: 1 } } : c));
    expect([...releasedReverseCards(started, [note], new Set())]).toEqual(['w:audio']);
  });
});
