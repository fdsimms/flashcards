import { describe, expect, it } from 'vitest';
import { linkOpensScreen } from '../../src/core/links';

describe('linkOpensScreen', () => {
  it('is true for a link that names a screen', () => {
    expect(linkOpensScreen('franki://wanikani')).toBe(true);
    expect(linkOpensScreen('/wanikani')).toBe(true);
    expect(linkOpensScreen('franki://read?language=de')).toBe(true);
  });

  it('is false for a link that only opens the app', () => {
    expect(linkOpensScreen('franki://')).toBe(false);
    expect(linkOpensScreen('/')).toBe(false);
    expect(linkOpensScreen('')).toBe(false);
    expect(linkOpensScreen('franki:///?x=1')).toBe(false);
  });
});
