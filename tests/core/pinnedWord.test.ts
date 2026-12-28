import { describe, expect, it } from 'vitest';
import { answerTop, belowPinned, pageWordGone, pageWordScript, pinnedLines, wordGone } from '../../src/core/pinnedWord';
import type { Note } from '../../src/core/types';

const note = (fields: Record<string, string>, tags: string[] = []) => ({ fields, tags }) as unknown as Note;

describe('pinnedLines', () => {
  it('gives a language note its word and the first line of its meaning', () => {
    expect(pinnedLines(note({ Entry: 'og', Meaning: '<div>and</div><div>also</div>' }))).toEqual({ word: 'og', meaning: 'and' });
  });
  it('gives any other note its first field', () => {
    expect(pinnedLines(note({ Province: 'Alberta', Capital: 'Edmonton' }))).toEqual({ word: 'Alberta' });
  });
  it('has nothing for an empty first field, a cloze or a skill card', () => {
    expect(pinnedLines(note({ Image: '<img src="a.png">', Name: 'Alberta' }))).toBeUndefined();
    expect(pinnedLines(note({ Text: '{{c1::a}}' }), { kind: 'cloze' } as never)).toBeUndefined();
    expect(pinnedLines(note({ Front: 'x', Back: 'y' }, ['skill']))).toBeUndefined();
  });
});

describe('the word leaving the card', () => {
  it('is gone once the card has scrolled past its bottom', () => {
    expect(wordGone(undefined, 500)).toBe(false);
    expect(wordGone(100, 0)).toBe(false);
    expect(wordGone(100, 100)).toBe(true);
  });
  it('keeps a part that was jumped to out from under the bar', () => {
    expect(belowPinned(300, 100, 60)).toBe(240);
    expect(belowPinned(40, 100, 60)).toBe(40);
  });
});

describe('a template page', () => {
  it('reads only its own message', () => {
    expect(pageWordGone('{"wordGone":true}')).toBe(true);
    expect(pageWordGone('{"tap":true}')).toBeUndefined();
    expect(pageWordGone('{"wordGone":')).toBeUndefined();
  });
  it('writes a script that parses, whatever is in the word', () => {
    expect(() => new Function(pageWordScript('it\'s "`${x}`" </script>'))).not.toThrow();
  });
});

describe('answerTop', () => {
  it('leaves the pill its room while the word stays on screen', () => {
    expect(answerTop(200, 56, 190, 104, 8)).toBe(144);
  });
  it('leaves the whole bar its room once the scroll takes the word off', () => {
    expect(answerTop(300, 56, 120, 104, 8)).toBe(188);
  });
  it('never leaves less than the pill takes', () => {
    expect(answerTop(300, 56, 120, 20, 8)).toBe(244);
  });
});
