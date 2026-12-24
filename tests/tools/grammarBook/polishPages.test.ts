import { describe, expect, it } from 'vitest';
import { explanationBlocks } from '../../../src/core/grammar';
import { POLISH_BOOK } from '../../../src/tools/grammarBook/polish';
import { POLISH_PAGES } from '../../../src/tools/grammarBook/polishPages';
import { sayPolishDate } from '../../../src/tools/polish/date';
import { sayPolishTime } from '../../../src/tools/polish/time';
import { adjectiveTable, bookWords } from '../../../src/tools/grammarBook/yourWords';
import { DUZY } from './words';

const page = (id: string) => POLISH_PAGES.find((p) => p.id === id)!;
const tables = (id: string) => explanationBlocks(page(id).explanation).flatMap((b) => (b.kind === 'table' ? [b.table.rows.map((r) => r.map((c) => c.map((x) => x.text).join('')))] : []));

describe('the times the book gives', () => {
  it('are the ones Telling the time says', () => {
    for (const [time, said] of tables('pl.book.time')[0]) {
      const [hour, minute] = time.split(':').map(Number);
      const it = sayPolishTime({ hour, minute });
      expect([it.everyday.text, ...it.also.map((p) => p.text)], time).toContain(said);
    }
  });
});

describe('the dates the book gives', () => {
  it('are the ones Saying dates says', () => {
    const months: Record<string, number> = { May: 5, October: 10 };
    for (const [date, day, on] of tables('pl.book.dates')[0]) {
      const [month, n] = date.split(' ');
      const said = sayPolishDate({ year: 2026, month: months[month], day: Number(n) }, { weekday: false, year: false });
      expect([day, on], date).toEqual([said.everyday.text, said.also![0].text]);
    }
  });
});

describe('the adjective table', () => {
  it('has the endings the deck\'s own adjectives take', () => {
    const own = adjectiveTable(bookWords([DUZY], new Set(), 'pl')[0], POLISH_BOOK.cases)!;
    // duży takes nowy's endings after its ż, -y included.
    expect(tables('pl.book.adjectives')[0].map((row) => row.slice(1).map((f) => f.replace(/^now/, '')))).toEqual(own.map((r) => r.cells.map((c) => c.ending)));
  });
});

describe('the stress tables', () => {
  it('split each word into syllables that spell it, one of them marked', () => {
    for (const rows of tables('pl.book.stress')) for (const [word, split] of rows) expect(split.replace(/-/g, '')).toBe(word);
    for (const b of explanationBlocks(page('pl.book.stress').explanation)) {
      if (b.kind === 'table') for (const [, split] of b.table.rows) expect(split.filter((r) => r.language)).toHaveLength(1);
    }
  });
});
