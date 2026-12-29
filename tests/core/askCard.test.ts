import { expect, test } from 'vitest';
import { cardForClaude, cardMessage, claudeChatLink, grammarForClaude, NOTE_REQUEST, noteDraft, WORD_REQUEST, wordDraft, withNoteRequest, withNotesAnswer, withQuestion, withWordRequest } from '../../src/core/askCard';
import type { Note } from '../../src/core/types';

const note = (fields: Record<string, string>, deck = 'Polski'): Note => ({
  id: 'n1', deck, model: 'Omnilanguage', fields, tags: [],
} as unknown as Note);

test('an Omnilanguage card is its word, meaning, example and mnemonic as text', () => {
  const card = cardForClaude(
    note({ Entry: 'wyjść', Meaning: 'to go out', Language: 'Polish', Context: 'Muszę <b>wyjść</b>.', Mnemonic: 'wee-shch' }),
    undefined, 'forward',
  );
  expect(card).toEqual({ language: 'pl', front: 'wyjść', back: 'to go out', details: 'Example: Muszę wyjść.\nMnemonic: wee-shch' });
});

test('the transliteration goes beside the word', () => {
  const card = cardForClaude(note({ Entry: 'ทุก', Meaning: 'every', Transliteration: 'túk', Language: 'Thai' }, 'Thai'), undefined, 'forward');
  expect(card?.front).toBe('ทุก (túk)');
  expect(card?.details).toBe('');
});

test('a note with no word or meaning has nothing to ask about', () => {
  expect(cardForClaude(note({ Entry: 'wyjść', Meaning: ' ' }), undefined, 'forward')).toBeUndefined();
});

test('a note type with no template has nothing to ask about', () => {
  const basic = { ...note({ Front: 'a', Back: 'b' }), model: 'Basic' } as Note;
  expect(cardForClaude(basic, undefined, 't0')).toBeUndefined();
});

test('the new question goes last and is trimmed', () => {
  const turns = withQuestion([{ role: 'user', content: 'q1' }, { role: 'assistant', content: 'a1' }], '  q2 ');
  expect(turns.at(-1)).toEqual({ role: 'user', content: 'q2' });
  expect(turns).toHaveLength(3);
});

test('the message has the card and no empty example line', () => {
  expect(cardMessage({ front: 'a', back: 'b', details: '' })).toBe("I'm reviewing a flashcard.\nFront: a\nBack: b");
});

test('the chat link carries the card and the typed question, encoded', () => {
  const url = claudeChatLink({ front: 'wyjść', back: 'to go out', details: '' }, 'Why wyjść & not wychodzić?');
  expect(url.startsWith('https://claude.ai/new?q=')).toBe(true);
  const text = decodeURIComponent(url.slice('https://claude.ai/new?q='.length));
  expect(text).toContain('Front: wyjść');
  expect(text.endsWith('My question: Why wyjść & not wychodzić?')).toBe(true);
});

test('a long card is cut so the question still fits in the link', () => {
  const url = claudeChatLink({ front: 'a', back: 'b', details: 'x'.repeat(5000) }, 'Why?');
  const text = decodeURIComponent(url.slice('https://claude.ai/new?q='.length));
  expect(text.length).toBeLessThanOrEqual(1800);
  expect(text.endsWith('My question: Why?')).toBe(true);
});

test('an answer is added to Notes under what is there, as escaped text with line breaks', () => {
  expect(withNotesAnswer({ Notes: 'Old note' }, 'Use <i>wyjść</i>.\nOnce.').Notes).toBe('Old note<br><br>Use &lt;i&gt;wyjść&lt;/i&gt;.<br>Once.');
});

test('an answer goes straight into empty Notes, and a blank one changes nothing', () => {
  expect(withNotesAnswer({ Notes: '<br>' }, 'Hi').Notes).toBe('Hi');
  expect(withNotesAnswer({}, 'Hi').Notes).toBe('Hi');
  const fields = { Notes: 'x' };
  expect(withNotesAnswer(fields, '  ')).toBe(fields);
});

