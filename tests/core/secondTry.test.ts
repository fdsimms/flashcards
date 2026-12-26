import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../../src/core/forms';
import { nudgeFor, nudgeText, settle } from '../../src/core/secondTry';

const nudge = (typed: string, answer: string, language: string, others: string[] = []) =>
  nudgeFor(typed, checkAnswer(typed, [answer], others), [answer], others, language);

describe('nudgeFor', () => {
  it('asks again for a stress mark left out or in the wrong place', () => {
    expect(nudge('μισησαμε', 'μισήσαμε', 'el-GR')).toBe('mark');
    expect(nudge('μίσησαμε', 'μισήσαμε', 'el')).toBe('mark');
  });

  it('asks again for letters that sound the same', () => {
    expect(nudge('μισίσαμε', 'μισήσαμε', 'el-GR')).toBe('spelling');
    expect(nudge('μισισαμε', 'μισήσαμε', 'el')).toBe('spelling');
    expect(nudge('tuvo', 'tubo', 'es')).toBe('spelling');
    expect(nudge('morze', 'może', 'pl')).toBe('spelling');
  });

  it('shows the answer for anything else', () => {
    expect(nudge('μισήσατε', 'μισήσαμε', 'el')).toBeUndefined();
    expect(nudge('μισήσαμε', 'μισήσαμε', 'el')).toBeUndefined();
    expect(nudge('', 'μισήσαμε', 'el')).toBeUndefined();
    // ου is one sound of its own, not ο and an ι.
    expect(nudge('μοι', 'μου', 'el')).toBeUndefined();
  });

  it("never takes another of the word's forms for a slip", () => {
    expect(nudge('γράφεις', 'γράφης', 'el', ['γράφεις'])).toBeUndefined();
    expect(nudge('hablo', 'habló', 'es', ['hablo'])).toBeUndefined();
  });
});

describe('settle', () => {
  it('counts a fixed mark as right', () => {
    expect(settle({ given: 'μισησαμε', nudge: 'mark' }, 'μισήσαμε', 'right')).toEqual({ given: 'μισήσαμε', verdict: 'right' });
  });

  it('counts a fixed spelling as a miss of what was first typed', () => {
    const first = { given: 'μισίσαμε', nudge: 'spelling' } as const;
    expect(settle(first, 'μισήσαμε', 'right')).toEqual({ given: 'μισίσαμε', verdict: 'wrong', fixed: true });
    expect(settle(first, 'μισίσαμε', 'wrong')).toEqual({ given: 'μισίσαμε', verdict: 'wrong', fixed: false });
  });
});

describe('nudgeText', () => {
  it('names the stress mark in Greek', () => {
    expect(nudgeText('mark', 'el-GR')).toBe('Check the stress mark, then try again.');
    expect(nudgeText('mark', 'es')).toBe('Check the accents and other marks, then try again.');
  });
});
