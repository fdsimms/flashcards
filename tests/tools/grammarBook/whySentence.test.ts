import { describe, expect, it } from 'vitest';
import { after, before, digitsTake, quoted } from '../../../src/tools/grammarBook/whySentence';

const tapped = (sentence: string[], at: number) => ({ form: { id: 'genitive' }, word: sentence[at], sentence, at });

describe('the words around a tapped one', () => {
  it('are nearest first, in small letters, as far as the clause goes', () => {
    const t = tapped(['Nie', ' ', 'wiem', ',', ' ', 'To', ' ', 'dom', ' ', 'brata', ' ', 'i', ' ', 'siostry', '.', 'Tak'], 9);
    expect(before(t)).toEqual(['dom', 'to']);
    expect(after(t)).toEqual(['i', 'siostry']);
  });
  it('count a piece of two words as two', () => {
    expect(before(tapped(['nie ma', ' ', 'chleba'], 2))).toEqual(['ma', 'nie']);
  });
});

describe('digitsTake', () => {
  it('goes by the last figure, except from 12 to 14', () => {
    expect(['2', '4', '22', '103'].map(digitsTake)).toEqual(['few', 'few', 'few', 'few']);
    expect(['5', '11', '12', '14', '20', '112'].map(digitsTake)).toEqual(['many', 'many', 'many', 'many', 'many', 'many']);
    expect(['1', 'dwa', ''].map(digitsTake)).toEqual([undefined, undefined, undefined]);
  });
});

it('quotes a word as a reason names it', () => expect(quoted('нет')).toBe('**Нет**'));
