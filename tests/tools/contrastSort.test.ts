import { describe, expect, it } from 'vitest';
import type { Language } from '../../src/reader/api';
import { CONTRAST_SORTS, drawSort, nextSortSet, pileOf, pilesPerRow, putOn, shownMeaning, SORT_SIZE, sortDone, sortDue, sortedFirst, sortReadOn, sortSet, type SortMeanings, type SortRun } from '../../src/tools/contrastSort';
import { CONTRAST_SETS, isGap, showSentence, type ContrastSet } from '../../src/tools/contrasts';
import { unromanized } from '../../src/tools/thai/contrasts';

const all = (Object.entries(CONTRAST_SETS) as [Language, readonly ContrastSet[]][]).flatMap(([language, sets]) => sets.map((set) => ({ language, set })));

/** A run of numbers between 0 and 1, the same each time. */
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

describe('the meanings to sort', () => {
  it('are written for every set, and for no other', () => {
    for (const { set } of all) expect(sortSet(set.id), set.id).toBeDefined();
    const ids = new Set(all.map(({ set }) => set.id));
    for (const meanings of Object.values(CONTRAST_SORTS) as SortMeanings[]) for (const id of Object.keys(meanings)) expect(ids.has(id), id).toBe(true);
    expect(sortSet('pl-aspect-own')).toBeUndefined();
  });

  it('are more than a sort deals, with at least two for every word', () => {
    for (const { set } of all) {
      const { sentences } = sortSet(set.id)!.set;
      expect(sentences.length, set.id).toBeGreaterThan(SORT_SIZE);
      set.words.forEach((w, i) => expect(sentences.filter((s) => s.answer === i).length, `${set.id}: ${w.word}`).toBeGreaterThanOrEqual(2));
    }
  });

  it('have one gap, a word of the set, and English that fits a tile', () => {
    for (const { set, language } of all) {
      const meanings = sortSet(set.id)!.set;
      meanings.sentences.forEach((s, i) => {
        const where = `${set.id}: ${s.tokens.join(' ')}`;
        expect(s.tokens.filter(isGap), where).toHaveLength(1);
        expect(set.words[s.answer], where).toBeDefined();
        expect(s.english.trim(), where).not.toBe('');
        expect(s.english.length, where).toBeLessThanOrEqual(50);
        expect(s.english, where).not.toContain('—');
        expect(s.speaker, where).toBeUndefined();
        expect(showSentence(meanings, i, language)?.filled, where).toBeTruthy();
      });
    }
  });

  it("never repeat one another, or a sentence the card asks", () => {
    for (const { set, language } of all) {
      const meanings = sortSet(set.id)!.set;
      const said = (x: ContrastSet) => x.sentences.map((_, i) => showSentence(x, i, language)!.filled);
      const english = meanings.sentences.map((s) => s.english);
      expect(new Set(english).size, set.id).toBe(english.length);
      expect(new Set(said(meanings)).size, set.id).toBe(meanings.sentences.length);
      expect(said(meanings).filter((s) => said(set).includes(s)), set.id).toEqual([]);
      expect(english.filter((e) => set.sentences.some((s) => s.english === e)), set.id).toEqual([]);
    }
  });

  it('are romanized in Thai', () => {
    const thai = all.filter(({ language }) => language === 'th').map(({ set }) => sortSet(set.id)!.set);
    expect(unromanized(thai)).toEqual([]);
    for (const x of thai) for (const s of x.sentences) expect(s.roman, s.tokens.join(' ')).not.toContain('?');
  });
});

describe('drawSort', () => {
  it('deals the same number each time, none twice, with something for every pile', () => {
    for (const { set } of all) {
      for (let seed = 1; seed < 40; seed++) {
        const run = drawSort(set.id, seeded(seed * 7919))!;
        expect(run.deal).toHaveLength(SORT_SIZE);
        expect(new Set(run.deal).size).toBe(SORT_SIZE);
        expect(new Set(run.deal.map((i) => pileOf(run, i))).size, set.id).toBe(set.words.length);
      }
    }
  });
  it("doesn't always split the piles the same way, so the last ones can't be worked out by counting", () => {
    const counts = new Set(Array.from({ length: 60 }, (_, i) => { const run = drawSort('th-cold', seeded((i + 1) * 104729))!; return run.deal.filter((d) => pileOf(run, d) === 0).length; }));
    expect(counts.size).toBeGreaterThan(1);
  });
  it('has nothing for a set with no meanings', () => expect(drawSort('ru-aspect-own')).toBeUndefined());
});

