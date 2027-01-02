import { describe, expect, it } from 'vitest';
import type { Card, Note } from '../../src/core/types';
import type { Word } from '../../src/reader/api';
import { cardLanguage, dotOffsets, glossesOf, glossKey, glossRequests, keptForDisk, MAX_SENTENCES, parseKept, partsKey, sentencePieces, wordBreaks, wordsNotInDeck } from '../../src/reader/cardGlosses';

const DECKS = { th: 'Languages::Thai', es: 'Languages::Spanish' };

const note = (id: string, deck: string, context: string | undefined, english = ''): Note => ({
  id, deck, model: 'Omnilanguage', tags: [],
  fields: { Entry: 'x', Meaning: 'y', ...(context === undefined ? {} : { Context: context, ContextTranslation: english }) },
});
const card = (noteId: string, extra: Partial<Card> = {}) => ({ id: `${noteId}:forward`, noteId, kind: 'forward', ...extra }) as Card;

const word = (text: string, status: Word['status'] = 'known'): Word => ({ text, status: text.trim() ? status : null, gloss: null, stretch: false, deck: true, grammar: null });

describe('the sentences a session asks about', () => {
  const notes = new Map([
    ['1', note('1', 'Languages::Thai::Food', 'เธอ<b>สูง</b>&nbsp;', 'She is <i>tall</i>.')],
    ['2', note('2', 'Languages::Thai', 'เธอสูง')],
    ['3', note('3', 'Languages::Spanish', 'Es alta.')],
    ['4', note('4', 'Trivia', 'Paris')],
    ['5', note('5', 'Languages::Thai', undefined)],
  ]);

  it('takes each sentence once, as plain text with its English, by the language of the card\'s deck', () => {
    const requests = glossRequests([card('1'), card('2'), card('3'), card('4'), card('5'), card('1', { kind: 'reverse' })], notes, DECKS);
    expect(requests).toEqual([
      { language: 'th', sentences: [{ text: 'เธอสูง', english: 'She is tall.' }] },
      { language: 'es', sentences: [{ text: 'Es alta.', english: '' }] },
    ]);
  });

  it("asks about each of a note's examples, in order, so each box's words join back to its own sentence", () => {
    const several = new Map([['9', { ...note('9', 'Languages::Spanish', 'Es alta.<br>Es baja.', 'She is tall.<br>She is short.'), fields: { Entry: 'x', Meaning: 'y', Context: 'Es alta.<br>Es baja.', ContextTranslation: 'She is tall.<br>She is short.', ContextLabels: 'a<br>b' } }]]);
    expect(glossRequests([card('9')], several, DECKS)).toEqual([{ language: 'es', sentences: [{ text: 'Es alta.', english: 'She is tall.' }, { text: 'Es baja.', english: 'She is short.' }] }]);
  });

  it('asks about a gloss-only language by its own deck, which only the gloss path is given', () => {
    const tok = new Map([['7', note('7', 'Languages::toki pona', 'sitelen ni li pona mute.', 'This writing is very good.')]]);
    const glossDecks = { ...DECKS, tok: 'Languages::toki pona' };
    expect(glossRequests([card('7')], tok, glossDecks)).toEqual([{ language: 'tok', sentences: [{ text: 'sitelen ni li pona mute.', english: 'This writing is very good.' }] }]);
    // The text languages' decks alone never name it, so reading lines and the sense contrast skip it.
    expect(cardLanguage(card('7'), tok.get('7')!, DECKS)).toBeNull();
    expect(cardLanguage(card('7'), tok.get('7')!, glossDecks)).toBe('tok');
  });

  it("goes by a card's home deck, not the filtered deck it's in", () => {
    const filtered = card('4', { deck: 'Languages::Spanish', filteredDeck: 'Filtered' });
    expect(glossRequests([filtered], notes, DECKS)).toEqual([{ language: 'es', sentences: [{ text: 'Paris', english: '' }] }]);
  });

  it('leaves out sentences already asked about', () => {
    expect(glossRequests([card('1'), card('3')], notes, DECKS, new Set([glossKey('th', 'เธอสูง')])).map((r) => r.language)).toEqual(['es']);
  });

  it('asks about at most MAX_SENTENCES in one call', () => {
    const many = new Map(Array.from({ length: MAX_SENTENCES + 5 }, (_, i) => [`${i}`, note(`${i}`, 'Languages::Thai', `ประโยค ${i}`)]));
    expect(glossRequests([...many.keys()].map((id) => card(id)), many, DECKS)[0].sentences).toHaveLength(MAX_SENTENCES);
  });
});

