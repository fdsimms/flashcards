import { describe, expect, it } from 'vitest';
import { drawnWord, drewFrom, drewSays, firstTime, markPair, PAIR_ROUND, PAIR_WORDS, pairRound, wordAbout, type PairWord } from '../../../src/reader/picture/tonePairs';
import { PENCIL, QUESTION, sideBySide, SQUARE, wordAlone } from '../../../src/reader/picture/pairParts';
import { FADE_DAYS, type Marks } from '../../../src/tools/marks';

const words = Object.keys(PAIR_WORDS) as PairWord[];
const now = new Date(2026, 11, 31, 12).getTime();
/** The same numbers every run. */
const seeded = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

describe('the pairs', () => {
  it('are each a rising word and a falling one that differ only by a tone mark', () => {
    for (const w of words) {
      const a = PAIR_WORDS[w], b = PAIR_WORDS[a.other];
      expect(b.other).toBe(w);
      expect(new Set([a.way, b.way])).toEqual(new Set(['rose', 'fell']));
      expect(a.thai.replace(/้/g, '')).toBe(b.thai.replace(/้/g, ''));
      expect(a.thai.includes('้')).toBe(a.way === 'fell');
    }
  });

  it('have a drawing each, and no two the same', () => {
    const drawn = words.map(wordAlone);
    expect(new Set(drawn).size).toBe(words.length);
    // Only what react-native-svg is known to draw here (ink.ts).
    for (const xml of [...drawn, SQUARE, PENCIL, QUESTION, sideBySide('tiger', 'shirt')]) {
      expect(xml).not.toMatch(/undefined|NaN/);
      for (const [, tag] of xml.matchAll(/<([a-zA-Z]+)/g)) expect(['svg', 'g', 'path', 'ellipse', 'rect', 'circle']).toContain(tag);
    }
  });
});

describe('what the friend draws', () => {
  it('is the word whose tone goes the way the voice went', () => {
    expect(drewFrom('tiger', 'rose')).toBe('right');
    expect(drewFrom('tiger', 'fell')).toBe('other');
    expect(drewFrom('shirt', 'fell')).toBe('right');
    expect(drewFrom('shirt', 'unclear')).toBe('neither');
    expect(drawnWord('tiger', 'other')).toBe('shirt');
    expect(drawnWord('tiger', 'right')).toBe('tiger');
    expect(drawnWord('tiger', 'neither')).toBeUndefined();
  });

  it('is explained by which way the voice went, and which way the word goes', () => {
    expect(drewSays('tiger', 'right', 'Mali', 'she')).toEqual({ title: 'Mali drew a tiger', why: 'เสือ rises, and your voice rose.' });
    expect(drewSays('tiger', 'other', 'Mali', 'she')).toEqual({ title: 'Mali drew a shirt', why: 'เสือ rises. Your voice fell, so she heard เสื้อ.' });
    expect(drewSays('rice', 'neither', 'Mali', 'she')).toEqual({ title: "Mali couldn't tell which", why: "Your voice didn't clearly rise or fall. ข้าว falls." });
  });

  it('is told at the end by the first try', () => {
    expect(firstTime('rice', 'other', 'Mali')).toBe('Mali drew white paint first');
    expect(firstTime('five', 'right', 'Mali')).toBe('Drawn right the first time');
    expect(firstTime('five', 'neither', 'Mali')).toBe("Mali couldn't tell at first");
    expect(wordAbout('look')).toBe('look for, rises');
  });
});

describe('pairRound', () => {
  it('has one word of each pair and one more, with a pair never asked in a row', () => {
    for (let seed = 1; seed < 200; seed++) {
      const round = pairRound({}, now, seeded(seed));
      expect(new Set(round).size).toBe(PAIR_ROUND);
      for (const w of words) expect(round.includes(w) || round.includes(PAIR_WORDS[w].other)).toBe(true);
      round.slice(1).forEach((w, i) => expect(PAIR_WORDS[w].other).not.toBe(round[i]));
    }
  });

  it('starts with what was missed, and leaves it out of the front once it goes right', () => {
    let marks: Marks = markPair(markPair({}, 'five', 'other', now), 'shirt', 'neither', now);
    marks = markPair(marks, 'tiger', 'right', now);
    for (let seed = 1; seed < 50; seed++) expect(new Set(pairRound(marks, now, seeded(seed)).slice(0, 2))).toEqual(new Set(['five', 'shirt']));
    marks = markPair(marks, 'five', 'right', now);
    for (let seed = 1; seed < 50; seed++) expect(pairRound(marks, now, seeded(seed))[0]).toBe('shirt');
  });

  it('asks every word of a round that all went wrong again, before older misses', () => {
    let marks: Marks = markPair({}, 'look', 'other', now - 5000);
    for (const w of ['tiger', 'shirt', 'rice', 'five'] as const) marks = markPair(marks, w, 'other', now);
    for (let seed = 1; seed < 50; seed++) {
      const round = pairRound(marks, now, seeded(seed));
      expect(new Set(round)).toEqual(new Set(['tiger', 'shirt', 'rice', 'five']));
      round.slice(1).forEach((w, i) => expect(PAIR_WORDS[w].other).not.toBe(round[i]));
    }
  });

  it('forgets a miss that has faded', () => {
    const marks = markPair({}, 'five', 'other', now - (FADE_DAYS + 1) * 86_400_000);
    const firsts = new Set(Array.from({ length: 60 }, (_, i) => pairRound(marks, now, seeded(i + 1))[0]));
    expect(firsts.size).toBeGreaterThan(1);
  });
});
