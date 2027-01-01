import { describe, expect, it } from 'vitest';
import { pageFits, pageHeight } from '../../src/core/pageFit';

describe('pageFits', () => {
  it('is true for the box’s height, give or take rounding', () => {
    expect(pageFits(500, 500.33)).toBe(true);
  });
  it('is false for a page laid out in a shorter or taller box, or not heard from', () => {
    expect(pageFits(460, 500)).toBe(false);
    expect(pageFits(540, 500)).toBe(false);
    expect(pageFits(undefined, 500)).toBe(false);
  });
});

describe('pageHeight', () => {
  it('reads the page’s message and nothing else', () => {
    expect(pageHeight('{"pageHeight":512}')).toBe(512);
    expect(pageHeight('{"pageScrolled":true}')).toBeUndefined();
    expect(pageHeight('{"pageHeight":')).toBeUndefined();
  });
});
