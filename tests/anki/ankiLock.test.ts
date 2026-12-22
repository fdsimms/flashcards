import { describe, expect, it } from 'vitest';
import { heldByAnother } from '../../src/anki/ankiLock';

describe('whether something else held the kept collection around a write', () => {
  it("doesn't count the write's own turn", () => {
    expect(heldByAnother({ runs: 3, held: false }, { runs: 4, held: false })).toBe(false);
  });

  it('counts one already holding it, and one that took it before the write', () => {
    expect(heldByAnother({ runs: 3, held: true }, { runs: 4, held: false })).toBe(true);
    expect(heldByAnother({ runs: 3, held: false }, { runs: 5, held: false })).toBe(true);
  });
});
