import { describe, expect, it } from 'vitest';
import { PAGE_SCROLLED_SCRIPT, pageScrolled, scrolledUnderPill } from '../../src/core/underPill';

describe('the language pill over a scrolled card', () => {
  it('hides once the card has left its top, not while it rests or bounces there', () => {
    expect(scrolledUnderPill(-30)).toBe(false);
    expect(scrolledUnderPill(0)).toBe(false);
    expect(scrolledUnderPill(3)).toBe(false);
    expect(scrolledUnderPill(20)).toBe(true);
  });

  it('reads what a template page says of its scroll, and no other message', () => {
    expect(pageScrolled('{"pageScrolled":true}')).toBe(true);
    expect(pageScrolled('{"pageScrolled":false}')).toBe(false);
    expect(pageScrolled('{"wordGone":true}')).toBeUndefined();
    expect(pageScrolled('{"pageScrolled":')).toBeUndefined();
  });

  it('gives the page a script that parses', () => {
    expect(() => new Function(PAGE_SCROLLED_SCRIPT)).not.toThrow();
  });
});
