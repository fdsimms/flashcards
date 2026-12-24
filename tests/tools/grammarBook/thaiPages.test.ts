import { describe, expect, it } from 'vitest';
import { explanationBlocks } from '../../../src/core/grammar';
import { THAI_PAGES } from '../../../src/tools/grammarBook/thaiPages';
import { buddhistYear, MONTHS, sayThaiDate, WEEKDAYS } from '../../../src/tools/thai/date';
import { classMembers, CONSONANTS, VOWELS } from '../../../src/tools/thai/letters';
import { thaiNumber } from '../../../src/tools/thai/numbers';
import { effectiveClass, SYLLABLES, toneOf, type Tone, type ToneClass } from '../../../src/tools/thai/script';
import { sayThaiTime } from '../../../src/tools/thai/time';

const page = (id: string) => THAI_PAGES.find((p) => p.id === id)!;
/** A page's tables: each its rows of cells as plain text. */
const tables = (id: string) => explanationBlocks(page(id).explanation).flatMap((b) => (b.kind === 'table' ? [b.table.rows.map((r) => r.map((c) => c.map((x) => x.text).join('')))] : []));
const text = (id: string) => page(id).explanation.replace(/\*\*/g, '');
const CLASS: Record<string, ToneClass> = { Middle: 'mid', High: 'high', Low: 'low' };
const thai = (n: number) => thaiNumber(n).map((w) => w[0]).join('');

describe('the writing', () => {
  // A mark with no letter or dash before it, or in bold apart from its letter, can be drawn away from it.
  it('has every mark on a letter or a dash, in one run with it', () => {
    for (const p of THAI_PAGES) expect(p.explanation.match(/(?:^|[^\u0e01-\u0e4e-])[\u0e31\u0e33-\u0e3a\u0e47-\u0e4e]/u)?.[0], p.id).toBeUndefined();
  });
});

describe('the consonants', () => {
  const [classes, marks, , ] = tables('th.book.consonants');
  const ends = tables('th.book.consonants').at(-1)!;

  it('are in the class Reading the script gives them, all but ten of them listed', () => {
    const listed = classes.flatMap(([name, letters]) => letters.split(' ').map((l) => [l, CLASS[name]]));
    for (const [letter, cls] of listed) expect(classMembers(cls as ToneClass), letter).toContain(letter);
    expect(new Set(listed.map(([l]) => l)).size).toBe(listed.length);
    expect(CONSONANTS.length - listed.length).toBe(10);
  });
  it('end a syllable with the sound the script tool gives them', () => {
    for (const [sound, letters, example] of ends) {
      for (const l of letters.split(' ')) expect(CONSONANTS.find((c) => c.letter === l)?.final, l).toBe(sound);
      expect(letters.split(' '), example).toContain([...example].filter((ch) => CONSONANTS.some((c) => c.letter === ch)).at(-1));
    }
    // Every letter of the everyday ones that ends a syllable differently from how it starts one is there.
    const everyday = classes.flatMap(([, letters]) => letters.split(' '));
    const changes = CONSONANTS.filter((c) => everyday.includes(c.letter) && c.final && ['k', 't', 'p', 'n'].includes(c.final)).map((c) => c.letter);
    expect(ends.flatMap(([, letters]) => letters.split(' ')).sort()).toEqual(changes.sort());
  });
  it('take the tones the marks table says', () => {
    for (const [, ...cells] of marks) {
      for (const cell of cells) {
        const [, word, tone] = cell.match(/^(\S+) \((\w+)\)$/)!;
        expect(toneOf(SYLLABLES.find((s) => s.text === word)!), word).toBe(tone);
      }
    }
  });
});

