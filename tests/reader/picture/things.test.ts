import { describe, expect, it } from 'vitest';
import { canBe, isThing, namesOf, RELATIONS, THINGS, THING_IDS } from '../../../src/reader/picture/things';

describe('what can be in a picture', () => {
  it('has a name of its own for each', () => {
    const names = THING_IDS.flatMap(namesOf);
    expect(new Set(names).size).toBe(names.length);
    expect(names.every((n) => n === n.toLowerCase())).toBe(true);
  });

  it('puts small things on furniture, and never a person or a piece of furniture on anything', () => {
    expect(canBe('cat', 'under', 'table')).toBe(true);
    expect(canBe('shrimp', 'on', 'plate')).toBe(true);
    expect(canBe('man', 'on', 'table')).toBe(false);
    expect(canBe('table', 'on', 'bed')).toBe(false);
    expect(canBe('cat', 'in', 'table')).toBe(false);
    expect(canBe('cat', 'on', 'dog')).toBe(false);
  });

  it('never lets one thing be inside another that is inside it', () => {
    const inside = (a: typeof THING_IDS[number], b: typeof THING_IDS[number]) => RELATIONS.some((r) => canBe(a, r, b));
    for (const a of THING_IDS) {
      expect(inside(a, a)).toBe(false);
      for (const b of THING_IDS) if (inside(a, b)) expect(inside(b, a)).toBe(false);
    }
  });

  it('knows its own things from a name that only looks like one', () => {
    expect(isThing('cat')).toBe(true);
    expect(isThing('toString')).toBe(false);
    expect(isThing(3)).toBe(false);
  });

  it('has at least two looks for a thing that has any, so there is something to say', () => {
    for (const id of THING_IDS) expect(THINGS[id].states?.length ?? 2).toBeGreaterThan(1);
  });
});
