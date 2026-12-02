import { describe, expect, it, vi } from 'vitest';
import { createLaunchGate, type Defer } from '../../src/core/launchSplash';

/** Deferred tasks wait for `run`, which runs those whose delay passes `only`. */
function manualDefer() {
  let queue: { task: () => void; delayMs: number; cancelled: boolean }[] = [];
  const defer: Defer = (task, delayMs) => {
    const entry = { task, delayMs, cancelled: false };
    queue.push(entry);
    return () => { entry.cancelled = true; };
  };
  const run = (only: (delayMs: number) => boolean = () => true) => {
    const now = queue;
    queue = [];
    for (const entry of now) {
      if (!only(entry.delayMs)) { queue.push(entry); continue; }
      if (!entry.cancelled) entry.task();
    }
  };
  return { defer, run };
}

const frames = (ms: number) => ms === 0;

describe('createLaunchGate', () => {
  it('hides a frame after every source is done, and not before', () => {
    const { defer, run } = manualDefer();
    const hide = vi.fn();
    const gate = createLaunchGate(['collection', 'notification'], hide, defer, 3000);
    gate.done('collection');
    run(frames);
    expect(hide).not.toHaveBeenCalled();
    gate.done('notification');
    expect(hide).not.toHaveBeenCalled();
    run(frames);
    expect(hide).toHaveBeenCalledTimes(1);
    // The backstop was cancelled.
    run();
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('counts a source once, however often it reports', () => {
    const { defer, run } = manualDefer();
    const hide = vi.fn();
    const gate = createLaunchGate(['collection', 'notification'], hide, defer, 3000);
    gate.done('collection');
    gate.done('collection');
    run(frames);
    expect(hide).not.toHaveBeenCalled();
  });

  it('hides on the backstop when a source never answers', () => {
    const { defer, run } = manualDefer();
    const hide = vi.fn();
    const gate = createLaunchGate(['collection', 'notification'], hide, defer, 3000);
    gate.done('collection');
    run();
    expect(hide).toHaveBeenCalledTimes(1);
    gate.done('notification');
    run();
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('hides at once on release', () => {
    const { defer, run } = manualDefer();
    const hide = vi.fn();
    const gate = createLaunchGate(['collection'], hide, defer, 3000);
    gate.release();
    expect(hide).toHaveBeenCalledTimes(1);
    run();
    expect(hide).toHaveBeenCalledTimes(1);
  });
});