describe('the tones', () => {
  const [withMark, without, worked] = tables('th.book.tones');
  const any = SYLLABLES[0];

  it('of each class and mark are the ones the script tool works out', () => {
    for (const [name, ek, tho] of withMark) {
      expect([ek, tho], name).toEqual((['ek', 'tho'] as const).map((mark) => toneOf({ ...any, cls: CLASS[name], mark })));
    }
    for (const [name, live, short, long] of without) {
      const cls = CLASS[name];
      expect([live, short, long], name).toEqual([
        toneOf({ ...any, cls, mark: 'none', live: true }), toneOf({ ...any, cls, mark: 'none', live: false, long: false }), toneOf({ ...any, cls, mark: 'none', live: false, long: true }),
      ]);
    }
    expect((['tri', 'chattawa'] as const).map((mark): Tone => toneOf({ ...any, cls: 'mid', mark }))).toEqual(['high', 'rising']);
  });
  it('are worked out right for each word shown', () => {
    for (const [word, cls, , tone] of worked) {
      const s = SYLLABLES.find((x) => x.text === word)!;
      expect(tone, word).toBe(toneOf(s));
      if (!s.leadingH) expect(cls, word).toBe({ mid: 'middle', high: 'high', low: 'low' }[effectiveClass(s)]);
    }
  });
});

describe('the vowels', () => {
  it('are paired short and long, each long one described as the script tool describes it', () => {
    for (const [short, long, like] of tables('th.book.vowels')[1]) {
      expect(VOWELS.find((v) => v.shown === short)?.long, short).toBe(false);
      const v = VOWELS.find((x) => x.shown === long);
      expect(v?.long, long).toBe(true);
      if (v?.hint) expect(like, long).toBe(v.hint);
    }
  });
});

describe('the numbers', () => {
  it('are the ones the Numbers tool says', () => {
    for (const rows of tables('th.book.numbers')) {
      for (const [n, said, roman] of rows) {
        const value = Number(n.replace(/,/g, ''));
        expect(said, n).toBe(thai(value));
        if (roman) expect(roman, n).toBe(thaiNumber(value).map((w) => w[1]).join('-'));
      }
    }
    for (const n of [20000, 2500]) expect(text('th.book.numbers')).toContain(thai(n));
  });
});

describe('the times', () => {
  const at = (time: string) => {
    const [, h, m, half] = time.match(/^(\d+):(\d+) ([AP])M$/)!;
    const said = sayThaiTime({ hour: (Number(h) % 12) + (half === 'P' ? 12 : 0), minute: Number(m) });
    return [said.everyday.text, ...said.also.map((p) => p.text)];
  };
  it('are ones Telling the time says', () => {
    const [clock, past] = tables('th.book.time');
    for (const [, said, time] of clock) expect(at(time)[0], time).toBe(said);
    for (const [time, said] of past) expect(at(time), time).toContain(said);
    expect(at('4:00 PM')).toContain('สี่โมงเย็น');
    expect(sayThaiTime({ hour: 19, minute: 0 }).formal!.text).toBe('สิบเก้านาฬิกา');
  });
});

describe('the dates', () => {
  const [days, months] = tables('th.book.dates');
  it('name the days and months as Saying dates does', () => {
    // The book's week starts on Monday, the tool's on Sunday.
    expect(days.map(([, th, roman]) => [th, roman])).toEqual([...WEEKDAYS.slice(1), WEEKDAYS[0]].map(([[th, roman]]) => [`วัน${th}`, `wan ${roman}`]));
    expect(months.map(([, th]) => th)).toEqual(MONTHS.map(([[th]]) => th));
  });
  it('give each month its length by its ending', () => {
    months.forEach(([name, th], i) => {
      const length = new Date(2026, i + 1, 0).getDate();
      expect(th.endsWith('คม'), name).toBe(length === 31);
      expect(th.endsWith('ยน'), name).toBe(length === 30);
    });
  });
  it('write a whole date as it is said, in the Thai year', () => {
    const written = sayThaiDate({ year: 2026, month: 11, day: 12 }, { weekday: true, year: true }).written!.text;
    expect(text('th.book.dates')).toContain(written.replace('พ.ศ. ', ''));
    expect(buddhistYear(2026)).toBe(2569);
  });
});
