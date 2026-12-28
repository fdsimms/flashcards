import { describe, expect, it } from 'vitest';
import { tableKind } from '../../src/core/tableKind';

const word = { preview: false, skill: false, fresh: false };

describe('tableKind', () => {
  it('leaves a word review on the usual table', () => expect(tableKind(word)).toBeUndefined());
  it('tells a new card and a skill card apart', () => {
    expect(tableKind({ ...word, fresh: true })).toBe('new');
    expect(tableKind({ ...word, skill: true })).toBe('practice');
    expect(tableKind({ ...word, skill: true, fresh: true })).toBe('practice');
  });
  it('puts an answer that will not count first', () => expect(tableKind({ preview: true, skill: true, fresh: true })).toBe('preview'));
});
