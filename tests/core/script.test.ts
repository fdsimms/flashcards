import { describe, expect, it } from 'vitest';
import { createElement, Fragment } from 'react';
import { hasCyrillic, hasThai, inputShowsThai, isThaiLanguage, japaneseFont, romanLanguage, parseThaiTextSize, showsThai, THAI_TEXT_CHOICES, thaiInputRoomOver, thaiRoomOver, thaiTextStyle, withThaiLineHeight, atThaiSize, thaiParts, sizedForNestedThai } from '../../src/core/script';

describe('hasThai', () => {
  it('finds Thai script', () => {
    expect(hasThai('วันแรกผมหลงทาง')).toBe(true);
    expect(hasThai('on day 1: วัน')).toBe(true);
  });

  it('is false for its romanization and other scripts', () => {
    expect(hasThai('wan râek phǒm lǒng thaang')).toBe(false);
    expect(hasThai('Привет')).toBe(false);
    expect(hasThai('')).toBe(false);
  });
});

describe('hasCyrillic', () => {
  it('finds Cyrillic script', () => {
    expect(hasCyrillic('Пожалуйста, оставляйте вещи')).toBe(true);
    expect(hasCyrillic('word: вещи')).toBe(true);
  });

  it('is false for Latin and Thai text', () => {
    expect(hasCyrillic('Please leave your things')).toBe(false);
    expect(hasCyrillic('วันแรก')).toBe(false);
    expect(hasCyrillic('')).toBe(false);
  });
});

describe('thai text size', () => {
  it('reads a stored size back, and anything else as Large', () => {
    expect(parseThaiTextSize('largest')).toBe('largest');
    expect(parseThaiTextSize('huge')).toBe('large');
    expect(parseThaiTextSize(null)).toBe('large');
  });

  it('gets taller for each step and leaves room for tone marks', () => {
    const styles = THAI_TEXT_CHOICES.map((c) => thaiTextStyle(c.value));
    for (let i = 1; i < styles.length; i++) expect(styles[i].fontSize).toBeGreaterThan(styles[i - 1].fontSize);
    for (const s of styles) expect(s.lineHeight).toBeGreaterThan(s.fontSize * 1.4);
  });
});

describe('withThaiLineHeight', () => {
  it('gives Thai text a line height of 1.5 times its font size', () => {
    expect(withThaiLineHeight({ fontSize: 34, fontWeight: '600' }, 'กรกฎาคม')).toEqual({ fontSize: 34, fontWeight: '600', lineHeight: 51, paddingTop: 9, paddingBottom: 7 });
  });
  it('leaves room above the line for tone marks and under it for lower vowels, at every Thai size', () => {
    for (const c of THAI_TEXT_CHOICES) {
      expect(thaiTextStyle(c.value).paddingTop).toBeGreaterThan(0);
      expect(thaiTextStyle(c.value).paddingBottom).toBeGreaterThan(0);
    }
  });
  it('leaves Japanese to a chosen font that draws it, and gives it its face under one that has none', () => {
    expect(japaneseFont('食べる', 'ja-JP', 'yomogi')).toEqual({});
    expect(japaneseFont('食べる', 'ja-JP', 'zenMaru')).toEqual({});
    expect(japaneseFont('食べる', 'ja-JP', 'nunito')).toEqual({ fontFamily: 'Hiragino Sans' });
  });
  it('leaves other text alone', () => {
    const base = { fontSize: 34 };
    expect(withThaiLineHeight(base, 'July')).toBe(base);
  });
});

describe('thaiRoomOver', () => {
  it("adds withThaiLineHeight's line height and padding to a size-only or iOS-leading style", () => {
    expect(thaiRoomOver({ fontSize: 34 })).toEqual({ lineHeight: 51, paddingTop: 9, paddingBottom: 7 });
    // type.body: 22 grows to 26.
    expect(thaiRoomOver({ fontSize: 17, lineHeight: 22 })).toEqual({ lineHeight: 26, paddingTop: 4, paddingBottom: 3 });
  });
  it('makes nothing smaller that the style already set', () => {
    expect(thaiRoomOver({ ...thaiTextStyle('large') })).toEqual({ lineHeight: 34, paddingTop: 6, paddingBottom: 4 });
    expect(thaiRoomOver({ fontSize: 17, lineHeight: 30, paddingVertical: 8 })).toEqual({ lineHeight: 30, paddingTop: 8, paddingBottom: 8 });
    expect(thaiRoomOver({ fontSize: 17, padding: 2, paddingBottom: 10 })).toEqual({ lineHeight: 26, paddingTop: 4, paddingBottom: 10 });
  });
  it("leaves a percentage padding alone, and a style with no size", () => {
    expect(thaiRoomOver({ fontSize: 17, paddingTop: '5%' })).toEqual({ lineHeight: 26, paddingBottom: 3 });
    expect(thaiRoomOver({ lineHeight: 22 })).toBeNull();
  });
});

