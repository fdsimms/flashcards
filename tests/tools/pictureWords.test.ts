import { describe, expect, it } from 'vitest';
import { SKILL_TAG } from '../../src/core/skillTag';
import type { Note } from '../../src/core/types';
import { knownThings } from '../../src/tools/pictureWords';
import { omniNote } from '../support/fixtures';

const note = (id: string, Entry: string, Meaning: string, over: Partial<Note> = {}): Note => ({ ...omniNote({ Entry, Meaning }), id, ...over });
const card = (noteId: string, scheduledDays = 10, over = {}) => ({ noteId, sched: { state: 2 as const, scheduledDays }, ...over });
const known = (n: Note, c = card(n.id)) => [...knownThings('th', [n], [c])];

describe('which things a picture can have because their words are known', () => {
  it('finds a word by its meaning, one of several and with its article or a note', () => {
    expect(known(note('a', 'แมว', 'cat'))).toEqual(['cat']);
    expect(known(note('a', 'ของขวัญ', 'a present; gift'))).toEqual(['gift']);
    expect(known(note('a', 'ตู้เย็น', 'fridge (kitchen)'))).toEqual(['fridge']);
    expect(known(note('a', 'ดอกไม้', 'flower'))).toEqual(['flowers']);
    expect(known(note('a', 'โต๊ะ', '1. desk<br>2. table'))).toEqual(['table']);
  });

  it('is one drawing for the word in every language', () => {
    const cats = [['th', 'ภาษาไทย', 'แมว', 'cat'], ['el', 'Ελληνικά', 'γάτα', 'cat'], ['es', 'Español', 'el gato', 'cat; jack (for a car)'], ['pl', 'Polski', 'kot', 'a cat'], ['ja', '日本語', '猫', 'Cat']] as const;
    const notes = cats.map(([language, deck, Entry, Meaning]) => note(language, Entry, Meaning, { deck: `Languages::${deck}` }));
    for (const [language] of cats) expect([...knownThings(language, notes, notes.map((n) => card(n.id)))], language).toEqual(['cat']);
  });

  it("isn't fooled by a longer meaning that has the word in it", () => {
    expect(known(note('a', 'ไส้กรอก', 'hot dog'))).toEqual([]);
    expect(known(note('a', 'ปลาดุก', 'catfish'))).toEqual([]);
  });

  it('leaves out a word that is new, just started, suspended or in another language', () => {
    const cat = note('a', 'แมว', 'cat');
    expect(knownThings('th', [cat], []).size).toBe(0);
    expect(known(cat, card('a', 1))).toEqual([]);
    expect(known(cat, card('a', 10, { suspended: true }))).toEqual([]);
    expect(knownThings('pl', [cat], [card('a')]).size).toBe(0);
    expect(known({ ...cat, tags: [SKILL_TAG] })).toEqual([]);
  });

  it("goes by the word itself in an English deck, whose meanings aren't in English", () => {
    const dog = note('a', 'dog', 'หมา', { deck: 'Languages::English' });
    expect([...knownThings('en', [dog], [card('a')])]).toEqual(['dog']);
  });
});
