import { describe, expect, it } from 'vitest';
import type { Note } from '../../../src/core/types';
import { KEEPS, pictureMissing, pictureWords } from '../../../src/tools/pictureCard/words';
import { deckOf, everyRow, GREEK, THAI } from './decks';

const read = (language: 'th' | 'el', d: ReturnType<typeof deckOf>) => pictureWords(language, d.notes, d.cards, () => true);

describe("the learner's words", () => {
  it('are found by what they mean, and by whether they can be asked for', () => {
    const words = read('th', deckOf('Thai', everyRow(THAI), (e) => ['แมว', 'บน', 'อยู่', 'เตียง'].includes(e)))!;
    expect(words.things.cat).toEqual({ text: 'แมว', roman: 'maaeo', say: true });
    expect(words.things.buffalo).toEqual({ text: 'ควาย', roman: 'khwaai', say: false });
    expect(words.things.shoes?.text).toBe('รองเท้า');
    expect(words.things.girl?.text).toBe('เด็กผู้หญิง');
    expect(words.places.fridge?.text).toBe('ตู้เย็น');
    expect(words.relations).toEqual({ on: true, under: false, in: false });
    expect(words.is).toBe(true);
  });

  it('leave out a card not known yet, suspended or set aside, and another language', () => {
    const d = deckOf('Thai', everyRow(THAI), () => false);
    const of = (entry: string) => d.cards.find((c) => c.kind === 'forward' && c.noteId === d.notes.find((n) => n.fields.Entry === entry)!.id)!;
    of('แมว').sched.scheduledDays = 2;
    of('หมา').suspended = true;
    of('ช้าง').retired = true;
    const words = pictureWords('th', d.notes, d.cards, (n) => n.fields.Entry !== 'เต่า')!;
    expect(Object.keys(words.things).filter((id) => ['cat', 'dog', 'elephant', 'turtle'].includes(id))).toEqual([]);
    expect(words.things.pillow).toBeDefined();
  });

  it('take the word that means it first, and never a verb', () => {
    const rows: Parameters<typeof deckOf>[1] = [['สาว', 'young woman; girl'], ['เด็กผู้หญิง', 'girl'], ['ทน', 'bear', { PartOfSpeech: 'verb' }]];
    const words = read('th', deckOf('Thai', rows, (e) => e === 'สาว'))!;
    expect(words.things).toEqual({ girl: { text: 'เด็กผู้หญิง', say: false } });
  });

  it('leave a pair of shoes out in Greek, where the word would change, and a noun with no gender', () => {
    const words = read('el', deckOf('Greek', [['παπούτσι', 'shoe', { Gender: 'n' }], ['γάτα', 'cat', { Gender: '' }], ['σκύλος', 'dog', { Gender: 'm' }]], () => false))!;
    expect(Object.keys(words.things)).toEqual(['dog']);
  });

  it('are nothing in a language with no pictures', () => {
    expect(pictureWords('de', [] as Note[], [], () => true)).toBeUndefined();
  });
});

describe('what a card waits for', () => {
  const missing = (language: 'th' | 'el', rows: Parameters<typeof deckOf>[1], running = false) => pictureMissing(language, read(language, deckOf('Deck', rows, () => false)), running);

  it('is nothing with enough words', () => {
    expect(missing('th', everyRow(THAI))).toEqual([]);
    expect(missing('el', everyRow(GREEK))).toEqual([]);
  });

  it('is said for a person', () => {
    expect(missing('th', [])).toEqual(['8 more words for animals and things', '2 more words for furniture and places', 'บน, ใต้ or ใน', 'อยู่']);
    expect(missing('th', [...THAI.where, THAI.places[0]!, ...THAI.things.slice(0, 8)])).toEqual(['1 more word for animals and things', '1 more word for furniture and places']);
  });

  it('is a word that goes with the places they know', () => {
    // Only on the refrigerator, and only in the basket: knowing under is no use yet.
    expect(missing('th', [THAI.where[0]!, THAI.where[2]!, THAI.places[3]!, THAI.places[4]!, ...THAI.things])).toEqual(['บน or ใน']);
  });

  it('is less for a card already going', () => {
    const fewer = [...THAI.where, THAI.places[0]!, ...THAI.things.filter(([e]) => e !== 'นก').slice(0, KEEPS.things)];
    expect(missing('th', fewer, true)).toEqual([]);
    expect(missing('th', fewer)).not.toEqual([]);
  });
});
