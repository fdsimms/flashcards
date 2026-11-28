import { describe, expect, it } from 'vitest';
import { photoLines, photoWhere, readingOrder, visionLanguage, type TextBox } from '../../src/reader/photoText';

const box = (text: string, x: number, y: number, w = 0.2, h = 0.05): TextBox => ({ text, x, y, w, h });

describe('reading a photo', () => {
  it('puts what Vision found in reading order, a line at a time', () => {
    const found = [
      box('50', 0.7, 0.21),
      box('เกาเหลา', 0.1, 0.3),
      box('ร้านก๋วยเตี๋ยวเรือ', 0.1, 0.05, 0.6),
      box('ก๋วยเตี๋ยวหมู', 0.1, 0.2),
      box('60', 0.7, 0.305),
      box('  ', 0.1, 0.5),
    ];
    expect(readingOrder(found)).toEqual(['ร้านก๋วยเตี๋ยวเรือ', 'ก๋วยเตี๋ยวหมู 50', 'เกาเหลา 60']);
    expect(readingOrder([])).toEqual([]);
  });

  it("finds Vision's name for the language, or none when this iPhone can't read it", () => {
    const supported = ['en-US', 'de-DE', 'ru-RU', 'th-TH', 'ja-JP', 'zh-Hans'];
    expect(visionLanguage('th', supported)).toBe('th-TH');
    expect(visionLanguage('ja', supported)).toBe('ja-JP');
    expect(visionLanguage('pl', supported)).toBeNull();
    expect(visionLanguage('el', supported)).toBeNull();
    expect(visionLanguage('nb', supported)).toBeNull();
    expect(visionLanguage('nb', [...supported, 'no-NO'])).toBe('no-NO');
    expect(visionLanguage('tok', supported)).toBe('en-US');
  });

  it("splits the text as edited into lines, and names where it's from", () => {
    expect(photoLines('Zupa  dnia\n\n  Kompot 9 zł \r\n')).toEqual(['Zupa dnia', 'Kompot 9 zł']);
    expect(photoWhere('  ')).toBe('A photo');
    expect(photoWhere(' Menu at Jay Fai ')).toBe('Menu at Jay Fai');
  });
});
