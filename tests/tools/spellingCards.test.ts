import { describe, expect, it } from 'vitest';
import { atOnce } from '../../src/core/slices';
import { newSpellingCards } from '../../src/core/priority';
import { isSpellingNote } from '../../src/core/skillTag';
import type { Card, Note } from '../../src/core/types';
import { isDrillQuestion } from '../../src/tools/drillRound';
import { nextLetter, shownLetter, spellingCardOf, spellingCardSteps, spellingWord, SPELL_CARDS_A_DAY, type SpellingInput } from '../../src/tools/spellingCards';

const DECK = 'Languages::Thai';
const NOW = new Date(2026, 11, 28, 12);
const note = (id: string, fields: Record<string, string>, tags: string[] = [], deck = DECK): Note => ({ id, deck, model: 'Basic', fields, tags } as unknown as Note);
const word = (id: string, entry: string) => note(id, { Entry: entry, Meaning: `meaning of ${id}`, Transliteration: 'roman' });
const skill = note('900', { Front: 'x' }, ['skill'], `${DECK}::Skills`);
const card = (noteId: string, over: Record<string, unknown> = {}): Card =>
  ({ id: `c${noteId}`, noteId, suspended: false, sched: { state: 2, scheduledDays: 30, ...over } }) as unknown as Card;

const input = (notes: Note[], cards: Card[], over: Partial<SpellingInput> = {}): SpellingInput => ({
  notes: new Map(notes.map((n) => [n.id, n])), cards, now: NOW, dayStartsAtHour: 4,
  settingsOf: () => ({ on: true, auto: true, off: [] }),
  languageOf: (deck) => (deck === DECK ? { language: 'th', name: 'Thai' } : undefined),
  ...over,
});
const plan = (i: SpellingInput) => atOnce(spellingCardSteps(i));
const entries = (i: SpellingInput) => plan(i).map((d) => /<div>([\u0e00-\u0e7f]+)<\/div>/.exec(d.fields.Back)?.[1]);

describe('spelling cards', () => {
  const words = [word('1', 'ประเทศ'), word('2', 'มา'), word('3', 'บ้าน'), word('4', 'หมา'), word('5', 'โรงเรียน')];
  const cards = words.map((w) => card(w.id));

  it('adds a day’s worth of known words, shortest first, to the Spelling subdeck', () => {
    const got = plan(input([skill, ...words], cards));
    expect(got).toHaveLength(SPELL_CARDS_A_DAY);
    expect(entries(input([skill, ...words], cards))).toEqual(['มา', 'หมา', 'บ้าน']);
    expect(got[0].deck).toBe(`${DECK}::Spelling`);
    expect(got[0].tags).toEqual(['skill', 'skill::spell::2', 'skill::lang::th']);
    expect(got[0].fields.Front).not.toContain('>มา<');
  });

  it('counts the cards waiting to be started, and leaves their words out', () => {
    const made = note('901', { Front: 'y' }, ['skill', 'skill::spell::2', 'skill::lang::th'], `${DECK}::Spelling`);
    const got = entries(input([skill, made, ...words], [...cards, card('901', { state: 0 })]));
    expect(got).toEqual(['หมา', 'บ้าน']);
    expect(isSpellingNote(made)).toBe(true);
    // Only one never answered goes ahead of the other new cards.
    expect(newSpellingCards([card('901', { state: 0 }), card('2', { state: 0 })], [made, ...words])).toEqual(new Set(['c901']));
    expect(newSpellingCards([card('901')], [made])).toEqual(new Set());
    expect(spellingCardOf(made.tags)).toEqual({ wordNoteId: '2', language: 'th' });
  });

  it('asks only words already known', () => {
    expect(plan(input([skill, ...words], words.map((w) => card(w.id, { scheduledDays: 2 }))))).toEqual([]);
  });

  it('adds none with skill cards off, not automatic, or Spelling off', () => {
    for (const settings of [{ on: false, auto: true, off: [] }, { on: true, auto: false, off: [] }, { on: true, auto: true, off: ['spelling'] }]) {
      expect(plan(input([skill, ...words], cards, { settingsOf: () => settings }))).toEqual([]);
    }
  });

  it('asks only a single Thai word with a meaning', () => {
    expect(spellingWord(word('1', 'บ้าน'))).toEqual({ entry: 'บ้าน', meaning: 'meaning of 1', roman: 'roman' });
    expect(spellingWord(word('1', 'ไม่เป็นไร ครับ'))).toBeUndefined();
    expect(spellingWord(word('1', 'house'))).toBeUndefined();
    expect(spellingWord(note('1', { Entry: 'บ้าน', Meaning: '' }))).toBeUndefined();
  });

  it('gives the first letter not yet typed in its place', () => {
    expect(nextLetter('บ้าน', '')).toBe('บ');
    expect(nextLetter('บ้าน', 'บ')).toBe('้');
    expect(nextLetter('บ้าน', 'บาน')).toBe('้');
    expect(nextLetter('บ้าน', 'บ้าน')).toBeUndefined();
    expect(shownLetter('้')).toBe('◌้');
    expect(shownLetter('บ')).toBe('บ');
  });

  it('keeps its question with an unfinished round', () => {
    expect(isDrillQuestion({ kind: 'spell', entry: 'มา', meaning: 'to come', roman: 'maa' })).toBe(true);
  });
});
