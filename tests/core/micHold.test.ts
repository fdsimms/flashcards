import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMicHold, MIC_CLOSE_MS } from '../../src/core/micHold';

describe('the microphone before a sound', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('has nothing to wait for with no microphone open', async () => {
    expect(await createMicHold().release()).toBe(false);
  });

  it('closes it and waits for the session to be back', async () => {
    const hold = createMicHold();
    const close = vi.fn();
    const closed = hold.opened(close);
    let released: boolean | undefined;
    const release = hold.release().then((r) => { released = r; });
    expect(close).toHaveBeenCalledOnce();
    await Promise.resolve();
    expect(released).toBeUndefined();
    closed();
    await release;
    expect(released).toBe(true);
    expect(await hold.release()).toBe(false);
  });

  it('goes on when the microphone never reports closing', async () => {
    vi.useFakeTimers();
    const hold = createMicHold();
    hold.opened(() => undefined);
    const release = hold.release();
    await vi.advanceTimersByTimeAsync(MIC_CLOSE_MS);
    expect(await release).toBe(true);
  });

  it('tells listeners before closing, and with nothing open', async () => {
    const hold = createMicHold();
    const order: string[] = [];
    const off = hold.subscribe(() => order.push('told'));
    await hold.release();
    const closed = hold.opened(() => { order.push('closed'); closed(); });
    await hold.release();
    off();
    await hold.release();
    expect(order).toEqual(['told', 'told', 'closed']);
  });

  it('keeps the newer microphone when an older one reports late', async () => {
    const hold = createMicHold();
    const first = hold.opened(() => undefined);
    const close = vi.fn();
    const second = hold.opened(close);
    first();
    const release = hold.release();
    expect(close).toHaveBeenCalledOnce();
    second();
    expect(await release).toBe(true);
  });
});
