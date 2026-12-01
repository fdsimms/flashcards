import { describe, expect, it } from 'vitest';
import { stressSegments } from '../../src/core/stress';

describe('stressSegments', () => {
  it('marks the vowel the acute is on, with its mark', () => {
    expect(stressSegments('доби́ться')).toEqual([{ text: 'доб', marked: false }, { text: 'и́', marked: true }, { text: 'ться', marked: false }]);
  });

  it('marks each stressed vowel of a phrase', () => {
    expect(stressSegments('до́брое у́тро')?.filter((s) => s.marked).map((s) => s.text)).toEqual(['о́', 'у́']);
  });

  it('reads a precomposed letter with an acute', () => {
    expect(stressSegments('café')?.at(-1)).toEqual({ text: 'é', marked: true });
  });

  it('is undefined with no stress mark', () => {
    expect(stressSegments('ёлка')).toBeUndefined();
    expect(stressSegments('')).toBeUndefined();
  });
});
