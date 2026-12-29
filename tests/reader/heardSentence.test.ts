import { describe, expect, it } from 'vitest';
import { autoplayFor, makeCards, playbackFor, renderCard, wordPlayback } from '../../src/core/cards';
import type { Card, DeckSettings, Note } from '../../src/core/types';
import type { Word } from '../../src/reader/api';
import { heardSentences, rateLine, readyForSentence, SENTENCE_FROM_DAYS, SENTENCE_PROMPT, sentenceFor, sentencesOn, withHeardSentence } from '../../src/reader/heardSentence';

const TH = 'Languages::Thai';
const word = (text: string, status: Word['status'] = 'known'): Word => ({ text, status: /[\p{L}\p{N}]/u.test(text) ? status : null, gloss: null, stretch: false, deck: true, grammar: null });
/** The server's split of each sentence: its words by the sentence's plain text. */
const split = (...sentences: Word[][]) => (text: string) => sentences.find((s) => s.map((w) => w.text).join('') === text);

const note = (fields: Record<string, string> = {}): Note => ({
  id: 'n', deck: TH, model: 'Omnilanguage', tags: [],
  fields: {
    Entry: 'เข้าใจ', Meaning: 'to understand', Language: 'Thai', GenerateAudioCard: '1', Audio: '[sound:khao-jai.mp3]',
    Context: 'ฉัน<b>เข้าใจ</b>คุณ', ContextTranslation: 'I understand you.', ContextRomanized: 'chǎn khâo-jai khun', ...fields,
  },
});
const words = [word('ฉัน'), word('เข้าใจ'), word('คุณ')];
const audio = (n: Note, days = 30, extra: Partial<Card['sched']> = {}): Card => {
  const card = makeCards(n, new Date(2026, 10, 11, 12)).find((c) => c.kind === 'audio')!;
  return { ...card, sched: { ...card.sched, state: 2, scheduledDays: days, reps: 6, ...extra } };
};
const none = new Map<string, DeckSettings>();

describe('which listening cards play a sentence', () => {
  it('one whose own next review is three weeks or more out', () => {
    const n = note();
    expect(readyForSentence(audio(n, SENTENCE_FROM_DAYS))).toBe(true);
    expect(readyForSentence(audio(n, SENTENCE_FROM_DAYS - 1))).toBe(false);
    // A miss puts it in relearning, at a short interval, and it plays the word again.
    expect(readyForSentence(audio(n, SENTENCE_FROM_DAYS, { state: 3 }))).toBe(false);
    expect(readyForSentence({ ...audio(n), kind: 'forward' })).toBe(false);
  });

  it('one whose word sounds like another, however new, unless the deck turned it off', () => {
    const n = note();
    const fresh = audio(n, 0, { state: 0 });
    expect(sentenceFor(fresh, n, none, split(words), true)?.text).toBe('ฉันเข้าใจคุณ');
    expect(sentenceFor(fresh, n, none, split(words), false)).toBeNull();
    expect(sentenceFor({ ...fresh, kind: 'forward' }, n, none, split(words), true)).toBeNull();
    expect(sentenceFor(fresh, n, new Map([[TH, { sentenceListening: false }]]), split(words), true)).toBeNull();
  });

  it('one whose word sounds like another plays its sentence after the word, however much of it is unknown', () => {
    const n = note();
    const heard = sentenceFor(audio(n, 0, { state: 0 }), n, none, () => undefined, true)!;
    expect(heard).toMatchObject({ text: 'ฉันเข้าใจคุณ', wordFirst: true });
    const plain = renderCard(n, 'audio');
    const card = withHeardSentence(plain, heard, 'เข้าใจ');
    expect(card.front).toBe(plain.front);
    expect(card.back.blocks.map((b) => b.role)).not.toContain('rate');
    const both = { text: 'ฉันเข้าใจคุณ', sentence: true, first: wordPlayback(card, false) };
    expect(autoplayFor(card, false, true)).toEqual(both);
    expect(playbackFor(card, false)).toEqual(both);
  });

  it('unless the deck, or a deck above it, turned it off', () => {
    const n = note();
    expect(sentencesOn(TH, none)).toBe(true);
    expect(sentenceFor(audio(n), n, none, split(words), false)?.text).toBe('ฉันเข้าใจคุณ');
    expect(sentenceFor(audio(n), n, new Map([['Languages', { sentenceListening: false }]]), split(words), false)).toBeNull();
    expect(sentencesOn(TH, new Map([['Languages', { sentenceListening: false }], [TH, { sentenceListening: true }]]))).toBe(true);
  });
});

describe('a language read in a nearby language\'s voice', () => {
  it('plays its word, never a sentence', () => {
    const n = note({ Language: 'Toki Pona' });
    expect(sentenceFor(audio(n), n, none, split(words), false)).toBeNull();
  });
});

