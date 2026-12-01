import { describe, expect, it } from 'vitest';
import type { ReaderText, TextGrammar, Word } from '../../src/reader/api';
import { glossFor, grammarOf, phraseHeard, practicedGrammar } from '../../src/reader/textParts';

const w = (text: string, over: Partial<Word> = {}) => ({ text, ...over }) as Word;
const GRAMMAR: TextGrammar[] = [
  { id: 'instrumental', name: 'Instrumental', note: '', example: '', role: 'practice' },
  { id: 'past', name: 'Past tense', note: '', example: '', role: 'review' },
  { id: 'genitive', name: 'Genitive', note: '', example: '', role: 'practice' },
];
const text = (over: Partial<ReaderText> = {}) => ({
  id: 12,
  title: 'W kawiarni',
  lines: [
    { speaker: 'N', english: 'A coffee with milk, please.', audio: false, words: [w('Poproszę'), w(' '), w('kawę', { gloss: 'coffee' }), w(' '), w('z'), w(' '), w('mlekiem', { grammar: 'instrumental' }), w('.')] },
    { speaker: 'N', english: 'The coffee is good.', audio: false, words: [w('kawę', { gloss: 'coffee (again)' }), w(' '), w('dobra', { grammar: 'unlisted' })] },
  ],
  grammar: GRAMMAR,
  ...over,
}) as ReaderText;

describe("the reader's lookups in its text", () => {
  it('lists only the grammar the text practices, in the order given', () => {
    expect(practicedGrammar(text()).map((g) => g.id)).toEqual(['instrumental', 'genitive']);
    expect(practicedGrammar(text({ grammar: undefined }))).toEqual([]);
  });

  it("finds a word's grammar point, and none for a word without one or one the text doesn't list", () => {
    const t = text();
    expect(grammarOf(t, t.lines[0].words[6])?.name).toBe('Instrumental');
    expect(grammarOf(t, t.lines[0].words[0])).toBeNull();
    expect(grammarOf(t, t.lines[1].words[2])).toBeNull();
    expect(grammarOf(text({ grammar: undefined }), t.lines[0].words[6])).toBeNull();
  });

  it("gives a word's meaning from the first place it is glossed", () => {
    expect(glossFor(text(), 'kawę')).toBe('coffee');
    expect(glossFor(text(), 'mlekiem')).toBeNull();
    expect(glossFor(text(), 'herbata')).toBeNull();
  });

  it('gives the line a phrase was read in with the phrase in bold, whichever way it was dragged, and nothing across lines', () => {
    const forward = phraseHeard(text(), { start: { line: 0, index: 2 }, end: { line: 0, index: 4 } });
    const backward = phraseHeard(text(), { start: { line: 0, index: 4 }, end: { line: 0, index: 2 } });
    expect(forward).not.toBeNull();
    expect(forward?.source).toContain('<b>kawę z</b>');
    expect(backward).toEqual(forward);
    expect(phraseHeard(text(), { start: { line: 0, index: 2 }, end: { line: 1, index: 0 } })).toBeNull();
  });
});
