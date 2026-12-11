import { describe, expect, it } from 'vitest';
import { parseWatchedMarks, WATCHED_KEPT, withWatchedMark } from '../../src/reader/videoMarks';

describe('videos marked watched by hand', () => {
  it('marks once and unmarks', () => {
    let marks = withWatchedMark([], 'a', true);
    marks = withWatchedMark(marks, 'b', true);
    marks = withWatchedMark(marks, 'a', true);
    expect(marks).toEqual(['b', 'a']);
    expect(withWatchedMark(marks, 'b', false)).toEqual(['a']);
  });

  it('drops the oldest marks past the limit', () => {
    const many = Array.from({ length: WATCHED_KEPT }, (_, i) => `v${i}`);
    const next = withWatchedMark(many, 'new', true);
    expect(next).toHaveLength(WATCHED_KEPT);
    expect(next[0]).toBe('v1');
    expect(next.at(-1)).toBe('new');
  });

  it('reads leniently', () => {
    expect(parseWatchedMarks(null)).toEqual([]);
    expect(parseWatchedMarks(['a', 3, '', 'a', 'b'])).toEqual(['a', 'b']);
  });
});