describe('the sentences a card can play', () => {
  it("needs every word but the card's own to be known", () => {
    const n = note();
    expect(heardSentences(n, split([word('ฉัน'), word('เข้าใจ', 'unknown'), word('คุณ')]))).toHaveLength(1);
    expect(heardSentences(n, split([word('ฉัน'), word('เข้าใจ'), word('คุณ', 'unknown')]))).toEqual([]);
    expect(heardSentences(n, split([word('ฉัน', 'partial'), word('เข้าใจ'), word('คุณ')]))).toEqual([]);
    // A name isn't a word to know.
    expect(heardSentences(n, split([word('ฉัน', 'name'), word('เข้าใจ'), word('คุณ')]))).toHaveLength(1);
  });

  it('plays nothing it cannot judge or explain', () => {
    // The server hasn't split it yet.
    expect(heardSentences(note(), () => undefined)).toEqual([]);
    // No translation to answer with.
    expect(heardSentences(note({ ContextTranslation: '' }), split(words))).toEqual([]);
    // The word on its own is no sentence.
    expect(heardSentences(note({ Context: '<b>เข้าใจ</b>', ContextTranslation: 'I understand.' }), split([word('เข้าใจ')]))).toEqual([]);
    // The card's word isn't in it, so there is nothing to rate.
    expect(heardSentences(note({ Context: 'ฉันชอบคุณ' }), split([word('ฉัน'), word('ชอบ'), word('คุณ')]))).toEqual([]);
    expect(heardSentences(note({ Context: '' }), split(words))).toEqual([]);
  });

  it('takes a field with a sentence on each line one line at a time, each with its own translation', () => {
    const n = note({
      Entry: 'ใส่', Context: '<b>ใส่</b>น้ำแข็งในกาแฟ<br>เขา<b>ใส่</b>เสื้อ', ContextTranslation: 'Add ice to the coffee.<br>He is wearing a shirt.', ContextRomanized: 'a<br>b',
    });
    const all = [word('ใส่'), word('น้ำแข็ง'), word('ใน'), word('กาแฟ'), word('\n'), word('เขา'), word('ใส่'), word('เสื้อ')];
    expect(heardSentences(n, split(all)).map(({ text, translation, romanized, whole }) => ({ text, translation, romanized, whole }))).toEqual([
      { text: 'ใส่น้ำแข็งในกาแฟ', translation: 'Add ice to the coffee.', romanized: 'a', whole: false },
      { text: 'เขาใส่เสื้อ', translation: 'He is wearing a shirt.', romanized: 'b', whole: false },
    ]);
    // An unknown word drops only its own line.
    expect(heardSentences(n, split(all.map((w) => (w.text === 'กาแฟ' ? word('กาแฟ', 'unknown') : w)))).map((s) => s.text)).toEqual(['เขาใส่เสื้อ']);
    // Lines that don't pair up with their translations can't be told apart.
    expect(heardSentences(note({ ...n.fields, ContextTranslation: 'Add ice to the coffee.' }), split(all))).toEqual([]);
  });

  it('takes several in turn, one a review', () => {
    const n = note({
      Entry: 'alta', Language: 'Spanish', Context: 'Ella es <b>alta</b>.<br>La casa es <b>alta</b>.', ContextTranslation: 'She is tall.<br>The house is tall.', ContextLabels: 'person<br>thing', ContextRomanized: '',
    });
    const of = split(
      ['Ella', ' ', 'es', ' ', 'alta', '.'].map((t) => word(t)),
      ['La', ' ', 'casa', ' ', 'es', ' ', 'alta', '.'].map((t) => word(t)),
    );
    const at = (reps: number) => sentenceFor(audio(n, 30, { reps }), n, none, of, false)?.text;
    expect([at(4), at(5), at(6)]).toEqual(['Ella es alta.', 'La casa es alta.', 'Ella es alta.']);
  });
});

describe('the card that plays a sentence', () => {
  const n = note({ Sense: 'grasp what is said', PartOfSpeech: 'verb' });
  const plain = renderCard(n, 'audio');
  const heard = sentenceFor(audio(n), n, none, split(words), false)!;
  const card = withHeardSentence(plain, heard, 'เข้าใจ');

  it('asks what the sentence means and never shows it', () => {
    expect(card.front.blocks.map((b) => b.text)).toContain(SENTENCE_PROMPT);
    expect(JSON.stringify(card.front.blocks)).not.toContain('เข้าใจ');
    // The questions go once the answer shows.
    expect(card.front.blocks.filter((b) => !b.askOnly).map((b) => b.text)).toEqual(['Listen']);
  });

  it('answers with the sentence and its meaning, then the word, and says what to rate', () => {
    expect(card.back.blocks.map((b) => b.text)).toEqual([
      'ฉันเข้าใจคุณ', 'I understand you.', 'chǎn khâo-jai khun', 'เข้าใจ', 'to understand', 'grasp what is said', rateLine('เข้าใจ'), 'verb',
    ]);
    expect(card.back.blocks[0].segments).toEqual([{ text: 'ฉัน', marked: false }, { text: 'เข้าใจ', marked: true }, { text: 'คุณ', marked: false }]);
    expect(card.back.blocks[2]).toMatchObject({ tapLabel: 'Show romanization', tones: true });
  });

  it("keeps the example's box when the box says more than the sentence", () => {
    const literal = note({ ContextLiteral: 'I understand you' });
    const box = (from: Note, whole = true) => withHeardSentence(renderCard(from, 'audio'), { ...heard, whole }, 'เข้าใจ').back.blocks.filter((b) => b.role === 'example');
    expect(box(n)).toEqual([]);
    expect(box(literal)).toHaveLength(1);
    expect(box(n, false)).toHaveLength(1);
  });

  it("plays the sentence, and the word's own recording only when asked for", () => {
    const sentence = { text: 'ฉันเข้าใจคุณ', sentence: true };
    expect(autoplayFor(card, false, true)).toEqual(sentence);
    expect(autoplayFor(card, false, false)).toBeUndefined();
    expect(playbackFor(card, false)).toEqual(sentence);
    expect(playbackFor(card, true)).toEqual(sentence);
    expect(autoplayFor(card, true, true)).toBeUndefined();
    expect(wordPlayback(card, false)).toEqual({ text: 'เข้าใจ', file: 'khao-jai.mp3' });
    expect(wordPlayback(plain, false)).toEqual(playbackFor(plain, false));
  });
});
