import { expect, test } from 'vitest';
import type { Shelf } from '../../src/reader/api';
import { chipCovers, chipLanguages, chipWaits, inChip, shelfLanguagesToRead, shownChip, watchedLanguages } from '../../src/reader/listenLanguages';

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

const text = (extra: object) => ({ id: 1, ...extra }) as unknown as NonNullable<Shelf['own']>[number];
const shelf = (own: Shelf['own'], writing: Shelf['writing'] = []) => ({ own, writing });

test('a language with a video or an episode added gets a chip, while its page is on', () => {
  const video = text({ video: { id: 'x', channel: 'c' } });
  const episode = text({ podcast: { show: 's', artwork: '' } });
  const shelves = [
    { language: 'pl' as const, shelf: shelf([video]) },
    { language: 'de' as const, shelf: shelf([episode]) },
    { language: 'fr' as const, shelf: shelf([text({})]) },
    { language: 'ru' as const, shelf: shelf([], [{ topic: 't', reason: 'own', form: 'story', watch: 'video' }]) },
  ];
  expect(watchedLanguages(shelves, { videos: true, podcasts: true })).toEqual(['pl', 'de', 'ru']);
  expect(watchedLanguages(shelves, { videos: true, podcasts: false })).toEqual(['pl', 'ru']);
});

test('the shelves read besides the flags are those followed in and those with texts waiting', () => {
  const languages = [{ code: 'th' as const, ready: 0 }, { code: 'pl' as const, ready: 2 }, { code: 'es' as const, ready: 5 }];
  expect(shelfLanguagesToRead('es', ['fr', 'th'], languages)).toEqual(['th', 'fr', 'pl']);
  expect(shelfLanguagesToRead('es', [], [])).toEqual([]);
});

test('a page waits for the follows and the shelves its chip lists', () => {
  const state = { follows: true, toRead: ['fr', 'de'] as const, read: new Set(['es', 'fr'] as const) };
  expect(chipWaits('es', 'es', state)).toBe(false);
  expect(chipWaits('fr', 'es', state)).toBe(false);
  expect(chipWaits('de', 'es', state)).toBe(true);
  // All lists every one of them, so it waits for the last.
  expect(chipWaits('all', 'es', state)).toBe(true);
  expect(chipWaits('all', 'es', { ...state, toRead: ['fr'] })).toBe(false);
  // The flag's own shelf not read yet, and the follows not read yet.
  expect(chipWaits('es', 'es', { ...state, read: new Set() })).toBe(true);
  expect(chipWaits('es', 'es', { ...state, follows: false })).toBe(true);
  // A chip for a language with no shelf to read has only the follows to wait for.
  expect(chipWaits('pl', 'es', state)).toBe(false);
});
