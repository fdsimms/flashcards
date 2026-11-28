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
  return { seconds: points.length / 100, points: points.map((p, i) => ({ ...p, t: i / (points.length - 1) })) };
}

// bønder: high on bøn-, falling, then rising on -der.
const TONE_2 = line([3, 2, -2, -1, 2]);
// bønner: low on bøn-, rising through -ner.
const TONE_1 = line([-2, -2, -1, 1, 2]);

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
    const different = wordToneCheck(TONE_2, TONE_1);
    expect(different).toEqual({ recording: 2, yours: 1, verdict: 'different' });
    expect(wordToneLabel(different)).toContain('Start higher on the stressed syllable');
    expect(wordToneLabel(wordToneCheck(TONE_1, TONE_1))).toBe('Same: both are tone 1.');
    expect(wordToneLabel(wordToneCheck(TONE_1, line([0, 0, 0])))).toBe('Pitch not clear enough to say.');
  });
});
