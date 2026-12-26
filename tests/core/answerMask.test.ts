import { describe, expect, it } from 'vitest';
import { maskMeaning, maskWord, sharesStem } from '../../src/core/answerMask';
import { renderCard } from '../../src/core/cards';
import { wantedLine } from '../../src/core/synonyms';
import { omniNote } from '../support/fixtures';

describe('maskWord', () => {
  it('replaces the word where a meaning quotes it, whole words only', () => {
    expect(maskWord('to sign up (melde seg på)', 'melde')).toBe('to sign up (___ seg på)');
    expect(maskWord('neither (paired: weder…noch = neither…nor)', 'weder')).toBe('neither (paired: ___…noch = neither…nor)');
    expect(maskWord('to report; meldet', 'melde')).toBe('to report; meldet');
  });
  it('leaves other text alone', () => {
    expect(maskWord('to wait', 'esperar')).toBe('to wait');
    expect(maskWord('to wait', '')).toBe('to wait');
  });
});

describe('maskMeaning', () => {
  it('keeps a meaning that is only the word, and masks one that merely quotes it', () => {
    expect(maskMeaning('August', 'august')).toBe('August');
    expect(maskMeaning('taxi.', 'taxi')).toBe('taxi.');
    expect(maskMeaning('euro (currency)', 'euro')).toBe('euro (currency)');
    expect(maskMeaning('(melde seg på)', 'melde')).toBe('(___ seg på)');
    expect(maskMeaning('to sign up (melde seg på)', 'melde')).toBe('to sign up (___ seg på)');
  });
  it('keeps the word where it is English among other words', () => {
    expect(maskMeaning('Mexican peso', 'peso')).toBe('Mexican peso');
    expect(maskMeaning('1. hotel room<br>2. inn (a hotel)', 'hotel')).toBe('1. hotel room<br>2. inn (a ___)');
    expect(maskMeaning('to report; melde', 'melde')).toBe('to report; ___');
    expect(maskMeaning('the word เบียร์ here', 'เบียร์')).toBe('the word ___ here');
  });
});

describe('sharesStem', () => {
  it('catches an aspect pair and not unrelated synonyms', () => {
    expect(sharesStem('заболеть', 'заболевать')).toBe(true);
    expect(sharesStem('удивиться', 'удивляться')).toBe(true);
    expect(sharesStem('esperar', 'aguardar')).toBe(false);
    expect(sharesStem('идти', 'ходить')).toBe(false);
  });
});

describe('reverse card front', () => {
  it('does not quote the word in its meaning', () => {
    const n = omniNote({ Entry: 'melde', Meaning: 'to sign up (melde seg på)', Language: 'Norwegian', GenerateReverse: 'y' });
    const front = renderCard(n, 'reverse').front.blocks.map((b) => b.text).join('\n');
    expect(front).not.toContain('melde');
  });
  it('still shows a meaning spelled like the word (a cognate)', () => {
    const n = omniNote({ Entry: 'august', Meaning: 'August', Language: 'Norwegian', GenerateReverse: 'y' });
    const front = renderCard(n, 'reverse').front.blocks.map((b) => b.text).join('\n');
    expect(front).toContain('August');
  });
  it('does not quote the word in its Sense or leech hint', () => {
    const n = omniNote({ Entry: 'melde', Meaning: 'to report', Sense: 'not melde seg på', LeechHint: 'melde sounds like "melody"', Language: 'Norwegian', GenerateReverse: 'y' });
    const front = renderCard(n, 'reverse').front.blocks.map((b) => b.text).join('\n');
    expect(front).not.toContain('melde');
    expect(front).toContain('___ seg på');
    expect(front).toContain('___ sounds like');
  });
  it('does not name a synonym that shares the answer\'s stem', () => {
    const a = omniNote({ Entry: 'заболевать', Meaning: 'to fall ill', Language: 'Russian' });
    const b = { ...omniNote({ Entry: 'заболеть', Meaning: 'to fall ill', Language: 'Russian' }), id: 'b' };
    expect(wantedLine(a, [b])).toBeUndefined();
  });
});
