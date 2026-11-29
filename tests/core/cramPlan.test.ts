import { describe, expect, it } from 'vitest';
import { planFinishLabel, planOffer } from '../../src/core/cramPlan';
import type { ThemeWord } from '../../src/core/cramThemes';
import type { Note } from '../../src/core/types';
import { omniNote } from '../support/fixtures';

const note = (id: string, entry: string): Note => ({ ...omniNote({ Entry: entry, Meaning: `${entry} meaning` }), id });
const word = (noteId: string, text: string): ThemeWord => ({ noteId, text, english: `${text} meaning`, kind: 'deck' });

describe('planOffer', () => {
  const market = note('m', 'ตลาด');
  const sister = note('s', 'พี่สาว');
  it("offers the talking points' deck words not already in the cram, once each", () => {
    const got = planOffer([word('m', 'ตลาด'), word('s', 'พี่สาว'), word('s', 'พี่สาว')], [], {}, [market], [market, sister], 'th');
    expect(got.words.map((w) => w.noteId)).toEqual(['s']);
  });
  it('offers a new word only when the deck lacks it, it was not asked for already, and it has a meaning', () => {
    const got = planOffer([], [
      { word: 'ตลาด', english: 'market' },
      { word: 'หลงทาง', english: 'to get lost' },
      { word: ' หลงทาง ', english: 'lost' },
      { word: 'ข้าวซอย', english: 'khao soi' },
      { word: 'เที่ยว', english: '' },
    ], { requested: [{ text: 'ข้าวซอย', english: 'khao soi' }] }, [], [market], 'th');
    expect(got.newWords).toEqual([{ word: 'หลงทาง', english: 'to get lost' }]);
  });
  it('says what finishing adds', () => {
    expect(planFinishLabel(12)).toBe('Add 12 and finish');
    expect(planFinishLabel(0)).toBe('Finish');
  });
});
