import { describe, expect, it } from 'vitest';
import { classSpansBetween, thaiClassSpans, thaiToneSpans } from '../../src/core/thaiClass';

/** The spans as text: a colored piece in brackets with its class's first letter (m, h, l). */
const shown = (entry: string, roman: string) => thaiClassSpans(entry, roman)?.map((s) => (s.cls ? `[${s.text}:${s.cls[0]}]` : s.text)).join('');

describe('thaiClassSpans', () => {
  it('colors the consonant that starts each syllable by its class', () => {
    expect(shown('เด็กผู้หญิง', 'dèk-phûu-yǐng')).toBe('เ[ด:m]็ก[ผ:h]ู้[หญ:h]ิง');
    expect(shown('ยินดีที่ได้รู้จัก', 'yin-dii thîi dâai rúu-jàk')).toBe('[ย:l]ิน[ด:m]ี[ท:l]ี่ไ[ด:m]้[ร:l]ู้[จ:m]ัก');
    expect(shown('ราคา', 'raa-khaa')).toBe('[ร:l]า[ค:l]า');
  });

  it('colors a leading ห or อ with the consonant it leads, in the class it gives', () => {
    expect(shown('หนึ่ง', 'nùeng')).toBe('[หน:h]ึ่ง');
    expect(shown('ไหน', 'nǎi')).toBe('ไ[หน:h]');
    expect(shown('เท่าไหร่', 'thâo-rài')).toBe('เ[ท:l]่าไ[หร:h]่');
  });

  it("gives a low consonant led by the syllable before it that syllable's class, only when its own doesn't fit", () => {
    expect(shown('ขนม', 'khà-nǒm')).toBe('[ขน:h]ม');
    expect(shown('ขนาด', 'khà-nàat')).toBe('[ขน:h]าด');
    expect(shown('สวัสดี', 'sà-wàt-dii')).toBe('[สว:h]ัส[ด:m]ี');
    // ม keeps its own class here: mee is mid either way.
    expect(shown('อเมริกา', 'à-mee-rí-gaa')).toBe('[อ:m]เ[มร:l]ิ[ก:m]า');
    expect(shown('ขโมย', 'khà-mooi')).toBe('[ข:h]โ[ม:l]ย');
  });

  it('reads clusters, vowels spelled with consonants, and silent letters', () => {
    expect(shown('ครับ', 'khráp')).toBe('[ค:l]รับ');
    expect(shown('ประเทศ', 'bprà-thêet')).toBe('[ป:m]ระเ[ท:l]ศ');
    expect(shown('เรียน', 'rian')).toBe('เ[ร:l]ียน');
    expect(shown('ตั๋ว', 'dtǔa')).toBe('[ต:m]ั๋ว');
    expect(shown('ชื่อ', 'chûue')).toBe('[ช:l]ื่อ');
    expect(shown('พิมพ์', 'phim')).toBe('[พ:l]ิมพ์');
    expect(shown('อาทิตย์', 'aa-thít')).toBe('[อ:m]า[ท:l]ิตย์');
    expect(shown('ร้านขายยา', 'ráan-khǎai-yaa')).toBe('[ร:l]้าน[ข:h]าย[ย:l]า');
  });

  it('checks each syllable starts with the sound its romanization does, so a split that only matches the tones is refused', () => {
    expect(shown('โรงพยาบาล', 'roong-phá-yaa-baan')).toBe('โ[ร:l]ง[พย:l]า[บ:m]าล');
    expect(shown('กลางวัน', 'glaang-wan')).toBe('[ก:m]ลาง[ว:l]ัน');
  });

  it('joins back into exactly the entry', () => {
    const entry = 'คนแปลกหน้า';
    expect(thaiClassSpans(entry, 'khon-bplàaek-nâa')?.map((s) => s.text).join('')).toBe(entry);
  });

  it("leaves a word plain when its letters don't give its romanization's tones", () => {
    // A loanword said against its spelling, a letter said twice, ก็ (spelled short, said falling).
    expect(thaiClassSpans('ดอลลาร์', 'daawn-lâa')).toBeUndefined();
    expect(thaiClassSpans('ผลไม้', 'phǒn-lá-máai')).toBeUndefined();
    expect(thaiClassSpans('ก็ได้', 'gâaw dâai')).toBeUndefined();
    // A romanization with the wrong count of syllables.
    expect(thaiClassSpans('ผู้หญิง', 'phûu')).toBeUndefined();
  });

  it('leaves a word plain when it or its romanization holds anything but syllables', () => {
    expect(thaiClassSpans('น่า-', 'nâa-')).toBeUndefined();
    expect(thaiClassSpans('ไป ๆ', 'bpai bpai')).toBeUndefined();
    expect(thaiClassSpans('ไป', 'bpai / pai')).toBeUndefined();
    expect(thaiClassSpans('ไป', '')).toBeUndefined();
    expect(thaiClassSpans('go', 'go')).toBeUndefined();
  });
});

describe('classSpansBetween', () => {
  it("gives each piece of a word drawn in parts its own share of the word's colors", () => {
    const spans = thaiClassSpans('เด็กผู้หญิง', 'dèk-phûu-yǐng')!;
    expect(classSpansBetween(spans, 0, 4)).toEqual([{ text: 'เ' }, { text: 'ด', cls: 'mid' }, { text: '็ก' }]);
    expect(classSpansBetween(spans, 4, 11)).toEqual([{ text: 'ผ', cls: 'high' }, { text: 'ู้' }, { text: 'หญ', cls: 'high' }, { text: 'ิง' }]);
    // A cut inside a colored run keeps both halves colored.
    expect(classSpansBetween(spans, 7, 8)).toEqual([{ text: 'ห', cls: 'high' }]);
  });
});

describe('thaiToneSpans', () => {
  it('cuts a word into its syllables, each with its tone', () => {
    expect(thaiToneSpans('เด็กผู้หญิง', 'dèk-phûu-yǐng')).toEqual([{ text: 'เด็ก', tone: 'low' }, { text: 'ผู้', tone: 'falling' }, { text: 'หญิง', tone: 'rising' }]);
    expect(thaiToneSpans('ก๋วยเตี๋ยว', 'gǔai-dtǐao')?.map((s) => s.text)).toEqual(['ก๋วย', 'เตี๋ยว']);
  });

  it('gives nothing for a word it can’t read with certainty', () => {
    expect(thaiToneSpans('ดอลลาร์', 'daawn-lâa')).toBeUndefined();
  });
});
