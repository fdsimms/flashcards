import { describe, expect, it } from 'vitest';
import { explanationBlocks } from '../../../src/core/grammar';
import { RUSSIAN_BOOK } from '../../../src/tools/grammarBook/russian';
import { RUSSIAN_PAGES } from '../../../src/tools/grammarBook/russianPages';
import { adjectiveTable, bookWords } from '../../../src/tools/grammarBook/yourWords';
import { HEARING } from '../../../src/tools/hearing';
import { sayRussianDate } from '../../../src/tools/russian/date';
import { unstressed } from '../../../src/tools/russian/stress';
import { sayRussianTime } from '../../../src/tools/russian/time';
import { NOVYJ } from './ruWords';

const page = (id: string) => RUSSIAN_PAGES.find((p) => p.id === id)!;
const tables = (id: string) => explanationBlocks(page(id).explanation).flatMap((b) => (b.kind === 'table' ? [b.table.rows.map((r) => r.map((c) => unstressed(c.map((x) => x.text).join(''))))] : []));

describe('the times the book gives', () => {
  it('are the ones Telling the time says', () => {
    for (const [time, said] of tables('ru.book.time')[0]) {
      const [hour, minute] = time.split(':').map(Number);
      const it = sayRussianTime({ hour, minute });
      expect([it.everyday.text, ...it.also.map((p) => p.text)], time).toContain(said);
    }
  });
});

describe('the dates the book gives', () => {
  it('are the ones Saying dates says', () => {
    const months: Record<string, number> = { May: 5, October: 10 };
    for (const [date, day, on] of tables('ru.book.dates')[0]) {
      const [month, n] = date.split(' ');
      const said = sayRussianDate({ year: 2026, month: months[month], day: Number(n) }, { weekday: false, year: false });
      expect([day, on], date).toEqual([said.everyday.text, said.also![0].text]);
    }
  });
});

describe('the adjective table', () => {
  it('is the deck\'s own новый', () => {
    const own = adjectiveTable(bookWords([NOVYJ], new Set(), 'ru')[0], RUSSIAN_BOOK.cases)!;
    expect(tables('ru.book.adjectives')[0].map((row) => row.slice(1))).toEqual(own.map((r) => r.cells.map((c) => c.stem + c.ending)));
    expect(tables('ru.book.adjectives')[0].map((row) => row[0].toLowerCase())).toEqual(own.map((r) => r.case));
  });
});

describe('the verb in -ся', () => {
  it('has -сь after a vowel and -ся after a consonant', () => {
    for (const [who, form] of tables('ru.book.sya')[0]) expect(form, who).toMatch(/([аеёиоуыэюя]сь|[^аеёиоуыэюя]ся)$/);
  });
});

it('practices the stress in Hearing sounds\' own group', () => {
  expect(HEARING.ru!.groups.map((g) => g.id)).toContain(page('ru.book.stress').practice!.params!.group);
});
