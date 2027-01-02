import { expect, it } from 'vitest';
import type { Word } from '../../../src/reader/api';
import { fitLine, padWords } from '../../../src/reader/picture/padLine';

const word = (text: string, gloss: string | null, status: Word['status'] = 'known') => ({ text, gloss, status }) as Word;
const ROOM = { wide: 340, tall: 118, small: 13 };
const many = (n: number, gloss = 'to want') => Array.from({ length: n }, () => ({ text: 'ต้องการ', gloss }));

it('has a slip for each word, with its first meaning', () => {
  expect(padWords([word('เอา', 'to take; to want'), word(' ', null, null), word('มะนาว', 'lime (fruit), lemon'), word('พิม', 'Pim', 'name'), word('?', null, null), word('ใบ', '(for bags)')])).toEqual([
    { text: 'เอา', gloss: 'to take' }, { text: 'มะนาว', gloss: 'lime' }, { text: 'พิม', gloss: '' }, { text: 'ใบ', gloss: 'for bags' },
  ]);
});

it('is as big as it can be, and drops the meanings before it gets too small', () => {
  const short = fitLine(many(3), ROOM), longer = fitLine(many(6), ROOM), long = fitLine(many(12), ROOM);
  expect(short).toMatchObject({ glossed: true });
  expect(short.size).toBeGreaterThan(22);
  expect(longer.glossed).toBe(true);
  expect(longer.size).toBeLessThan(short.size);
  expect(long.glossed).toBe(false);
  expect(fitLine(many(60), ROOM).size).toBeGreaterThan(10);
});