describe('sizedForNestedThai', () => {
  const Inline = () => null;
  const opens = (t: unknown) => t === Inline || t === Fragment;
  const flatten = (style: unknown) => style as { fontSize?: number; lineHeight?: number } | undefined;
  const nested = (text: string) => ['when?: ', createElement(Inline, { style: thaiTextStyle('large') } as object, text)];

  it('takes the size of a larger Thai word nested in a smaller line', () => {
    const flat = sizedForNestedThai({ fontSize: 15, lineHeight: 21 }, nested('เมื่อไหร่'), opens, flatten);
    expect(flat).toEqual({ fontSize: 22, lineHeight: 34 });
    expect(thaiRoomOver(flat)).toEqual({ lineHeight: 34, paddingTop: 6, paddingBottom: 4 });
  });

  it('leaves the line alone for nested text without Thai, or smaller', () => {
    expect(sizedForNestedThai({ fontSize: 15 }, nested('later'), opens, flatten)).toEqual({ fontSize: 15 });
    expect(sizedForNestedThai({ fontSize: 34, lineHeight: 50 }, nested('เมื่อ'), opens, flatten)).toEqual({ fontSize: 34, lineHeight: 50 });
  });
});

describe('showsThai', () => {
  const Inline = () => null;
  const Other = () => null;
  const opens = (t: unknown) => t === Fragment || t === Inline;
  it('finds Thai in strings, arrays, fragments and the elements it opens', () => {
    expect(showsThai('สูง', opens)).toBe(true);
    expect(showsThai(['Word: ', 'ทั้ง'], opens)).toBe(true);
    expect(showsThai(createElement(Fragment, null, 'a', createElement(Inline, null, ['b', createElement(Inline, null, 'กฎ')])), opens)).toBe(true);
  });
  it("doesn't see into other components, and finds nothing in other text", () => {
    expect(showsThai(createElement(Other, { children: 'สูง' } as object), opens)).toBe(false);
    expect(showsThai(['July', 7, null, false, undefined, createElement(Inline, null, 'x')], opens)).toBe(false);
  });
});

describe('isThaiLanguage', () => {
  it('reads the primary subtag of a speech tag or a keyboard language', () => {
    expect(isThaiLanguage('th-TH')).toBe(true);
    expect(isThaiLanguage('th')).toBe(true);
    expect(isThaiLanguage('TH_th')).toBe(true);
    expect(isThaiLanguage('en-US')).toBe(false);
    expect(isThaiLanguage('tha')).toBe(false);
    expect(isThaiLanguage(undefined)).toBe(false);
    expect(isThaiLanguage(null)).toBe(false);
  });
});

describe('inputShowsThai', () => {
  it('gives a Thai field its room before anything is typed', () => {
    expect(inputShowsThai({ language: 'th-TH', value: '' })).toBe(true);
    expect(inputShowsThai({ language: 'th', value: 'hello' })).toBe(true);
  });
  it('reads the text of a field in another or no language, and the placeholder only while empty', () => {
    expect(inputShowsThai({ value: 'สูง' })).toBe(true);
    expect(inputShowsThai({ language: 'en-US', value: 'means สูง' })).toBe(true);
    expect(inputShowsThai({ defaultValue: 'ทั้ง' })).toBe(true);
    expect(inputShowsThai({ value: '', placeholder: 'e.g. สวัสดี' })).toBe(true);
    expect(inputShowsThai({ value: 'tall', placeholder: 'e.g. สวัสดี' })).toBe(false);
    expect(inputShowsThai({ value: '', placeholder: 'Type the word' })).toBe(false);
    expect(inputShowsThai({})).toBe(false);
  });
});

