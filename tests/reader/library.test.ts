import { expect, test } from 'vitest';
import { batchTotals, itemState, minutesText, newWordsLine, prepareForLabel, prepareLabel, rowDetail, skippedNote } from '../../src/reader/library';

test('an item is idle until it is asked for, then preparing until it is ready', () => {
  expect(itemState({})).toBe('idle');
  expect(itemState({ textId: 4, preparing: true })).toBe('preparing');
  expect(itemState({ textId: 4, preparing: false })).toBe('ready');
});

test('a batch comes to its length and price', () => {
  const t = batchTotals([{ seconds: 600, cost_usd: 0.05 }, { seconds: 1560, cost_usd: 0.09 }]);
  expect(t.count).toBe(2);
  expect(t.seconds).toBe(2160);
  expect(t.costUsd).toBeCloseTo(0.14);
  expect(minutesText(2160)).toBe('36 min');
  expect(minutesText(10)).toBe('1 min');
  expect(prepareLabel(3)).toBe('Prepare 3');
});

test('a row joins what it knows and a batch says what was left out once', () => {
  expect(rowDetail({ length: '7:42', known: null, note: 'channel captions' })).toBe('7:42\nchannel captions');
  expect(skippedNote([])).toBeNull();
  expect(skippedNote([{ title: 'Vlog', why: 'It has no subtitles.' }])).toBe('Vlog was left out. It has no subtitles.');
  expect(skippedNote([{ title: 'A', why: 'x' }, { title: 'B', why: 'y' }])).toBe('2 were left out. A: x');
});

test('prices one video or episode on its button', () => {
  expect(prepareForLabel(0.42)).toBe('Prepare for $0.42');
  expect(prepareForLabel(1.005)).toBe('Prepare for $1.00');
  expect(prepareForLabel(0.001)).toBe('Prepare for less than a cent');
});

test('counts the new words', () => {
  expect(newWordsLine(0)).toBe('No new words');
  expect(newWordsLine(1)).toBe('1 new word');
  expect(newWordsLine(14)).toBe('14 new words');
});
