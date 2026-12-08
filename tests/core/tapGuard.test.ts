import { describe, expect, it } from 'vitest';
import { tapGuard } from '../../src/core/tapGuard';

describe('tapGuard', () => {
  it('lets the first tap through and drops one right after', () => {
    let t = 5000;
    const ok = tapGuard(1000, () => t);
    expect(ok()).toBe(true);
    t += 200;
    expect(ok()).toBe(false);
  });

  it('lets a tap through again once the window has passed', () => {
    let t = 5000;
    const ok = tapGuard(1000, () => t);
    ok();
    t += 1000;
    expect(ok()).toBe(true);
  });

  it('does not extend the window with a dropped tap', () => {
    let t = 5000;
    const ok = tapGuard(1000, () => t);
    ok();
    t += 900;
    ok();
    t += 200;
    expect(ok()).toBe(true);
  });
});

describe('tapGuard.release', () => {
  it('lets a tap through at once after the thing it guarded has closed', () => {
    let t = 5000;
    const ok = tapGuard(1000, () => t);
    ok();
    t += 200;
    ok.release();
    expect(ok()).toBe(true);
  });
});
