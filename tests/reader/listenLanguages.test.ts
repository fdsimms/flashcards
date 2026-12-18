import { expect, test } from 'vitest';
import { chipCovers, chipLanguages, inChip, shownChip } from '../../src/reader/listenLanguages';

test("the chips are the flag's language and the ones something is followed in, in the menu's order", () => {
  expect(chipLanguages('es', ['th', 'fr', 'th'])).toEqual(['th', 'es', 'fr']);
  expect(chipLanguages('de', [])).toEqual(['de']);
});

test('the chip shown is the one picked while it is there, else the flag language', () => {
  const languages = ['th', 'es', 'fr'] as const;
  expect(shownChip(null, languages, 'es')).toBe('es');
  expect(shownChip('fr', languages, 'es')).toBe('fr');
  expect(shownChip('all', languages, 'es')).toBe('all');
  // A language no longer followed, and All with one language, fall back to the flag's.
  expect(shownChip('de', languages, 'es')).toBe('es');
  expect(shownChip('all', ['es'], 'es')).toBe('es');
});

test('a chip lists its own language, and All lists everything', () => {
  const list = [{ language: 'es', n: 1 }, { language: 'fr', n: 2 }, { language: 'es', n: 3 }];
  expect(inChip(list, 'es').map((x) => x.n)).toEqual([1, 3]);
  expect(inChip(list, 'all').map((x) => x.n)).toEqual([1, 2, 3]);
  expect(chipCovers('fr', ['es', 'fr'])).toEqual(['fr']);
  expect(chipCovers('all', ['es', 'fr'])).toEqual(['es', 'fr']);
});
