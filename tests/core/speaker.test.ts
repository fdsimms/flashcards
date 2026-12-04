import { describe, expect, it } from 'vitest';
import { parseSpeaker, SPEAKERS } from '../../src/core/speaker';

describe('parseSpeaker', () => {
  it('keeps either choice and reads anything else as not chosen', () => {
    expect(parseSpeaker('masculine')).toBe('masculine');
    expect(parseSpeaker('feminine')).toBe('feminine');
    for (const bad of [null, undefined, '', 'male', 'khrap', 1]) expect(parseSpeaker(bad)).toBeNull();
    expect(SPEAKERS.map((s) => s.value)).toEqual(['masculine', 'feminine']);
  });
});