describe('thaiInputRoomOver', () => {
  it("gives a multiline field thaiRoomOver's line height and padding, as a Text", () => {
    const style = { fontSize: 17, lineHeight: 22, paddingVertical: 8, minHeight: 44 };
    expect(thaiInputRoomOver(style, true)).toEqual(thaiRoomOver(style));
    expect(thaiInputRoomOver(style, true)).toEqual({ lineHeight: 26, paddingTop: 8, paddingBottom: 8 });
  });
  it('gives a single-line field a taller minHeight, never a line height or padding', () => {
    // Review's typed answer: type.body with its own padding and MIN_TAP grows from 44 to 46.
    expect(thaiInputRoomOver({ fontSize: 17, lineHeight: 22, paddingVertical: 8, minHeight: 44 }, false)).toEqual({ minHeight: 46 });
    // type.reading with padding and no minHeight: the line plus the padding plus Thai's room on both sides.
    expect(thaiInputRoomOver({ fontSize: 20, lineHeight: 28, paddingVertical: 8 }, false)).toEqual({ minHeight: 54 });
    // No line height: the font's own line box, about 1.2 times its size.
    expect(thaiInputRoomOver({ fontSize: 17 }, false)).toEqual({ minHeight: 29 });
    expect(thaiInputRoomOver({ fontSize: 17, padding: 2, paddingBottom: 6 }, false)).toEqual({ minHeight: 37 });
  });
  it('makes no minHeight smaller than the style set', () => {
    expect(thaiInputRoomOver({ fontSize: 17, lineHeight: 22, minHeight: 36 }, false)).toEqual({ minHeight: 36 });
  });
  it("leaves a single-line field alone when its padding or minHeight is a percentage, or it has no size", () => {
    expect(thaiInputRoomOver({ fontSize: 17, paddingTop: '5%' }, false)).toBeNull();
    expect(thaiInputRoomOver({ fontSize: 17, minHeight: '10%' }, false)).toBeNull();
    expect(thaiInputRoomOver({ lineHeight: 22 }, false)).toBeNull();
    expect(thaiInputRoomOver({ lineHeight: 22 }, true)).toBeNull();
  });
});

describe('japaneseFont', () => {
  it("gives text with kana Japanese's face", () => {
    expect(japaneseFont('食べる', undefined, 'system')).toEqual({ fontFamily: 'Hiragino Sans' });
    expect(japaneseFont('ラーメン, ramen', undefined, 'system')).toEqual({ fontFamily: 'Hiragino Sans' });
  });
  it('gives kanji alone the face only in Japanese, since it may be Chinese', () => {
    expect(japaneseFont('四時', 'ja-JP', 'system')).toEqual({ fontFamily: 'Hiragino Sans' });
    expect(japaneseFont('四時', 'ja', 'system')).toEqual({ fontFamily: 'Hiragino Sans' });
    expect(japaneseFont('四时', 'zh-CN', 'system')).toEqual({});
    expect(japaneseFont('四時', undefined, 'system')).toEqual({});
  });
  it('leaves Japanese to a chosen font that draws it, and gives it its face under one that has none', () => {
    expect(japaneseFont('食べる', 'ja-JP', 'yomogi')).toEqual({});
    expect(japaneseFont('食べる', 'ja-JP', 'zenMaru')).toEqual({});
    expect(japaneseFont('食べる', 'ja-JP', 'nunito')).toEqual({ fontFamily: 'Hiragino Sans' });
  });
  it('leaves other text alone', () => {
    expect(japaneseFont('theater company', 'ja-JP', 'system')).toEqual({});
    expect(japaneseFont('หนังสือ', undefined, 'system')).toEqual({});
  });
});

describe('romanLanguage', () => {
  it('tags a reading in kana with the language', () => {
    expect(romanLanguage('ふたり', 'ja-JP')).toBe('ja-JP');
    expect(romanLanguage('ひゃっぽん', 'ja-JP')).toBe('ja-JP');
  });

  it('leaves a romanization in Latin letters untagged, tone marks and long vowels included', () => {
    expect(romanLanguage('sǎam khon', 'th-TH')).toBeUndefined();
    expect(romanLanguage('obāsan', 'ja-JP')).toBeUndefined();
    expect(romanLanguage('dvá (2)', 'ru-RU')).toBeUndefined();
  });

  it('has nothing to tag without a language', () => {
    expect(romanLanguage('ふたり', undefined)).toBeUndefined();
  });
});

describe('Thai at the Thai text size', () => {
  it('cuts a sentence where Thai starts and stops, keeping a phrase whole', () => {
    expect(thaiParts('Say อยาก ได้: "I want".')).toEqual([{ text: 'Say ', thai: false }, { text: 'อยาก ได้', thai: true }, { text: ': "I want".', thai: false }]);
    expect(thaiParts('no Thai')).toEqual([{ text: 'no Thai', thai: false }]);
  });
  it('sizes only text with Thai', () => {
    expect(atThaiSize({ fontSize: 17 }, 'นอน', 'large').fontSize).toBe(22);
    expect(atThaiSize({ fontSize: 17 }, 'sleep', 'large').fontSize).toBe(17);
  });
});
