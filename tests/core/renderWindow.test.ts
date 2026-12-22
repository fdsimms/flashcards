import { describe, expect, it } from 'vitest';
import { firstRows, nearEnd } from '../../src/core/renderWindow';

describe('nearEnd', () => {
  it('is true within a screen of the end', () => {
    expect(nearEnd(0, 800, 5000)).toBe(false);
    expect(nearEnd(3400, 800, 5000)).toBe(true);
  });

  it('is false before the list is measured', () => {
    expect(nearEnd(0, 0, 0)).toBe(false);
  });
});

describe('firstRows', () => {
  it('fills the limit from the first run, then the rest', () => {
    expect(firstRows([1, 2], [3, 4, 5], 3)).toEqual([[1, 2], [3]]);
    expect(firstRows([1, 2, 3], [4], 2)).toEqual([[1, 2], []]);
    expect(firstRows([], [1], 30)).toEqual([[], [1]]);
  });
});
