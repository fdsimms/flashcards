import { describe, expect, it } from 'vitest';
import { chooseTier, fitShape, FIT_TIERS, frontGap, frontSize, questionImageSize, questionSize, synonymsLine, TIER_LAYOUT, tierHeight, wordReadingSize, type FitShape } from '../../src/wanikani/cardFit';
import type { Part, Subject } from '../../src/wanikani/subjects';

const part = (chars: number, meaningChars: number) => ({ chars, meaningChars });
const six = [part(1, 6), part(1, 7), part(1, 6), part(1, 5), part(1, 4), part(1, 7)];

/** 海's meaning: two parts, one other meaning, one synonym. */
const sea: FitShape = { front: '海', details: true, parts: [part(1, 5), part(1, 5)], meaning: { primary: 3, others: 22, synonyms: 21 }, readings: [] };
/** A vocabulary word's reading. */
const reading: FitShape = { front: '海外', details: true, parts: [], meaning: null, readings: [{ label: 0, text: 'かいがい' }] };
/** A kanji's reading with all three reading types. */
const threeReadings: FitShape = {
  front: '海', details: true, parts: [], meaning: null,
  readings: [{ label: 6, text: 'かい' }, { label: 7, text: 'うみ' }, { label: 6, text: 'あま、み' }],
};
/** The largest meaning answer: six parts, other meanings and the learner's synonyms. */
const worst: FitShape = { front: '東京都知事選', details: true, parts: six, meaning: { primary: 22, others: 20, synonyms: 21 }, readings: [] };
const question = (front: string): FitShape => ({ front, details: false, parts: [], meaning: null, readings: [] });

/** The card's scrolling area on a 393-point iPhone, less the buttons at its foot, and the same card over the keyboard. */
const OPEN = { width: 361, height: 459 };
const TYPING = { width: 361, height: 280 };
/** The least a typed answer leaves: a shorter phone, a taller keyboard. */
const LEAST = { width: 343, height: 205 };
const options = { fontScale: 1, lesson: false, compact: false };
const typing = { ...options, compact: true };

describe('tierHeight', () => {
  it('gets smaller from full to tight to collapsed', () => {
    for (const shape of [question('海'), sea, reading, threeReadings, worst]) {
      const [full, tight, collapsed] = FIT_TIERS.map((t) => tierHeight(shape, t, OPEN.width, 1));
      expect(full).toBeGreaterThan(tight);
      expect(tight).toBeGreaterThan(collapsed);
    }
  });

  it('grows with the system text size and with a narrower card (more rows of parts)', () => {
    expect(tierHeight(worst, 'tight', 361, 1.5)).toBeGreaterThan(tierHeight(worst, 'tight', 361, 1));
    const manyParts = { ...sea, parts: six };
    expect(tierHeight(manyParts, 'tight', 280, 1)).toBeGreaterThan(tierHeight(manyParts, 'tight', 430, 1));
  });
});

describe('the characters', () => {
  it('fill the card while the question is asked, and make room for the answer', () => {
    expect(frontSize('海', 'full', false, 361, 1)).toBe(TIER_LAYOUT.full.question);
    expect(frontSize('海', 'full', true, 361, 1)).toBe(TIER_LAYOUT.full.front);
  });

  it('are smaller for a longer word, so it stays on one line', () => {
    const sizes = ['海', '海外', '海外旅', '海外旅行'].map((w) => frontSize(w, 'full', false, 361, 1));
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
    sizes.forEach((size, i) => expect(size * (i + 1)).toBeLessThanOrEqual(361 - 32));
  });

  it('stay on one line with larger text, whose size is multiplied after this', () => {
    expect(frontSize('海外', 'full', false, 361, 1.5) * 1.5 * 2).toBeLessThanOrEqual(361 - 32);
  });

  it('never get smaller than the least, however long the word', () => {
    expect(frontSize('第二次世界大戦中の', 'full', false, 361, 1)).toBe(TIER_LAYOUT.full.frontLeast);
  });

  it('shrink to the height left when something else takes it, down to the least', () => {
    expect(questionSize('海', 'tight', 361, 280, 1)).toBe(TIER_LAYOUT.tight.question);
    const squeezed = questionSize('海', 'collapsed', 343, 90, 1);
    expect(squeezed).toBeLessThan(TIER_LAYOUT.collapsed.question);
    expect(squeezed * 1.25 + TIER_LAYOUT.collapsed.padTop + 20 + TIER_LAYOUT.collapsed.padBottom).toBeLessThanOrEqual(90);
    expect(questionSize('海', 'collapsed', 343, 20, 1)).toBe(TIER_LAYOUT.collapsed.frontLeast);
    expect(questionImageSize('tight', 280, 1)).toBe(TIER_LAYOUT.tight.questionImage);
    expect(questionImageSize('collapsed', 80, 1)).toBeLessThan(TIER_LAYOUT.collapsed.questionImage);
  });

  it('go between the corner labels on the shortest layout, unless they would run into them', () => {
    expect(frontGap('海', 'collapsed', 343, 1)).toBeLessThan(-10);
    expect(frontGap('海外', 'collapsed', 343, 1)).toBeLessThan(-10);
    for (const tier of FIT_TIERS) expect(frontGap('第二次世界大戦', tier, 343, 1)).toBeGreaterThan(0);
    expect(frontGap('海外', 'collapsed', 343, 1.5)).toBeGreaterThan(0);
  });

  it("size a word's reading the same way, inside its well", () => {
    expect(wordReadingSize('かい', 'full', 361, 1)).toBe(TIER_LAYOUT.full.wordReading);
    const long = wordReadingSize('しょうがくせい', 'full', 361, 1);
    expect(long).toBeLessThan(TIER_LAYOUT.full.wordReading);
    expect(long * 7).toBeLessThanOrEqual(361 - 2 * TIER_LAYOUT.full.padX);
  });
});

