import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { cramLines, type Cram } from '../../src/core/cram';
import { lineWordIndex, lineWordsReport, lineWordsToTag, notesForWords, standingOf, wordsOfLine } from '../../src/core/cramLines';
import type { Card, Note } from '../../src/core/types';
import { NOW, omniNote } from '../support/fixtures';

const thai = (id: string, entry: string, tags: string[] = []): Note => ({ ...omniNote({ Entry: entry, Meaning: `${entry} meaning` }), id, tags });
const polish = (id: string, entry: string, forms = ''): Note => ({ ...omniNote({ Entry: entry, Meaning: entry, Language: 'Polish', Forms: forms }), id, deck: 'Polski', tags: [] });

/** A note's cards, the first one answered into `state` with `scheduledDays` (0 is new). */
function cardsOf(note: Note, state: 0 | 1 | 2 | 3, scheduledDays = 0): Card[] {
  return makeCards(note, NOW).map((c, i) => ({ ...c, id: `${note.id}-${i}`, noteId: note.id, sched: i === 0 ? { ...c.sched, state, scheduledDays } : c.sched }));
}

const cram = (over: Partial<Cram> = {}): Cram => ({ id: 'thai-lesson-2026-12-03', name: 'Thai lesson', date: '2026-12-03', createdAt: NOW.toISOString(), addNew: true, rounds: [], ...over });

describe('the words of a line', () => {
  const notes = [thai('1', 'ผม'), thai('2', 'เพิ่ง'), thai('3', 'เจอ'), thai('4', 'หัวหน้า'), thai('5', 'หัว'), thai('6', 'ใหม่'), thai('7', 'ครับ')];
  const index = lineWordIndex(notes, 'th');

  it('finds each note in a Thai line, the longest first, in the order they come', () => {
    expect(wordsOfLine('ผมเพิ่งเจอหัวหน้าใหม่ครับ', index).map((n) => n.fields.Entry)).toEqual(['ผม', 'เพิ่ง', 'เจอ', 'หัวหน้า', 'ใหม่', 'ครับ']);
    // หัว alone is a word only where หัวหน้า doesn't take it.
    expect(wordsOfLine('หัวหน้าเจ็บหัว', index).map((n) => n.fields.Entry)).toEqual(['หัวหน้า', 'หัว']);
  });

  it('matches whole words in a spaced script, and the forms a note lists', () => {
    const pl = [polish('a', 'kot', 'singular · genitive: kota'), polish('b', 'ma')];
    const idx = lineWordIndex(pl, 'pl');
    expect(wordsOfLine('Nie mam kota.', idx).map((n) => n.id)).toEqual(['a']);
    expect(wordsOfLine('Ma kota', idx).map((n) => n.id)).toEqual(['b', 'a']);
  });

  it("doesn't take a note's counting word or article for the word", () => {
    const place: Note = { ...omniNote({ Entry: 'สถานที่', Meaning: 'place', Language: 'thai', Classifier: 'แห่ง, ที่' }), id: 'p', tags: [] };
    expect(wordsOfLine('ที่บ้าน', lineWordIndex([place], 'th'))).toEqual([]);
    const dog: Note = { ...omniNote({ Entry: 'Hund', Meaning: 'dog', Language: 'German', Gender: 'm', Plural: 'Hunde' }), id: 'h', deck: 'Deutsch', tags: [] };
    const idx = lineWordIndex([dog], 'de');
    expect(wordsOfLine('Der Mann ist hier.', idx)).toEqual([]);
    expect(wordsOfLine('Zwei Hunde.', idx).map((n) => n.id)).toEqual(['h']);
  });

  it('leaves out other languages and skill cards', () => {
    const idx = lineWordIndex([thai('1', 'ผม'), thai('2', 'เจอ', ['skill']), polish('3', 'ผม')], 'th');
    expect(wordsOfLine('ผมเจอ', idx).map((n) => n.id)).toEqual(['1']);
  });
});

describe('a jotted word', () => {
  it('is found when it is the whole of a word or form the deck has', () => {
    const idx = lineWordIndex([thai('1', 'ยังไม่'), thai('2', 'ยัง')], 'th');
    expect(notesForWords(['ยังไม่', ' ยัง ', 'เกือบ'], idx).map((w) => [w.word, w.note?.id])).toEqual([['ยังไม่', '1'], [' ยัง ', '2'], ['เกือบ', undefined]]);
  });
});

describe('how well a word is known', () => {
  const n = thai('1', 'เพิ่ง');
  it('is new until started, shaky while settling or a leech, then known', () => {
    expect(standingOf(n, cardsOf(n, 0)).standing).toBe('new');
    expect(standingOf(n, []).standing).toBe('new');
    expect(standingOf(n, cardsOf(n, 2, 3)).standing).toBe('shaky');
    expect(standingOf(n, cardsOf(n, 2, 30)).standing).toBe('known');
    const leech = { ...n, tags: ['leech'] };
    expect(standingOf(leech, cardsOf(leech, 2, 6))).toMatchObject({ standing: 'shaky', leech: true });
  });
});

describe("the words in a cram's lines", () => {
  const talk = {
    title: 'New manager',
    questions: [],
    says: [{ text: 'ผมเพิ่งเจอหัวหน้าใหม่ครับ', english: 'I just met my new manager.' }, { text: 'ผมต้องเตรียมตัวครับ', english: 'I need to get ready.' }],
    unknown: [{ word: 'เตรียมตัว', english: 'to get ready' }, { word: 'เจอ', english: 'to meet' }],
  };
  const notes = [thai('1', 'ผม'), thai('2', 'เพิ่ง', ['leech', 'cram::thai-lesson-2026-12-03']), thai('3', 'เจอ'), thai('4', 'ครับ'), thai('5', 'ที่', ['cram::thai-lesson-2026-12-03'])];
  const cards = [...cardsOf(notes[0], 2, 90), ...cardsOf(notes[1], 2, 6), ...cardsOf(notes[2], 0), ...cardsOf(notes[3], 2, 90), ...cardsOf(notes[4], 2, 90)];

  it('sorts them into shaky, known, not in the deck and not in any line', () => {
    const c = cram({ themes: [talk], requested: [] });
    const report = lineWordsReport({ cram: c, lines: cramLines(c), notes, cards, language: 'th' });
    expect(report.shaky.map((w) => [w.note.fields.Entry, w.standing, w.leech])).toEqual([['เพิ่ง', 'shaky', true], ['เจอ', 'new', false]]);
    expect(report.known.map((w) => w.note.fields.Entry)).toEqual(['ผม', 'ครับ']);
    // เจอ has a note now, so only เตรียมตัว is missing from the deck.
    expect(report.notInDeck).toEqual([{ word: 'เตรียมตัว', english: 'to get ready' }]);
    expect(report.notInLine.map((n) => n.fields.Entry)).toEqual(['ที่']);
    // The shaky ones not tagged yet are tagged; a known word isn't.
    expect(lineWordsToTag(c, report)).toEqual(['3']);
  });

  it("doesn't list a word as missing once a card for it is asked of Claude", () => {
    const c = cram({ themes: [talk], requested: [{ text: 'เตรียมตัว', english: 'to get ready' }] });
    expect(lineWordsReport({ cram: c, lines: cramLines(c), notes, cards, language: 'th' }).notInDeck).toEqual([]);
  });
});
