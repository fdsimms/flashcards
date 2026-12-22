import { expect, test } from 'vitest';
import { type Maintaining, NONE_MAINTAINED as none } from '../../src/core/maintaining';
import { clampRotateCount, dailyModeLabel, dailyModeOf, dailyTasksSummary } from '../../src/reader/dailyTasks';

const since = (...languages: string[]) => new Map(languages.map((l) => [l, '2026-12-22'])) as unknown as Maintaining;

test('a language nobody chose rotates, as the server reads it', () => {
  expect(dailyModeOf({}, 'de')).toBe('rotate');
  expect(dailyModeOf({ daily_tasks: { de: 'off' } }, 'de')).toBe('off');
  expect(dailyModeLabel('daily')).toBe('Every day');
});

test('Toki Pona has no daily task until one is chosen for it, as the server reads it', () => {
  expect(dailyModeOf({}, 'tok')).toBe('off');
  expect(dailyModeOf({ daily_tasks: { tok: 'daily' } }, 'tok')).toBe('daily');
  expect(dailyTasksSummary({ daily_tasks: { tok: 'daily' } }, none)).toBe('Toki Pona every day, 1 rotating a day');
});

test('the rotation count stays within the stepper', () => {
  expect(clampRotateCount(0)).toBe(1);
  expect(clampRotateCount(99)).toBe(10);
  expect(clampRotateCount(2.4)).toBe(2);
});

test('the summary names the Every day languages and says how many rotate a day', () => {
  const all = Object.fromEntries(['th', 'es', 'fr', 'de', 'el', 'en', 'ja', 'nb', 'pl', 'ru'].map((l) => [l, 'off']));
  expect(dailyTasksSummary({ daily_tasks: { ...all, th: 'daily' } }, none)).toBe('Thai every day');
  expect(dailyTasksSummary({ daily_tasks: { ...all, th: 'daily', de: 'rotate', pl: 'rotate' }, daily_rotate_count: 1 }, none)).toBe('Thai every day, 1 rotating a day');
  // More turns a day than languages that rotate is only as many as rotate.
  expect(dailyTasksSummary({ daily_tasks: { ...all, de: 'rotate' }, daily_rotate_count: 3 }, none)).toBe('1 rotating a day');
  expect(dailyTasksSummary({ daily_tasks: all }, none)).toBe('No daily tasks');
  // Every language rotates until chosen otherwise.
  expect(dailyTasksSummary({ daily_tasks: {} }, none)).toBe('1 rotating a day');
  // A server from before the setting says nothing.
  expect(dailyTasksSummary({}, none)).toBeNull();
  expect(dailyTasksSummary(null, none)).toBeNull();
});

test('a language being maintained is in neither count, as the server gives it no task', () => {
  const settings = { daily_tasks: { ...Object.fromEntries(['es', 'fr', 'el', 'en', 'ja', 'nb', 'ru'].map((l) => [l, 'off'])), th: 'daily', de: 'rotate', pl: 'rotate' }, daily_rotate_count: 2 } as const;
  expect(dailyTasksSummary(settings, none)).toBe('Thai every day, 2 rotating a day');
  expect(dailyTasksSummary(settings, since('pl'))).toBe('Thai every day, 1 rotating a day');
  expect(dailyTasksSummary(settings, since('pl', 'th', 'de'))).toBe('No daily tasks');
});
