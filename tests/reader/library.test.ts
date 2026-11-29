import { expect, test } from 'vitest';
import { batchTotals, canPick, itemState, MAX_BATCH, minutesText, prepareLabel, rowDetail, skippedNote, toggled } from '../../src/reader/library';

test('an item is idle until it is asked for, then preparing until it is ready', () => {
  expect(itemState({})).toBe('idle');
  expect(itemState({ textId: 4, preparing: true })).toBe('preparing');
  expect(itemState({ textId: 4, preparing: false })).toBe('ready');
});

test('only an idle item can be picked, and a batch has a limit that unpicking lifts', () => {
  const full = new Set(Array.from({ length: MAX_BATCH }, (_, i) => `k${i}`));
  expect(canPick('ready', new Set(), 'a')).toBe(false);
  expect(canPick('idle', new Set(), 'a')).toBe(true);
  expect(canPick('idle', full, 'new')).toBe(false);
  expect(canPick('idle', full, 'k3')).toBe(true);
  expect([...toggled(new Set(['a']), 'b')]).toEqual(['a', 'b']);
  expect([...toggled(new Set(['a', 'b']), 'a')]).toEqual(['b']);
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
  expect(rowDetail({ length: '7:42', known: null, note: 'channel captions' })).toBe('7:42 · channel captions');
  expect(skippedNote([])).toBeNull();
  expect(skippedNote([{ title: 'Vlog', why: 'It has no subtitles.' }])).toBe('Vlog was left out. It has no subtitles.');
  expect(skippedNote([{ title: 'A', why: 'x' }, { title: 'B', why: 'y' }])).toBe('2 were left out. A: x');
});
