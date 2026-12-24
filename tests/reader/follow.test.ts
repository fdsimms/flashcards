import { expect, test } from 'vitest';
import { lineSide, scrollTarget } from '../../src/reader/follow';

const height = 500;

test('a line already in view needs no scroll', () => {
  expect(scrollTarget({ y: 300, height: 80 }, 200, height)).toBeNull();
});

test('a line below the view scrolls up to just above it', () => {
  expect(scrollTarget({ y: 900, height: 80 }, 200, height)).toBe(884);
});

test('a line above the view, or cut off at the bottom, scrolls too', () => {
  expect(scrollTarget({ y: 100, height: 80 }, 200, height)).toBe(84);
  expect(scrollTarget({ y: 650, height: 80 }, 200, height)).toBe(634);
});

test('never scrolls past the top', () => {
  expect(scrollTarget({ y: 4, height: 80 }, 50, height)).toBe(0);
});

test('lineSide says which way the line lies, and null when it is in view', () => {
  expect(lineSide({ y: 300, height: 80 }, 200, height)).toBeNull();
  expect(lineSide({ y: 100, height: 80 }, 200, height)).toBe('above');
  expect(lineSide({ y: 900, height: 80 }, 200, height)).toBe('below');
  // Cut off at the bottom edge is still below.
  expect(lineSide({ y: 650, height: 80 }, 200, height)).toBe('below');
});
