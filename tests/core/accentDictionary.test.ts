import { describe, expect, it } from 'vitest';
import { accentsOf, dropOfAccent, markedReading, parseAccents, pitchShape, readingWithAccents, withAccentOnReading } from '../../src/core/accentDictionary';

// Lines as Kanjium's accents.txt has them.
const KANJIUM = ['卵\tたまご\t2,0', '卵\tらん\t1', '橋\tはし\t2', '箸\tはし\t1', '雨\tあめ\t1', 'たまご\tたまご\t2,0', 'bad line', '桜\tさくら\t0', ''].join('\n');

describe('the accent dictionary', () => {
  const dictionary = parseAccents(KANJIUM);

  it("reads Kanjium's lines by word, each reading with its accents", () => {
    expect(dictionary.get('卵')).toEqual([{ reading: 'たまご', accents: [2, 0] }, { reading: 'らん', accents: [1] }]);
    expect(dictionary.size).toBe(6);
  });

  it('finds the accents for a word as read, or as its only reading, else none', () => {
    expect(accentsOf(dictionary, '卵', 'たまご')).toEqual([2, 0]);
    expect(accentsOf(dictionary, '卵', 'タマゴ')).toEqual([2, 0]);
    expect(accentsOf(dictionary, '箸', '')).toEqual([1]);
    expect(accentsOf(dictionary, '橋', 'はし')).toEqual([2]);
    // Two readings and none given: not a guess.
    expect(accentsOf(dictionary, '卵', '')).toEqual([]);
    expect(accentsOf(dictionary, '猫', 'ねこ')).toEqual([]);
  });

  it('writes a reading with its accent, the drop as ꜜ', () => {
    expect(markedReading('たまご', 2)).toBe('たまꜜご');
    expect(markedReading('はし', 1)).toBe('はꜜし');
    expect(markedReading('はし', 2)).toBe('はしꜜ');
    expect(markedReading('さくら', 0)).toBe('さくら (flat)');
    expect(markedReading('きょうと', 1)).toBe('きょꜜうと');
    expect(readingWithAccents('たまご', [2, 0])).toBe('たまꜜご or たまご (flat)');
    expect(readingWithAccents('たまご', [])).toBe('');
  });

  it("places the drop as the pitch accent check counts it, a drop on the particle after it reading flat inside the word", () => {
    expect(dropOfAccent(0, 3)).toBeNull();
    expect(dropOfAccent(1, 2)).toBe(0);
    expect(dropOfAccent(2, 3)).toBe(1);
    expect(dropOfAccent(2, 2)).toBe(1);
    expect(dropOfAccent(5, 3)).toBeNull();
  });

  it("puts the accents on the card's reading, as text and for drawing", () => {
    const blocks = [{ text: '卵' }, { role: 'reading', text: 'たまご' }];
    expect(withAccentOnReading(blocks, 'たまご', [2, 0, 2])[1]).toEqual({ role: 'reading', text: 'たまꜜご or たまご (flat)', pitch: { reading: 'たまご', accents: [2, 0] } });
    expect(withAccentOnReading(blocks, 'たまご', [])).toEqual(blocks);
  });

  it('draws the high morae and the drop of each kind of accent', () => {
    // Flat (heiban): low, then high to the end, no drop.
    expect(pitchShape(3, 0)).toEqual({ high: [false, true, true], dropAfter: null });
    // On the first mora (atamadaka): 箸, はꜜし.
    expect(pitchShape(2, 1)).toEqual({ high: [true, false], dropAfter: 0 });
    // Inside the word (nakadaka): たまꜜご.
    expect(pitchShape(3, 2)).toEqual({ high: [false, true, false], dropAfter: 1 });
    // After the last mora (odaka): 橋, はしꜜ, high to the end and the drop at its end.
    expect(pitchShape(2, 2)).toEqual({ high: [false, true], dropAfter: 1 });
    // A flat word of one mora has nothing high inside the word.
    expect(pitchShape(1, 0)).toEqual({ high: [false], dropAfter: null });
  });
});
