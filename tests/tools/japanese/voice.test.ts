import { describe, expect, it } from 'vitest';
import { sayJapaneseDate } from '../../../src/tools/japanese/date';
import { sayJapaneseMoney } from '../../../src/tools/japanese/money';
import { sayJapaneseNumber } from '../../../src/tools/japanese/number';
import { sayJapaneseTime } from '../../../src/tools/japanese/time';
import { JAPANESE_COUNTING } from '../../../src/tools/japanese/counting';
import { voiced } from '../../../src/tools/phrase';
import { sayTimeSentence } from '../../../src/tools/timeSentence';

describe('what the voice is given for a Japanese number', () => {
  it('is the kana the card shows', () => {
    const date = sayJapaneseDate({ year: 2026, month: 10, day: 27 }, { weekday: false, year: false });
    expect(voiced(date.everyday)).toBe('じゅうがつ にじゅうしちにち');
    expect(voiced(date.written)).toBe('じゅうがつ にじゅうしちにち');
    expect(voiced(sayJapaneseTime({ hour: 16, minute: 7 }).formal)).toBe('じゅうろくじ ななふん');
    expect(voiced(sayJapaneseMoney(40_000).written)).toBe('よんひゃくえん');
    expect(voiced(sayJapaneseNumber({ kind: 'year', n: 1987 }).everyday)).toBe('せんきゅうひゃくはちじゅうななねん');
    expect(voiced(JAPANESE_COUNTING.say(0, 3).everyday)).toBe('えんぴつがさんぼん');
  });

  it('keeps the words round a time in a sentence as written, so は is read right', () => {
    const s = sayTimeSentence('ja', { hour: 7, minute: 0 }, 'at')!;
    expect(voiced(s.everyday)).toBe('映画はしちじに始まります');
    expect(s.everyday.text).toBe('映画は七時に始まります');
  });

  it('leaves another language as written', () => {
    const s = sayTimeSentence('de', { hour: 7, minute: 0 }, 'is')!;
    expect(voiced(s.everyday)).toBe(s.everyday.text);
  });
});
