import { describe, expect, it } from 'vitest';
import { lineComparison } from '../../src/reader/lineCompare';

/** What's marked in what they said, and in the correction. */
const marked = (corrected: string, own: string, misheard?: { wrote: string; said: string }[]) => {
  const { typed, expected } = lineComparison({ corrected, misheard }, own);
  return [typed, expected].map((parts) => parts.filter((p) => p.kind !== 'same').map((p) => (p.guess ? `${p.text}?` : p.text)));
};

describe("a line of theirs against its correction", () => {
  it("doesn't mark a word said twice while thinking", () => {
    expect(marked('มีคนที่น่าสนใจ', 'มีมีคนน่าสนใจ')).toEqual([[], ['ที่']]);
    expect(marked('Quiero una manzana', 'Quiero quiero un manzana')).toEqual([[], ['a']]);
    expect(marked('Mam psa', 'Mam, mam psa')[0]).toEqual([]);
  });

  it("doesn't mark a sound made while thinking, unless it's a word there", () => {
    expect(marked('ผมชอบปลาครับ', 'ผมชอบเอ่อปลาครับ')[0]).toEqual([]);
    expect(marked('Ich gehe nach Hause', 'Ich gehe um nach Hause')[0]).toHaveLength(1);
  });

  it('marks a word that was wrong, a letter said twice in a word, and a word not needed', () => {
    expect(marked('La perra come', 'La perrra come')[0]).toEqual(['r']);
    expect(marked('ผมชอบปลาครับ', 'ผมชอบปลามากครับ')[0]).toEqual(['มาก']);
    expect(marked('มีคน', 'มีคนน')[0]).toEqual(['น']);
  });

  it('keeps a word the phone misheard apart from both', () => {
    expect(marked('คุณชอบปลาย่างไหมครับ', 'คุณคุณชอบปลาว่างไหมครับ', [{ wrote: 'ว่าง', said: 'ย่าง' }])).toEqual([['ว่าง?'], ['ย่าง?']]);
  });
});
