import { describe, expect, it } from 'vitest';
import { framePhrases, frameLines, hasFrames, otherWays } from '../../src/core/cramFrames';
import { phraseRoundId } from '../../src/core/cram';
import type { Note } from '../../src/core/types';
import { MAX_PHRASES } from '../../src/core/cramPhrases';
import { FRAMES } from '../../src/tools/frames';
import { omniNote } from '../support/fixtures';

const word = (id: string, entry: string, meaning: string, roman: string, tags: string[]): Note => ({ ...omniNote({ Entry: entry, Meaning: meaning, Transliteration: roman }), id, tags });
const market = word('m', 'ตลาด', 'market', 'tà-làat', ['noun', 'cat::place', 'en::count']);
const soup = word('s', 'ข้าวซอย', 'khao soi', 'khâao-saawi', ['noun', 'cat::food', 'en::mass']);

describe('framePhrases', () => {
  it("fills each frame that takes one of the cram's words, as a phrase marked with its frame", () => {
    const got = framePhrases('th', [market, soup], 'khrap');
    expect(got[0]).toEqual({ text: 'อยากไปตลาดครับ', english: 'I want to go to the market.', reading: 'yàak bpai tà-làat khráp', frame: 'go-to' });
    expect(got.every((p) => p.frame && FRAMES.some((f) => f.id === p.frame))).toBe(true);
    expect(new Set(got.map((p) => p.frame)).size).toBe(got.length);
  });
  it("offers no sentence that takes none of the cram's words", () => {
    expect(framePhrases('th', [market, soup], 'khrap', [], 100).map((p) => p.frame)).not.toContain('my-name-is');
  });
  it('takes a word no earlier frame used, where there is one', () => {
    const got = framePhrases('th', [market, soup], 'khrap');
    // where-is takes a place or a thing; the market went to go-to, but it's the only one that fits.
    expect(got.find((p) => p.frame === 'do-you-have')?.text).toContain('ข้าวซอย');
  });
  it('leaves out a sentence or a frame the cram has, and stops at the most asked for', () => {
    const first = framePhrases('th', [market, soup], 'khrap');
    const again = framePhrases('th', [market, soup], 'khrap', [first[0]]);
    expect(again.some((p) => p.frame === 'go-to')).toBe(false);
    expect(framePhrases('th', [market, soup], 'khrap', [], 2)).toHaveLength(2);
    // A cram with no room for another phrase is offered none.
    const full = Array.from({ length: MAX_PHRASES }, (_, i) => ({ text: `p${i}`, english: 'p' }));
    expect(framePhrases('th', [market, soup], 'khrap', full)).toEqual([]);
    expect(framePhrases('th', [market, soup], 'khrap', full.slice(1))).toHaveLength(1);
  });
  it("says it with the learner's own polite ending", () => {
    expect(framePhrases('th', [market], 'kha')[0].text).toBe('อยากไปตลาดค่ะ');
  });
  it('offers nothing for words with no category, skill cards, or a language with no frames', () => {
    expect(framePhrases('th', [word('x', 'ตลาด', 'market', '', ['noun'])], 'khrap')).toEqual([]);
    expect(framePhrases('th', [{ ...market, tags: ['cat::place', 'skill'] }], 'khrap')).toEqual([]);
    expect(framePhrases('en', [market], 'khrap')).toEqual([]);
  });
});

describe('frameLines', () => {
  it("gives the language's patterns with a gap for the talking points to reuse", () => {
    expect(frameLines('th')).toContainEqual({ text: 'อยากไป_', english: 'I want to go to the _.' });
    expect(frameLines('en')).toEqual([]);
    expect(hasFrames('th')).toBe(true);
    expect(hasFrames('en')).toBe(false);
    expect(hasFrames(undefined)).toBe(false);
  });
});

describe('otherWays', () => {
  const phrase = framePhrases('th', [market, soup], 'kha')[0];
  const ways = (phrases = [phrase], notes = [soup, market], id = phraseRoundId(phrase)) => otherWays('th', phrases, id, notes).map((p) => p.text);
  it("finds a kept frame sentence's other ways, with the ending it was saved with", () => {
    expect(phrase.text).toBe('อยากไปตลาดค่ะ');
    expect(ways()).toEqual(['อยากจะไปตลาดค่ะ']);
  });
  it("has none for a phrase of the learner's own, one reworded, or one whose word left the cram", () => {
    expect(ways([{ text: phrase.text, english: phrase.english }])).toEqual([]);
    const reworded = { ...phrase, text: 'อยากไปตลาดมากค่ะ' };
    expect(ways([reworded], [soup, market], phraseRoundId(reworded))).toEqual([]);
    expect(ways([phrase], [soup])).toEqual([]);
    expect(ways([phrase], [soup, market], 'line:x')).toEqual([]);
  });
});
