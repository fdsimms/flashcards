import { describe, expect, it } from 'vitest';
import { contrastText, contrastWords } from '../../../src/tools/grammarBook/contrastPage';
import { POLISH_BOOK } from '../../../src/tools/grammarBook/polish';

describe('contrastWords', () => {
  it('gives each word its rule and its own sentences, the answer as the sentence writes it', () => {
    const [know, familiar] = contrastWords('pl-know', null);
    expect([know.word.word, familiar.word.word]).toEqual(['wiedzieć', 'znać']);
    expect(know.sentences).toHaveLength(3);
    expect(know.sentences[0]).toMatchObject({ before: 'Nie ', fill: 'wiem', filled: 'Nie wiem, gdzie on mieszka.', english: "I don't know where he lives." });
    expect(familiar.sentences.every((s) => s.answer.word === 'znać')).toBe(true);
  });
  it('leaves out a sentence written for the other speaker, and both until one is chosen', () => {
    const said = (speaker: 'masculine' | 'feminine' | null) => contrastWords('pl-hear', speaker)[1].sentences.map((s) => s.fill);
    expect(said('masculine')).toContain('Słyszałem');
    expect(said('feminine')).toContain('słyszałam');
    expect(said(null).join(' ')).not.toMatch(/słyszał/i);
  });
  it('has something for every page about two words', () => {
    for (const p of POLISH_BOOK.pages) for (const w of p.contrast ? contrastWords(p.contrast, null) : []) expect(w.sentences.length, `${p.id} ${w.word.word}`).toBeGreaterThan(0);
  });
  it('is empty for a set there is none of', () => expect(contrastWords('pl-none', null)).toEqual([]));
});

describe('contrastText', () => {
  it('is each word with its rule', () => {
    const text = contrastText('pl-know').split('\n\n');
    expect(text).toHaveLength(2);
    expect(text[0]).toMatch(/^\*\*wiedzieć\*\*: \S/);
    expect(contrastText('pl-none')).toBe('');
  });
});
