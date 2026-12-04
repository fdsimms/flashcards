import { describe, expect, it } from 'vitest';
import { changeCounter, recountAfterSync } from '../../src/core/collectionChanged';

describe('the count of collection changes', () => {
  it('goes up by one a change and tells whoever is listening', () => {
    const c = changeCounter();
    let told = 0;
    const stop = c.subscribe(() => { told++; });
    expect(c.get()).toBe(0);
    c.bump();
    c.bump();
    expect(c.get()).toBe(2);
    expect(told).toBe(2);
    stop();
    c.bump();
    expect(told).toBe(2);
    expect(c.get()).toBe(3);
  });
});

describe('recountAfterSync', () => {
  const closed = 1_000;
  it('counts again after a sync that received changes, whenever the list was counted', () => {
    expect(recountAfterSync({ received: true, recountUnlessSince: closed }, closed + 50)).toBe(true);
  });
  it('leaves a count begun since the review closed when nothing came from the server', () => {
    expect(recountAfterSync({ received: false, recountUnlessSince: closed }, closed + 50)).toBe(false);
    expect(recountAfterSync({ received: false, recountUnlessSince: closed }, closed)).toBe(false);
  });
  it('counts again when the latest count began before the review closed, or there was none', () => {
    expect(recountAfterSync({ received: false, recountUnlessSince: closed }, closed - 1)).toBe(true);
    expect(recountAfterSync({ received: false, recountUnlessSince: closed }, undefined)).toBe(true);
  });
  it('always counts after a sync that follows no review: a new study day may have begun', () => {
    expect(recountAfterSync({ received: false }, Date.now())).toBe(true);
  });
});
