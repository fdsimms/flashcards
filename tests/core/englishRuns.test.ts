import { describe, expect, it } from 'vitest';
import { englishRuns } from '../../src/core/englishRuns';

const runs = (s: string) => englishRuns(s).map((r) => [r.text, r.latin]);

describe('englishRuns', () => {
  it('keeps a whole English sentence together', () => {
    expect(runs('I want the menu.')).toEqual([['I want the menu.', true]]);
  });
  it('leaves the other scripts out', () => {
    expect(runs('ผมอยากได้เมนู')).toEqual([['ผมอยากได้เมนู', false]]);
    expect(runs('เมนู (menu) ครับ')).toEqual([['เมนู (', false], ['menu) ', true], ['ครับ', false]]);
    expect(runs('меню: menu')).toEqual([['меню: ', false], ['menu', true]]);
    expect(runs('メニューを menu')).toEqual([['メニューを ', false], ['menu', true]]);
  });
  it('gives leading punctuation to the run after it', () => {
    expect(runs('(to want)')).toEqual([['(to want)', true]]);
  });
  it('keeps a Russian stress mark with its letter', () => {
    expect(runs('меню\u0301')).toEqual([['меню\u0301', false]]);
  });
  it('counts romanization tone marks as Latin', () => {
    expect(runs('phǒm yàak')).toEqual([['phǒm yàak', true]]);
  });
  it('calls text with no letters not Latin, and empty text nothing', () => {
    expect(runs('12 …')).toEqual([['12 …', false]]);
    expect(runs('')).toEqual([]);
  });
});
