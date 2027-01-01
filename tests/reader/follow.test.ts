import { expect, test } from 'vitest';
import { heldRow, lineSide, scrollsOn, scrollTarget } from '../../src/reader/follow';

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

test('the lines scroll on to the next one only while the last was on screen and nothing is moving them', () => {
  expect(scrollsOn(false, null)).toBe(true);
  // Scrolled away from it, either way: they stay.
  expect(scrollsOn(false, 'above')).toBe(false);
  expect(scrollsOn(false, 'below')).toBe(false);
  // Under a finger, they aren't taken from it.
  expect(scrollsOn(true, null)).toBe(false);
});

const rows = [0, 200, 400, 600, 800, 1000].map((y) => ({ y, height: 200 }));

test('the current line is held still while any of it is on screen', () => {
  expect(heldRow(rows, 3, 400, height)).toBe(3);
  // Only its last words, then only its first.
  expect(heldRow(rows, 2, 590, height)).toBe(2);
  expect(heldRow(rows, 4, 310, height)).toBe(4);
});

test('scrolled away from the current line, the first line on screen is held', () => {
  expect(heldRow(rows, 5, 250, height)).toBe(1);
  expect(heldRow(rows, 0, 200, height)).toBe(1);
  expect(heldRow(rows, -1, 0, height)).toBe(0);
});

test('with the end of the text on screen and every line above it, the last line is held', () => {
  expect(heldRow(rows, 2, 1300, height)).toBe(5);
});

test('a line that is not drawn is never held', () => {
  expect(heldRow([rows[0], undefined, undefined, rows[3]], 2, 350, height)).toBe(3);
  expect(heldRow([], 0, 0, height)).toBe(-1);
  expect(heldRow([undefined], 0, 0, height)).toBe(-1);
});