test('the request for a note goes last and leaves the chat as it was', () => {
  const turns = [{ role: 'user' as const, content: 'Why?' }, { role: 'assistant' as const, content: 'Because.' }];
  expect(withNoteRequest(turns)).toEqual([...turns, { role: 'user', content: NOTE_REQUEST }]);
  expect(turns).toHaveLength(2);
});

test('a drafted note loses the markdown the model slipped in', () => {
  expect(noteDraft('Say **ฉันมีความสุขมาก** (chan mii khwaam suk maak).')).toBe('Say ฉันมีความสุขมาก (chan mii khwaam suk maak).');
  expect(noteDraft('- one\n* two\n3. three')).toBe('one\ntwo\nthree');
  expect(noteDraft('It is *not* used with 2 * 3 * 4.')).toBe('It is not used with 2 * 3 * 4.');
  expect(noteDraft('  Plain note.\n\n\n\nSecond.  ')).toBe('Plain note.\n\nSecond.');
});

test('the request for a word goes last and is not part of the chat', () => {
  const turns = [{ role: 'user' as const, content: 'Is it used with พยายาม?' }, { role: 'assistant' as const, content: 'Yes.' }];
  expect(withWordRequest(turns)).toEqual([...turns, { role: 'user', content: WORD_REQUEST }]);
  expect(turns).toHaveLength(2);
});

test('a reply of word | meaning is the word and its meaning', () => {
  expect(wordDraft('ทำสำเร็จ | to succeed; to accomplish')).toEqual({ word: 'ทำสำเร็จ', meaning: 'to succeed; to accomplish' });
});

test('markdown, quotes and extra lines around the reply are taken off', () => {
  expect(wordDraft('**"wyjść"** | *to go out*\nIt is a verb.')).toEqual({ word: 'wyjść', meaning: 'to go out' });
  expect(wordDraft('- ทำสำเร็จ | to succeed')).toEqual({ word: 'ทำสำเร็จ', meaning: 'to succeed' });
});

test('a second bar stays in the meaning rather than splitting it', () => {
  expect(wordDraft('a | b | c')).toEqual({ word: 'a', meaning: 'b; c' });
});

test('a reply with no clear word is null', () => {
  expect(wordDraft('none')).toBeNull();
  expect(wordDraft('')).toBeNull();
  expect(wordDraft('ทำสำเร็จ |')).toBeNull();
  expect(wordDraft('| to succeed')).toBeNull();
  expect(wordDraft('I think the word is ทำสำเร็จ, meaning to succeed.')).toBeNull();
  expect(wordDraft(`${'x'.repeat(61)} | y`)).toBeNull();
});

test('a page of the grammar book is told as its text, without its marks', () => {
  expect(grammarForClaude('A page of the grammar book; the back is its text.', { language: 'pl', name: 'Gender', explanation: '**Dom** is masculine.\n\n**Kawa** is feminine.' })).toEqual({
    language: 'pl', front: 'Gender', back: 'Dom is masculine.\nKawa is feminine.', details: 'A page of the grammar book; the back is its text.', grammar: true,
  });
});

test("a grammar point's card is asked about from its lesson, not its Front", () => {
  const grammar = { ...note({ Front: 'Past tense<div>Say three short sentences</div>', Back: '' }), model: 'Basic', tags: ['skill', 'skill::drill::grammar-pl.past', 'skill::lang::pl'] } as Note;
  const card = cardForClaude(grammar, undefined, 't0');
  expect(card?.grammar).toBe(true);
  expect(card?.language).toBe('pl');
  expect(card?.front).toBe('Past tense');
  // The explanation as plain text: no ** marks, paragraphs on their own lines.
  expect(card?.back).toContain('\nByłam w domu. = I was at home. (a woman speaking)');
  expect(card?.back).not.toContain('**');
  expect(card?.details).toContain('Examples: byłem, poszła, czytaliśmy');
});

test('any other skill drill is still its front', () => {
  const numbers = { ...note({ Front: '<div>Numbers</div><div>Say it aloud</div>', Back: '' }), model: 'Basic', tags: ['skill', 'skill::drill::numbers-10', 'skill::lang::pl'] } as Note;
  const card = cardForClaude(numbers, undefined, 't0');
  expect(card?.front).toBe('Numbers\nSay it aloud');
  expect(card?.grammar).toBeUndefined();
});
