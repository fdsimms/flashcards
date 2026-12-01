import { describe, expect, it } from 'vitest';
import { aspectOfTags, otherAspect } from '../../src/core/aspectTags';

describe('aspectOfTags', () => {
  it('reads the one aspect the tags name, in any case', () => {
    expect(aspectOfTags(['perfective'])).toBe('perfective');
    expect(aspectOfTags(['verbs', 'Imperfective'])).toBe('imperfective');
  });

  it('is undefined for neither or both', () => {
    expect(aspectOfTags(['verbs'])).toBeUndefined();
    expect(aspectOfTags(['perfective', 'imperfective'])).toBeUndefined();
  });
});

describe('otherAspect', () => {
  it('is the partner verb\'s aspect', () => {
    expect(otherAspect('perfective')).toBe('imperfective');
    expect(otherAspect('imperfective')).toBe('perfective');
  });
});
