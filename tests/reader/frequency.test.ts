import { expect, test } from 'vitest';
import { isSoundGloss, rankFrequency, wordFrequency } from '../../src/reader/frequency';

test('a suggested word, which is never a name, is banded by its rank alone', () => {
  expect(rankFrequency(2410)).toMatchObject({ band: 'Common', bars: 3, place: '#2,410' });
  expect(rankFrequency(null)).toMatchObject({ band: 'Rare', bars: 1 });
  expect(rankFrequency(2410)).toEqual(wordFrequency({ status: 'unknown', rank: 2410 }));
});

test('a word is banded by its place in the list, with the place shown', () => {
  expect(wordFrequency({ status: 'known', rank: 1 })).toMatchObject({ band: 'Very common', bars: 4, place: '#1' });
  expect(wordFrequency({ status: 'known', rank: 1000 })).toMatchObject({ band: 'Very common', bars: 4 });
  expect(wordFrequency({ status: 'known', rank: 1001 })).toMatchObject({ band: 'Common', bars: 3 });
  expect(wordFrequency({ status: 'unknown', rank: 6412 })).toMatchObject({ band: 'Uncommon', bars: 2, place: '#6,412' });
  expect(wordFrequency({ status: 'unknown', rank: 10000 })).toMatchObject({ band: 'Uncommon', bars: 2 });
});

test('a word past the end of the list is rare, and says where the list ends', () => {
  expect(wordFrequency({ status: 'unknown', rank: null })).toMatchObject({ band: 'Rare', bars: 1, place: 'Beyond the top 10,000' });
});

test('a name, punctuation or a server without ranks shows nothing', () => {
  expect(wordFrequency({ status: 'name', rank: 50 })).toBeNull();
  expect(wordFrequency({ status: null, rank: null })).toBeNull();
  expect(wordFrequency({ status: 'unknown' })).toBeNull();
});

test('a screen reader hears the band and the place in words', () => {
  expect(wordFrequency({ status: 'known', rank: 6412 })?.spoken).toBe('Uncommon. Number 6,412 among the most common words');
  expect(wordFrequency({ status: 'unknown', rank: null })?.spoken).toBe('Rare. Beyond the top 10,000 most common words');
});

test('a sound shows no rating, because its spelling is counted inside other words', () => {
  expect(wordFrequency({ status: 'unknown', rank: 858, gloss: 'bonk sound' })).toBeNull();
  expect(wordFrequency({ status: 'unknown', rank: 858, gloss: 'the sound of a thud' })).toBeNull();
  expect(wordFrequency({ status: 'unknown', rank: 858, gloss: 'to knock; knocking noise' })).toBeNull();
  expect(wordFrequency({ status: 'known', rank: 858, gloss: 'by' })).toMatchObject({ band: 'Very common' });
  expect(wordFrequency({ status: 'known', rank: 858, gloss: null })).toMatchObject({ band: 'Very common' });
});

test('only a gloss that names a sound counts as one', () => {
  expect(isSoundGloss('safe and sound')).toBe(false);
  expect(isSoundGloss('sound; healthy')).toBe(false);
  expect(isSoundGloss('to sound out a word')).toBe(false);
  expect(isSoundGloss('onomatopoeia for knocking')).toBe(true);
  expect(isSoundGloss(undefined)).toBe(false);
});
