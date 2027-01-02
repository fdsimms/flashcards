import { describe, expect, it } from 'vitest';
import { needsWake, WAKE_AFTER_QUIET_MS } from '../../src/core/outputWake';

describe('needsWake', () => {
  const now = 100_000;

  it('wakes Bluetooth after a quiet stretch, and before the first sound', () => {
    expect(needsWake(true, now - WAKE_AFTER_QUIET_MS, now, false)).toBe(true);
    expect(needsWake(true, Number.NEGATIVE_INFINITY, now, false)).toBe(true);
  });

  it('leaves words played one after another alone', () => {
    expect(needsWake(true, now - WAKE_AFTER_QUIET_MS + 1, now, false)).toBe(false);
    expect(needsWake(true, null, now, false)).toBe(false);
  });

  it('wakes any output after the microphone was closed for the sound', () => {
    expect(needsWake(false, null, now, true)).toBe(true);
    expect(needsWake(null, now, now, true)).toBe(true);
  });

  it('never wakes the speaker, or a route the build can\'t read', () => {
    expect(needsWake(false, Number.NEGATIVE_INFINITY, now, false)).toBe(false);
    expect(needsWake(null, Number.NEGATIVE_INFINITY, now, false)).toBe(false);
  });
});
