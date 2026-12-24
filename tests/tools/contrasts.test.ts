import { describe, expect, it } from 'vitest';
import { CONTRAST_SETS, contrastChip, contrastKey, contrastSet, contrastSetsFor, contrastTitle, drawSentence, missingWords, nextContrast, setsKnown, showSentence, type ContrastSet } from '../../src/tools/contrasts';

const seq = (values: number[]) => { let i = 0; return () => values[i++ % values.length]; };

const word = (w: string) => ({ word: w, rule: `${w} rule` });
const sentence = (text: string, answer: number) => ({ tokens: text.split(' '), answer, english: text });
const A: ContrastSet = { id: 'es-a', words: [word('por'), word('para')], sentences: [sentence('lo hice _ ti', 1), sentence('gracias _ todo', 0), sentence('salgo _ Madrid', 1)] };
const B: ContrastSet = { id: 'es-b', words: [word('ser'), word('estar')], sentences: [sentence('quiero _ médico', 0)] };

describe('Which word fits', () => {
  it('titles the chip by the choice where the choices are English names, not words', () => {
    expect(contrastChip('es-past')).toBe('Preterite or imperfect');
    expect(contrastChip('el-aspect')).toBe('Ongoing or one action');
    expect(contrastChip('es-for')).toBe('Which word fits');
    expect(contrastChip('nope')).toBe('Which word fits');
  });

  it('finds a set and its language by id, and names it by its words', () => {
    expect(contrastSet('th-jon')?.language).toBe('th');
    expect(contrastSet('nope')).toBeUndefined();
    expect(contrastTitle(contrastSetsFor('th')[0])).toBe('จน / จนกว่า');
    expect(contrastSetsFor('nb')).toEqual([]);
  });

  it('joins words with spaces in a language that has them', () => {
    expect(showSentence(A, 0, 'es')).toMatchObject({ before: 'lo hice ', after: ' ti', filled: 'lo hice para ti' });
    expect(showSentence(A, 9, 'es')).toBeUndefined();
  });

  it('offers only sets whose every word is studied', () => {
    expect(missingWords(A, ['Por', 'ser'])).toEqual(['para']);
    // As the skill card matches: a word of a longer headword counts ("por favor" has "por").
    expect(missingWords(A, ['por favor', 'para, for'])).toEqual([]);
    expect(setsKnown([A, B], ['por', 'para', 'ser']).map((s) => s.id)).toEqual(['es-a']);
  });

  it('asks a sentence not asked lately, and only from the set chosen', () => {
    const asked = ['es-a:0', 'es-a:1'];
    expect(nextContrast([A, B], undefined, asked, null, seq([0]))).toEqual({ setId: 'es-a', index: 2 });
    expect(nextContrast([A, B], 'es-b', [], null, seq([0.9]))).toEqual({ setId: 'es-b', index: 0 });
    // Everything asked lately: still a question, but not the very last one.
    for (let i = 0; i < 10; i++) expect(contrastKey(nextContrast([A], undefined, ['es-a:0', 'es-a:1', 'es-a:2'], null, Math.random)!)).not.toBe('es-a:2');
    // A set of one sentence asks it again.
    expect(nextContrast([B], undefined, ['es-b:0'], null, Math.random)).toEqual({ setId: 'es-b', index: 0 });
    expect(nextContrast([], undefined, [], null, Math.random)).toBeUndefined();
    // A chip for the learner's own sentences picks every set made under its id.
    const own = (n: number): ContrastSet => ({ ...B, id: `es-own:${n}:0` });
    expect(nextContrast([A, own(1), own(2)], 'es-own', [], null, seq([0.99]))?.setId).toBe('es-own:2:0');
  });

  it('draws a sentence other than the one before', () => {
    for (let i = 0; i < 20; i++) expect(drawSentence(A, 1, null, Math.random)).not.toBe(1);
    expect(drawSentence(B, 0, null, Math.random)).toBe(0);
    expect(drawSentence(A, undefined, null, seq([0.99]))).toBe(2);
  });

  it("asks a sentence written for one speaker only of a learner who chose those forms, and of nobody before", () => {
    const S: ContrastSet = { ...A, id: 'es-s', sentences: [A.sentences[0], { ...A.sentences[1], speaker: 'masculine' }, { ...A.sentences[2], speaker: 'feminine' }] };
    for (let i = 0; i < 20; i++) {
      expect(drawSentence(S, undefined, null, Math.random)).toBe(0);
      expect(drawSentence(S, undefined, 'masculine', Math.random)).not.toBe(2);
      expect(drawSentence(S, undefined, 'feminine', Math.random)).not.toBe(1);
      expect(nextContrast([S], undefined, [], null, Math.random)).toEqual({ setId: 'es-s', index: 0 });
      expect(nextContrast([S], undefined, [], 'feminine', Math.random)?.index).not.toBe(1);
    }
  });

  it("gives every sentence written for one speaker the other speaker's version too", () => {
    for (const sets of Object.values(CONTRAST_SETS)) for (const set of sets ?? []) {
      const said = (who: 'masculine' | 'feminine') => set.sentences.filter((s) => s.speaker === who).map((s) => `${s.answer}:${s.english}`).sort();
      expect(said('masculine'), set.id).toEqual(said('feminine'));
    }
  });
});
