import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import type { Card, Note, ReviewLogEntry } from '../../src/core/types';
import type { TextLine, Word } from '../../src/reader/api';
import { cameUpTitle, heardTitle, heardWords, markKey, otherPlaces, placeJoiner, placesText, startedNotes, type HeardWord } from '../../src/reader/heardWords';
import { NOW, omniNote } from '../support/fixtures';

const polish = (id: string, entry: string, forms = ''): Note => ({ ...omniNote({ Entry: entry, Meaning: entry, Language: 'Polish', Forms: forms }), id, deck: 'Polski', tags: [] });

const word = (text: string, over: Partial<Word> = {}): Word => ({ text, status: 'known', gloss: `${text} gloss`, stretch: false, deck: true, grammar: null, ...over });
const space = (): Word => word(' ', { status: null, gloss: null });
const line = (...words: Word[]): TextLine => ({ speaker: 'A', english: '', words, audio: true });

/** A note's first card, answered into `state` (0 is new). */
const cardOf = (note: Note, state: number, n = 0): Card => {
  const c = makeCards(note, NOW)[0];
  return { ...c, id: `${note.id}-${n}`, noteId: note.id, sched: { ...c.sched, state } };
};
const firstAnswer = (cardId: string, reviewedAt: string): ReviewLogEntry => ({ cardId, rating: 3, reviewedAt, state: 0, due: reviewedAt, stability: 1, difficulty: 5 });

describe('the notes started lately', () => {
  const kot = polish('a', 'kot');
  const pies = polish('b', 'pies');
  const dom = polish('c', 'dom');

  it('takes a note whose studied cards were all first answered in the log, with its earliest first answer', () => {
    const cards = [cardOf(kot, 1, 0), cardOf(kot, 2, 1), cardOf(pies, 0), cardOf(dom, 2)];
    const reviews = [firstAnswer('a-0', '2026-11-08T10:00'), firstAnswer('a-1', '2026-11-05T10:00'), firstAnswer('a-1', '2026-11-05T10:10')];
    // pies isn't started; dom was started before the log begins.
    expect([...startedNotes(cards, reviews)]).toEqual([['a', '2026-11-05T10:00']]);
  });

  it('leaves out a note with a card started before the log, though another started in it', () => {
    const cards = [cardOf(kot, 2, 0), cardOf(kot, 1, 1)];
    expect(startedNotes(cards, [firstAnswer('a-1', '2026-11-08T10:00')]).size).toBe(0);
  });
});

describe('words heard in a text', () => {
  const kot = polish('a', 'kot', 'singular · genitive: kota');
  const mieć = polish('b', 'mieć');
  const dom = polish('c', 'dom');
  const started = new Map([['a', '2026-11-05T10:00'], ['b', '2026-11-07T10:00']]);
  const lines = [
    line(word('Mam', { lemma: 'mieć', translit: 'mam' }), space(), word('kota', { gloss: 'cat' }), word('.', { status: null, gloss: null })),
    line(word('Dom'), space(), word('Kot', { status: 'name' })),
    line(word('kot'), space(), word('kot')),
  ];

  it('finds the started notes by the word, a form it lists or its dictionary form, in the order they first come up', () => {
    const heard = heardWords(lines, [kot, mieć, dom], started, 'pl');
    expect(heard.words).toEqual([
      { noteId: 'b', text: 'mieć', translit: 'mam', gloss: 'Mam gloss', lines: [0], startedAt: '2026-11-07T10:00' },
      { noteId: 'a', text: 'kot', translit: null, gloss: 'cat', lines: [0, 2], startedAt: '2026-11-05T10:00' },
    ]);
  });

  it('marks every place one comes up, and leaves names and words not started alone', () => {
    const heard = heardWords(lines, [kot, mieć, dom], started, 'pl');
    expect([...heard.marked]).toEqual([markKey(0, 0), markKey(0, 2), markKey(2, 0), markKey(2, 2)]);
    expect(heard.noteAt.get(markKey(0, 2))).toBe('a');
  });

  it('finds nothing in another language, or with nothing started', () => {
    expect(heardWords(lines, [kot], started, 'ru').words).toEqual([]);
    expect(heardWords(lines, [kot], new Map(), 'pl').words).toEqual([]);
  });
});

describe('the headings', () => {
  it('count the words, one in the singular', () => {
    expect(heardTitle(5, false)).toBe('5 of your new words are in this episode');
    expect(heardTitle(1, true)).toBe('1 of your new words is in this video');
    expect(cameUpTitle(3)).toBe('3 of your new words came up');
  });
});

describe("a word's other places", () => {
  const heard = (lines: number[]): HeardWord => ({ noteId: 'a', text: 'kot', translit: null, gloss: null, lines, startedAt: '' });

  it('leaves out the line tapped and lists the first three, counting the rest', () => {
    expect(otherPlaces(heard([2, 5, 9]), 5)).toEqual({ lines: [2, 9], more: 0 });
    expect(otherPlaces(heard([1, 2, 3, 4, 5, 6]), 1)).toEqual({ lines: [2, 3, 4], more: 2 });
    expect(otherPlaces(heard([4]), 4)).toEqual({ lines: [], more: 0 });
  });

  it('joins them with an and before the last, unless more follow', () => {
    const joined = (n: number, more: number) => Array.from({ length: n }, (_, i) => `${placeJoiner(i, n, more)}${i}`).join('');
    expect(joined(1, 0)).toBe('0');
    expect(joined(2, 0)).toBe('0 and 1');
    expect(joined(3, 0)).toBe('0, 1 and 2');
    expect(joined(3, 2)).toBe('0, 1, 2');
  });
});

describe("a word's places as a line", () => {
  const at = (l: number) => `${l}:00`;
  it('lists up to three and counts the rest', () => {
    expect(placesText([1], at)).toBe('1:00');
    expect(placesText([1, 2, 3], at)).toBe('1:00, 2:00 and 3:00');
    expect(placesText([1, 2, 3, 4], at)).toBe('1:00, 2:00, 3:00 and 1 more time');
    expect(placesText([1, 2, 3, 4, 5], at)).toBe('1:00, 2:00, 3:00 and 2 more times');
  });
});