describe("a card's headword", () => {
  const thai = (id: string, entry: string, deck = 'Languages::Thai'): Note => ({ ...note(id, deck, undefined), fields: { Entry: entry, Meaning: 'idea; thought' } });

  it('is asked for apart, to be split into its parts, with its Meaning as the English', () => {
    const requests = glossRequests([card('1')], new Map([['1', thai('1', 'ความคิด')]]), DECKS);
    expect(requests).toEqual([{ language: 'th', sentences: [{ text: 'ความคิด', english: 'idea; thought', parts: true }] }]);
  });

  it('is left out for a phrase, a short word, a word that is not Thai and a language the server does not split', () => {
    const notes = new Map([['1', thai('1', 'ไม่ เป็นไร')], ['2', thai('2', 'คิด')], ['3', thai('3', 'house')], ['4', thai('4', 'ความคิด', 'Languages::Spanish')]]);
    expect(glossRequests([card('1'), card('2'), card('3'), card('4')], notes, DECKS)).toEqual([]);
  });

  it('is kept apart from a sentence of the same text, and asked once', () => {
    expect(partsKey('th', 'ความคิด')).not.toBe(glossKey('th', 'ความคิด'));
    const notes = new Map([['1', thai('1', 'ความคิด')]]);
    expect(glossRequests([card('1')], notes, DECKS, new Set([partsKey('th', 'ความคิด')]))).toEqual([]);
    expect(glossRequests([card('1'), card('1', { id: '1:reverse', kind: 'reverse' })], notes, DECKS)[0].sentences).toHaveLength(1);
  });

  it("is kept under its own key when its parts spell it", () => {
    const request = { language: 'th' as const, sentences: [{ text: 'ความคิด', english: '', parts: true as const }] };
    expect([...glossesOf(request, [[word('ความ'), word('คิด')]]).keys()]).toEqual([partsKey('th', 'ความคิด')]);
    expect(glossesOf(request, [[word('ความ'), word('คิ')]]).size).toBe(0);
  });
});

describe("the server's answer", () => {
  const request = { language: 'th' as const, sentences: [{ text: 'เธอสูง', english: '' }, { text: 'กิน', english: '' }, { text: 'ไป', english: '' }] };

  it('is kept by sentence only where its words spell the sentence', () => {
    const kept = glossesOf(request, [[word('เธอ'), word('สูง')], [word('กิ')]]);
    expect([...kept.keys()]).toEqual([glossKey('th', 'เธอสูง')]);
  });
});

describe("a sentence's pieces", () => {
  const words = [word('เธอ'), word('สูง'), word('หนึ่ง'), word(' '), word('ร้อย')];

  it('carry the highlight into the word that holds it', () => {
    const pieces = sentencePieces(words, [{ text: 'เธอ', marked: false }, { text: 'สูง', marked: true }, { text: 'หนึ่ง ร้อย', marked: false }]);
    expect(pieces.map((p) => p.marked)).toEqual([false, true, false, false, false]);
    expect(pieces[1].parts).toEqual([{ text: 'สูง', marked: true }]);
  });

  it('cut a word the highlight covers only part of', () => {
    const pieces = sentencePieces([word('Einstellungen'), word(' '), word('sind')], [{ text: 'Ein', marked: false }, { text: 'stellungen', marked: true }, { text: ' sind', marked: false }]);
    expect(pieces[0].parts).toEqual([{ text: 'Ein', marked: false }, { text: 'stellungen', marked: true }]);
    expect(pieces[0].marked).toBe(true);
  });

  it('keep a guess apart from what was wrong', () => {
    const pieces = sentencePieces(words, [{ text: 'เธอ', marked: true, guess: true }, { text: 'สูง', marked: true }, { text: 'หนึ่ง ร้อย', marked: false }]);
    expect(pieces[0].parts).toEqual([{ text: 'เธอ', marked: true, guess: true }]);
    expect(pieces[1].parts).toEqual([{ text: 'สูง', marked: true }]);
  });

  it('highlight nothing when the highlight spells another text', () => {
    expect(sentencePieces(words, [{ text: 'other', marked: true }]).some((p) => p.marked)).toBe(false);
  });

  it('break between two words that touch, not at a space or the end', () => {
    expect(wordBreaks(sentencePieces(words, undefined))).toEqual([true, true, false, false, false]);
  });
});

describe('the dots under a word', () => {
  it('start at its left edge and end at its right', () => {
    const dots = dotOffsets(42);
    expect(dots[0]).toBe(0);
    expect(dots[dots.length - 1] + 2).toBeCloseTo(42);
    expect(dots.length).toBe(9);
  });

  it('are one centered dot under a narrow word, and none under nothing', () => {
    expect(dotOffsets(4)).toEqual([1]);
    expect(dotOffsets(1)).toEqual([]);
  });
});

describe('glosses kept on the phone', () => {
  it('keeps the newest sentences, up to the most', () => {
    const kept = new Map<string, Word[]>([['a', []], ['b', []], ['c', []]]);
    expect(keptForDisk(kept, 2).map(([k]) => k)).toEqual(['b', 'c']);
    expect(keptForDisk(kept).map(([k]) => k)).toEqual(['a', 'b', 'c']);
  });

  it('reads back only what it wrote', () => {
    expect(parseKept([['th:x', []], ['bad'], 3])).toEqual([['th:x', []]]);
    expect(parseKept(null)).toEqual([]);
  });
});

describe('wordsNotInDeck', () => {
  const word = (text: string, status: Word['status'], deck: boolean) => ({ text, status, deck }) as Word;

  it('names the words no deck note has, leaving out names, spaces and punctuation', () => {
    expect(wordsNotInDeck([
      word('หิมะ', 'known', true), word('ตก', 'unknown', false), word('มานี', 'name', false), word(' ', null, false), word('เข้าใจ', 'known', false),
    ])).toEqual(['ตก', 'เข้าใจ']);
  });
});
