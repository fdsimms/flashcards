import { describe, expect, it } from 'vitest';
import { HEADWORD_MOST, headwordSize, keptOnOneLine, widthInEms } from '../../src/core/headwordSize';

const ROOM = 310; // a card's line on a 390-point phone
const LEAST = 34;

describe("a card's word on the table", () => {
  it('draws a short word at the largest size', () => {
    expect(headwordSize('kot', ROOM, 1, LEAST)).toBe(HEADWORD_MOST);
    expect(headwordSize('ฝนตก', ROOM, 1, LEAST)).toBe(HEADWORD_MOST);
  });

  it('draws a longer word smaller, so it stays on one line', () => {
    const size = headwordSize('przepraszać', ROOM, 1, LEAST);
    expect(size).toBeLessThan(HEADWORD_MOST);
    expect(size).toBeGreaterThan(LEAST);
    expect(size * widthInEms('przepraszać')).toBeLessThanOrEqual(ROOM);
  });

  it('leaves a phrase, a sentence and a word on two lines at the size they had', () => {
    expect(headwordSize('Czy mogę prosić o rachunek?', ROOM, 1, LEAST)).toBe(LEAST);
    expect(headwordSize('kot\nkota', ROOM, 1, LEAST)).toBe(LEAST);
    expect(headwordSize('', ROOM, 1, LEAST)).toBe(LEAST);
  });

  it('makes room for larger text, whose size is multiplied after this', () => {
    const drawn = headwordSize('dziękuję', ROOM, 1.5, LEAST) * 1.5;
    expect(drawn * widthInEms('dziękuję')).toBeLessThanOrEqual(ROOM);
  });

  it('goes past the usual largest size only when asked to', () => {
    expect(headwordSize('海', ROOM, 1, LEAST)).toBe(HEADWORD_MOST);
    expect(headwordSize('海', ROOM, 1, LEAST, 168)).toBe(168);
    expect(headwordSize('海外', ROOM, 1, LEAST, 168)).toBe(147);
  });

  it('counts no width for Thai tone marks and vowels above and below', () => {
    expect(widthInEms('น้ำ')).toBeCloseTo(widthInEms('นำ'));
    expect(widthInEms('ผู้')).toBeCloseTo(widthInEms('ผ'));
  });

  it('counts a kanji or a Korean syllable as a full square', () => {
    expect(widthInEms('漢字')).toBeGreaterThan(widthInEms('ab'));
    expect(widthInEms('한국')).toBeCloseTo(widthInEms('漢字'));
  });
});

describe('keptOnOneLine', () => {
  it('holds a word to one line, even one a little too long for the smallest size', () => {
    expect(keptOnOneLine('δεκαεφτά', ROOM, 1, LEAST)).toBe(true);
    expect(keptOnOneLine('Geschwindigkeit', ROOM, 1.3, LEAST)).toBe(true);
  });

  it('lets a phrase, a sentence or a very long unspaced text wrap', () => {
    expect(keptOnOneLine('Czy mogę prosić o rachunek?', ROOM, 1, LEAST)).toBe(false);
    expect(keptOnOneLine('ฉันอยากจะไปเที่ยวประเทศญี่ปุ่นกับครอบครัวของฉัน', ROOM, 1, LEAST)).toBe(false);
    expect(keptOnOneLine('kot\nkota', ROOM, 1, LEAST)).toBe(false);
    expect(keptOnOneLine('', ROOM, 1, LEAST)).toBe(false);
  });
});
