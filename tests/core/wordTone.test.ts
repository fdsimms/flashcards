import { describe, expect, it } from 'vitest';
import type { PitchLine } from '../../src/core/pitch';
import { hasWordTone, norwegianSyllables, wordToneCheck, wordToneLabel, wordToneOf } from '../../src/core/wordTone';

/** A pitch line through these levels (semitones), evenly spaced, `per` points between each two. */
function line(levels: number[], per = 10): PitchLine {
  const points: { t: number; semitones: number }[] = [];
  for (let i = 0; i < levels.length - 1; i++) {
    for (let k = 0; k < per; k++) points.push({ t: 0, semitones: levels[i] + ((levels[i + 1] - levels[i]) * k) / per });
  }
  points.push({ t: 0, semitones: levels[levels.length - 1] });
  return { start: 0, seconds: points.length / 100, points: points.map((p, i) => ({ ...p, t: i / (points.length - 1) })) };
}

// Tone 2 (bønner, beans): high on bøn-, falling, then rising on -ner.
const TONE_2 = line([3, 2, -2, -1, 2]);
// Tone 1 (bønder, farmers): low on bøn-, rising through -der.
const TONE_1 = line([-2, -2, -1, 1, 2]);
const FLAT = line([0, 0, 0]);

describe('the Norwegian word tone check', () => {
  it('counts syllables by vowel groups, and checks only one word of two or more', () => {
    expect(norwegianSyllables('bønder')).toBe(2);
    expect(norwegianSyllables('hus')).toBe(1);
    expect(norwegianSyllables('sykkelen')).toBe(3);
    expect(norwegianSyllables('god morgen')).toBeNull();
    expect(hasWordTone({ fields: { Entry: 'bønder' } })).toBe(true);
    expect(hasWordTone({ fields: { Entry: 'hus' } })).toBe(false);
  });

  it('tells tone 2 (high, falling, rising) from tone 1 (low, rising)', () => {
    expect(wordToneOf(TONE_2)).toBe(2);
    expect(wordToneOf(TONE_1)).toBe(1);
    // Flat, or too little heard: not a guess.
    expect(wordToneOf(line([0, 0, 0, 0]))).toBeUndefined();
    expect(wordToneOf(line([0, 3], 4))).toBeUndefined();
  });

  it('compares the take with the recording and says what to change', () => {
    const different = wordToneCheck(TONE_2, TONE_1, [2]);
    expect(different).toEqual({ dictionary: [2], recording: 2, yours: 1, against: 'recording', verdict: 'different' });
    expect(wordToneLabel(different)).toBe('Different: the recording is tone 2. Start higher on the stressed syllable, and let it fall.');
    expect(wordToneLabel(wordToneCheck(TONE_1, TONE_1, []))).toBe('Same: both are tone 1.');
    expect(wordToneLabel(wordToneCheck(TONE_1, FLAT, [1]))).toBe('Pitch not clear enough to say.');
  });

  it("compares with the dictionary's tone when the recording's can't be read, but not a homograph's two", () => {
    const fallback = wordToneCheck(FLAT, TONE_1, [2]);
    expect(fallback).toMatchObject({ recording: undefined, yours: 1, against: 'dictionary', verdict: 'different' });
    expect(wordToneLabel(fallback)).toBe('Different: the dictionary has tone 2. Start higher on the stressed syllable, and let it fall.');
    expect(wordToneLabel(wordToneCheck(null, TONE_2, [2]))).toBe('Same: tone 2, as the dictionary has it.');
    expect(wordToneLabel(wordToneCheck(null, TONE_1, [1]))).toBe('Same: tone 1, as the dictionary has it.');
    expect(wordToneCheck(null, TONE_1, [1, 2])).toMatchObject({ against: null, verdict: 'unclear' });
    expect(wordToneCheck(null, TONE_1, [])).toMatchObject({ against: null, verdict: 'unclear' });
    // The recording outranks the dictionary where both say something.
    expect(wordToneCheck(TONE_1, TONE_1, [2])).toMatchObject({ against: 'recording', verdict: 'same' });
  });
});
