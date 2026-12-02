import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseNorwegianTones, toneChip, toneMark, tonesOf, withToneChip, withToneMark } from '../../src/core/norwegianTones';

/** A file as make-nb-tones.py writes one: a comment, then the words sorted, front-coded (a block starts every `block` lines). */
function encode(words: Record<string, string>, block = 2): string {
  let previous = '';
  const lines = Object.keys(words).sort().map((word, i) => {
    let shared = 0;
    if (i % block) while (shared < Math.min(word.length, previous.length) && word[shared] === previous[shared]) shared++;
    previous = word;
    return String.fromCharCode(48 + shared) + word.slice(shared) + words[word];
  });
  return ['# a comment', ...lines, ''].join('\n');
}
const SMALL = encode({ bønder: '1', bønner: '2', hender: '3', huset: '3', husene: '2', jente: '2', jenten: '2' });

describe('the Norwegian tone dictionary', () => {
  it('finds a word through the lines before it in its block, and nothing it lacks', () => {
    const d = parseNorwegianTones(SMALL);
    expect(d.heads.length).toBeLessThan(7);
    expect(tonesOf(d, 'bønder')).toEqual([1]);
    expect(tonesOf(d, 'bønner')).toEqual([2]);
    expect(tonesOf(d, 'huset')).toEqual([1, 2]);
    expect(tonesOf(d, 'husene')).toEqual([2]);
    expect(tonesOf(d, 'jenten')).toEqual([2]);
    expect(tonesOf(d, ' Jente ')).toEqual([2]);
    for (const missing of ['bønne', 'aaa', 'zzz', 'hus', 'god morgen', '']) expect(tonesOf(d, missing)).toEqual([]);
  });

  it('writes the tones as a chip, and adds it to the card\'s chips', () => {
    expect(toneChip([2])).toBe('Tone 2');
    expect(toneChip([2, 1])).toBe('Tone 1 or 2');
    expect(toneChip([])).toBe('');
    const blocks = [{ text: 'beans', role: 'meaning' }, { text: 'noun · feminine', role: 'chips', chips: ['noun', 'feminine'] }];
    expect(withToneChip(blocks, 'Tone 2')[1]).toEqual({ text: 'noun · feminine · Tone 2', role: 'chips', chips: ['noun', 'feminine', 'Tone 2'], toneChip: 'Tone 2' });
    expect(withToneChip([{ text: 'beans', role: 'meaning' }], 'Tone 2')).toEqual([{ text: 'beans', role: 'meaning' }, { text: 'Tone 2', role: 'chips', chips: ['Tone 2'], toneChip: 'Tone 2' }]);
    expect(withToneChip(blocks, '')).toEqual(blocks);
  });

  it('reads the file shipped in the app', () => {
    const d = parseNorwegianTones(readFileSync('assets/nb-tones/nb-tones.txt', 'utf8'));
    expect(d.heads.length).toBeGreaterThan(10_000);
    expect(tonesOf(d, 'bønder')).toEqual([1]);
    expect(tonesOf(d, 'bønner')).toEqual([2]);
    expect(tonesOf(d, 'huset')).toEqual([1, 2]);
    expect(tonesOf(d, 'jente')).toEqual([2]);
    expect(tonesOf(d, 'kaffe')).toEqual([1]);
    expect(tonesOf(d, 'vafler')).toEqual([2]);
    expect(tonesOf(d, 'sommeren')).toEqual([2]);
    expect(tonesOf(d, 'Øyeblikket')).not.toEqual([]);
    expect(tonesOf(d, 'hus')).toEqual([]);
  });
});

describe('toneMark', () => {
  it('writes the tone after the word as a superscript figure, both for a homograph', () => {
    expect(toneMark([2])).toBe('²');
    expect(toneMark([2, 1])).toBe('¹/²');
    expect(toneMark([])).toBe('');
  });

  it('puts it on the word itself, not on a meaning shown as large', () => {
    const blocks = [{ text: 'bønner', emphasis: true }, { text: 'beans', emphasis: true, role: 'meaning' }];
    expect(withToneMark(blocks, 'bønner', '²')).toEqual([{ text: 'bønner', emphasis: true, toneMark: '²' }, blocks[1]]);
    expect(withToneMark(blocks, 'bønner', '')).toEqual(blocks);
  });
});