describe('chooseTier', () => {
  it('uses the roomy layout when the room is there', () => {
    for (const shape of [question('海'), question('海外'), sea, reading, threeReadings]) expect(chooseTier(shape, OPEN, options)).toBe('full');
  });

  it('shortens every card over the keyboard, whose lower corners the icons take', () => {
    for (const shape of [question('海'), question('海外'), sea, reading, threeReadings]) expect(chooseTier(shape, TYPING, typing)).toBe('tight');
    // Even one the roomy layout would fit.
    expect(tierHeight(question('海外旅行'), 'full', TYPING.width, 1)).toBeLessThan(TYPING.height);
    expect(chooseTier(question('海外旅行'), TYPING, typing)).toBe('tight');
  });

  it('collapses only when tight still does not fit, and never goes below that', () => {
    expect(chooseTier(sea, LEAST, typing)).toBe('collapsed');
    expect(chooseTier(worst, TYPING, typing)).toBe('collapsed');
    expect(chooseTier(worst, { width: 361, height: 100 }, typing)).toBe('collapsed');
  });

  it('fits an ordinary meaning answer in the least room a typed one leaves', () => {
    expect(tierHeight(sea, 'collapsed', LEAST.width, 1)).toBeLessThanOrEqual(LEAST.height);
    expect(tierHeight(question('海'), chooseTier(question('海'), LEAST, typing), LEAST.width, 1)).toBeLessThanOrEqual(LEAST.height);
  });

  it('keeps a lesson at the full layout', () => {
    expect(chooseTier(worst, TYPING, { ...options, lesson: true })).toBe('full');
  });

  it('guesses before the card has been measured: tight with the keyboard up, full without', () => {
    expect(chooseTier(reading, null, typing)).toBe('tight');
    expect(chooseTier(reading, null, options)).toBe('full');
  });

  it('moves to a shorter layout as the text size grows', () => {
    expect(chooseTier(sea, OPEN, { ...options, fontScale: 1.4 })).not.toBe('full');
  });
});

describe("the learner's synonyms", () => {
  it('are named by how many there are, and nothing when there are none', () => {
    expect(synonymsLine(['the sea'])).toBe('Your synonym: the sea');
    expect(synonymsLine(['the sea', 'waters'])).toBe('Your synonyms: the sea, waters');
    expect(synonymsLine([])).toBe('');
  });
});

describe('fitShape', () => {
  const subject = {
    characters: '〜才', meanings: [{ meaning: 'years old', primary: true, accepted: true }, { meaning: 'age', primary: false, accepted: true }],
    readings: [{ reading: 'さい', primary: true, accepted: true }], type: 'vocabulary',
  } as unknown as Subject;
  const parts: Part[] = [{ id: 1, type: 'kanji', characters: '才', meaning: 'talent' }];

  it('counts only what the question shows', () => {
    const meaning = fitShape(subject, parts, { showMeaning: true, showReading: false, synonyms: ['yrs'] });
    expect(meaning.front).toBe('〜才');
    expect(meaning.parts).toEqual([{ chars: 1, meaningChars: 6 }]);
    expect(meaning.meaning).toMatchObject({ primary: 9, others: "Also accepted: ".length + 3 });
    expect(meaning.meaning!.synonyms).toBeGreaterThan(0);
    expect(meaning.readings).toEqual([]);

    const read = fitShape(subject, parts, { showMeaning: false, showReading: true, synonyms: [] });
    expect(read.parts).toEqual([]);
    expect(read.meaning).toBeNull();
    expect(read.readings).toEqual([{ label: 0, text: 'さい' }]);
  });

  it('is front-only before the answer shows', () => {
    expect(fitShape(subject, parts, { showMeaning: false, showReading: false, synonyms: [] }).details).toBe(false);
  });
});
