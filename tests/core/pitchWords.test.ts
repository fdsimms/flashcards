import { describe, expect, it } from 'vitest';
import { parseWordTimes, pitchWords, placeWords, toneColored } from '../../src/core/pitchWords';

describe('parseWordTimes', () => {
  it("reads the server's times, one for each word", () => {
    expect(parseWordTimes('[[50, 350], null, [700, 1000]]', 3)).toEqual([[50, 350], null, [700, 1000]]);
  });

  it('gives none for an older server, or an answer that isn’t times for these words', () => {
    for (const bad of [null, undefined, '', 'no', '{}', '[[1]]', '[["a", 2]]', '[[1, 2]]']) expect(parseWordTimes(bad, bad === '[[1, 2]]' ? 2 : 1)).toBeNull();
  });
});

describe('toneColored', () => {
  it('gives each syllable its tone, from the romanization', () => {
    expect(toneColored({ text: 'เสือ', translit: 'sǔea' })).toEqual([{ text: 'เสือ', tone: 'rising' }]);
    expect(toneColored({ text: 'เสื้อผ้า', translit: 'sûea-phâa' })).toEqual([{ text: 'เสื้อผ้า', tone: 'falling' }]);
    expect(toneColored({ text: 'ผู้หญิง', translit: 'phûu-yǐng' })).toEqual([{ text: 'ผู้', tone: 'falling' }, { text: 'หญิง', tone: 'rising' }]);
    expect(toneColored({ text: 'ยินดี', translit: 'yin-dii' })).toEqual([{ text: 'ยินดี' }]);
  });

  it('reads the IPA where there is no romanization', () => {
    expect(toneColored({ text: 'ข้าว', ipa: '/kʰaːw˥˩/' })).toEqual([{ text: 'ข้าว', tone: 'falling' }]);
    expect(toneColored({ text: 'มา', ipa: '/maː˧/' })).toEqual([{ text: 'มา' }]);
  });

  it('leaves a word plain when its syllables can’t be told apart, or it has two readings', () => {
    expect(toneColored({ text: 'ผลไม้', translit: 'phǒn-lá-máai' })).toEqual([{ text: 'ผลไม้' }]);
    expect(toneColored({ text: 'ก็', translit: 'gâw / gâaw' })).toEqual([{ text: 'ก็' }]);
    expect(toneColored({ text: 'ครับ' })).toEqual([{ text: 'ครับ' }]);
  });
});

describe('pitchWords', () => {
  it('puts each word where the recording says it, counted from where the voice starts', () => {
    const words = [{ text: 'ขอ', translit: 'khǎaw' }, { text: ' ' }, { text: 'น้ำ', translit: 'náam' }];
    expect(pitchWords(words, [[100, 500], null, [900, 1300]], { start: 0.1, seconds: 1.2 })).toEqual([
      { spans: [{ text: 'ขอ', tone: 'rising' }], at: expect.closeTo(0.1667, 3) },
      { spans: [{ text: 'น้ำ', tone: 'high' }], at: expect.closeTo(0.8333, 3) },
    ]);
  });
});

describe('placeWords', () => {
  const words = (count: number, width: number) => Array.from({ length: count }, (_, i) => ({ width, at: (i + 0.5) / count }));

  it('puts a short line’s words in one row, each under its place', () => {
    expect(placeWords(words(3, 40), 300)).toEqual([{ row: 0, left: 30 }, { row: 0, left: 130 }, { row: 0, left: 230 }]);
  });

  it('keeps the first and last inside the chart', () => {
    expect(placeWords([{ width: 60, at: 0 }, { width: 60, at: 1 }], 300)).toEqual([{ row: 0, left: 0 }, { row: 0, left: 240 }]);
  });

  it('never lets two in a row touch, and goes on to another row for a longer line', () => {
    for (const [count, width, total] of [[8, 34, 250], [10, 40, 280], [5, 50, 250]] as const) {
      const placed = placeWords(words(count, width), total)!;
      for (const row of [0, 1, 2]) {
        const mine = placed.filter((p) => p.row === row).map((p) => p.left).sort((a, b) => a - b);
        for (let i = 1; i < mine.length; i++) expect(mine[i]! - mine[i - 1]!).toBeGreaterThanOrEqual(width);
        for (const left of mine) { expect(left).toBeGreaterThanOrEqual(0); expect(left + width).toBeLessThanOrEqual(total); }
      }
    }
    expect(Math.max(...placeWords(words(8, 34), 250)!.map((p) => p.row))).toBe(1);
  });

  it('gives up on words that three rows can’t hold', () => {
    expect(placeWords(words(12, 90), 260)).toBeNull();
  });
});
