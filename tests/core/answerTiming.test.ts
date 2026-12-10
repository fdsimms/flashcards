import { describe, expect, it } from 'vitest';
import { busyLine, median, openLine, TIMING_SAMPLES, timingLine, withBusy, withSample } from '../../src/core/answerTiming';

describe('answer timing', () => {
  it('takes the middle value, or the mean of the middle two', () => {
    expect(median([])).toBeUndefined();
    expect(median([30, 10, 20])).toBe(20);
    expect(median([40, 10, 30, 20])).toBe(25);
  });

  it('keeps the latest samples only', () => {
    let recent: number[] = [];
    for (let i = 0; i < TIMING_SAMPLES + 5; i++) recent = withSample(recent, i);
    expect(recent).toHaveLength(TIMING_SAMPLES);
    expect(recent.at(-1)).toBe(TIMING_SAMPLES + 4);
  });

  it('says each step once it is known, and what is usual once there are a few', () => {
    expect(timingLine(undefined, [])).toBeNull();
    expect(timingLine({}, [])).toBeNull();
    expect(timingLine({ shown: 47.6 }, [47.6])).toBe('Card shown: 48 ms.');
    expect(timingLine({ shown: 47.6, queue: 61.2 }, [60, 40, 47.6])).toBe('Card shown: 48 ms (usually 48). Queue: 61 ms.');
    expect(timingLine({ shown: 50, queue: 61, saved: 140.4 }, [50, 52, 54, 56])).toBe('Card shown: 50 ms (usually 53). Queue: 61 ms. Saved: 140 ms.');
    // The queue can be rebuilt before the card is shown (nothing else was queued to show first).
    expect(timingLine({ queue: 61 }, [])).toBe('Queue: 61 ms.');
    // A flip is known before the answer is pressed, so it can stand alone or lead the answer's.
    expect(timingLine({ flip: 312.4 }, [])).toBe('Flip: 312 ms.');
    expect(timingLine({ flip: 90, shown: 48 }, [48])).toBe('Flip: 90 ms. Card shown: 48 ms.');
  });
});

describe('openLine', () => {
  it('waits for the first card', () => {
    expect(openLine(undefined)).toBeNull();
    expect(openLine({ reads: 100 })).toBeNull();
  });
  it('gives each step known, and the first card from the tap when one was marked', () => {
    expect(openLine({ screen: 3100.4, reads: 1800, counts: 300, holds: 200, queue: 150, card: 5200, fromTap: true, again: 1 }))
      .toBe('Opening: Screen: 3100 ms after the tap. Reading: 1800 ms. Counts: 300 ms. Holds: 200 ms. Queue: 150 ms. First card: 5200 ms after the tap. Loaded 2 times.');
    expect(openLine({ reads: 90, card: 400 })).toBe('Opening: Reading: 90 ms. First card: 400 ms.');
  });
});

describe('busyLine', () => {
  it('says nothing when nothing was busy', () => {
    expect(busyLine([], [], 5000)).toBeNull();
  });

  it('lists stalls with how long ago they ended, and named work', () => {
    const line = busyLine([{ endedAt: 1000, ms: 2900 }, { endedAt: 3800, ms: 310 }], [{ name: 'skill release', endedAt: 900, ms: 2800 }], 5000);
    expect(line).toBe('Busy: 2900 ms, 4.0 s ago. 310 ms, 1.2 s ago. Work: skill release 2800 ms.');
  });

  it('leaves out what ended more than 30 seconds ago', () => {
    expect(busyLine([{ endedAt: 1000, ms: 500 }], [{ name: 'verb cards', endedAt: 1000, ms: 90 }], 40_000)).toBeNull();
  });

  it('keeps only the latest few', () => {
    let list: number[] = [];
    for (let i = 0; i < 12; i++) list = withBusy(list, i);
    expect(list).toEqual([4, 5, 6, 7, 8, 9, 10, 11]);
  });
});