describe('a sort', () => {
  const start = (): SortRun => drawSort('th-cold', seeded(11))!;
  const right = (run: SortRun) => putOn(run, pileOf(run, run.left[0])!);
  const wrong = (run: SortRun) => putOn(run, 1 - pileOf(run, run.left[0])!);

  it('places a meaning on its pile and goes on to the next', () => {
    const run = start();
    const after = right(run);
    expect(after.placed).toEqual([run.deal[0]]);
    expect(after.left).toEqual(run.deal.slice(1));
    expect(after.first[0]).toBe(true);
    expect(sortDone(after)).toBe(false);
  });

  it('holds a wrong one until it has been read, then asks it again at the end', () => {
    const run = start();
    const held = wrong(run);
    expect(held.wrong).toBe(1 - pileOf(run, run.deal[0])!);
    expect(held.left).toEqual(run.deal);
    expect(held.placed).toEqual([]);
    expect(putOn(held, 0), 'nothing can be placed meanwhile').toBe(held);
    const on = sortReadOn(held);
    expect(on.wrong).toBeUndefined();
    expect(on.left).toEqual([...run.deal.slice(1), run.deal[0]]);
  });

  it('counts only the first try, and ends once everything is placed', () => {
    let run = sortReadOn(wrong(start()));
    while (!sortDone(run)) run = right(run);
    expect(run.placed).toHaveLength(SORT_SIZE);
    expect(sortedFirst(run)).toBe(SORT_SIZE - 1);
    expect(run.first).toEqual([false, true, true, true, true, true]);
    expect(putOn(run, 0)).toBe(run);
    expect(sortReadOn(run)).toBe(run);
  });

  it('shows a meaning with the phrase that says it', () => {
    const run = start();
    const at = sortSet('th-cold')!.set.sentences.findIndex((s) => s.english === 'Water from the fridge');
    expect(shownMeaning(run, at)).toMatchObject({ english: 'Water from the fridge', filled: 'น้ำเย็น', fill: 'เย็น', roman: 'náam yen' });
  });
});

describe('sortDue', () => {
  const card = { newCard: false, results: [] as boolean[], total: 3, sorted: false };
  it('comes before the first question of a new card, and not after it as well', () => {
    expect(sortDue({ ...card, newCard: true })).toBe('before');
    expect(sortDue({ ...card, newCard: true, sorted: true })).toBeUndefined();
    expect(sortDue({ ...card, newCard: true, sorted: true, results: [false, true, true] })).toBeUndefined();
    expect(sortDue({ ...card, newCard: true, results: [true] }), 'one started before there were sorts goes on').toBeUndefined();
  });
  it('comes after the last question of a review with a miss, once', () => {
    expect(sortDue(card)).toBeUndefined();
    expect(sortDue({ ...card, results: [false, true] })).toBeUndefined();
    expect(sortDue({ ...card, results: [false, true, true] })).toBe('after');
    expect(sortDue({ ...card, results: [false, true, true], sorted: true })).toBeUndefined();
    expect(sortDue({ ...card, results: [true, true, true] })).toBeUndefined();
  });
});

describe('pilesPerRow', () => {
  it('puts the piles side by side where they fit', () => {
    expect(pilesPerRow(2, 264, 8, 1)).toBe(2);
    expect(pilesPerRow(3, 326, 8, 1)).toBe(3);
    expect(pilesPerRow(4, 640, 8, 1)).toBe(4);
  });
  it('makes a square of four, and rows of two or three, on a narrow card or with large text', () => {
    expect(pilesPerRow(4, 326, 8, 1)).toBe(2);
    expect(pilesPerRow(3, 264, 8, 1)).toBe(1);
    expect(pilesPerRow(2, 264, 8, 1.6)).toBe(1);
    expect(pilesPerRow(4, 264, 8, 2)).toBe(1);
  });
});

describe('nextSortSet', () => {
  it('comes to every set before one a second time soon, and copes with one or none', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const recent: string[] = [];
    for (let i = 0; i < 200; i++) {
      const id = nextSortSet(ids, recent)!;
      expect(recent.slice(-2)).not.toContain(id);
      recent.push(id);
    }
    expect(new Set(recent).size).toBe(4);
    expect(nextSortSet(['a'], ['a'])).toBe('a');
    expect(nextSortSet([], [])).toBeUndefined();
  });
});
