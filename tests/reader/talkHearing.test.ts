import { describe, expect, it } from 'vitest';
import { cut, joined, listenLevel, spanOf, startListening, withMark, type Listening, type Mark } from '../../src/reader/talkHearing';

const VOICE = 7;
const ROOM = 0;

/** A minute by stretches: how loud, for how many seconds, measured ten times a second. */
function listenTo(...stretches: [level: number, seconds: number][]): Listening {
  let now = 1_000_000;
  let l = startListening(now);
  for (const [level, seconds] of stretches) {
    for (let i = 0; i < seconds * 10; i++) { now += 100; l = listenLevel(l, level, now); }
  }
  return l;
}

describe('pauses', () => {
  it('counts each quiet of over 2 seconds once, and not a shorter one', () => {
    expect(listenTo([ROOM, 1], [VOICE, 5], [ROOM, 6], [VOICE, 3], [ROOM, 1.5], [VOICE, 3], [ROOM, 2.5], [VOICE, 1]).pauses).toBe(2);
  });

  it('counts the quiet at the end, and none before the first word', () => {
    expect(listenTo([ROOM, 10]).pauses).toBe(0);
    expect(listenTo([ROOM, 10], [VOICE, 2]).pauses).toBe(0);
    expect(listenTo([ROOM, 1], [VOICE, 2], [ROOM, 10]).pauses).toBe(1);
  });
});

describe('where a sentence is in the recording', () => {
  const text = 'byłem w dom oglądałem film';
  // Written down as it's said: "byłem" by 1.5 seconds, "w dom" by 3, then nothing until 20.
  const marks: Mark[] = [[5, 1.5], [11, 3], [21, 20], [26, 21]];

  it('starts a moment before it was written down and ends just after', () => {
    expect(spanOf(text, 'oglądałem film', marks, 60)).toEqual({ from: 18, to: 21.5 });
    expect(spanOf(text, 'byłem w dom', marks, 60)).toEqual({ from: 0, to: 3.5 });
  });

  it('goes by the last time the words were written, when the recognizer took some back', () => {
    expect(spanOf(text, 'oglądałem film', [[5, 1], [26, 2], [11, 3], [26, 30]], 60)).toEqual({ from: 28, to: 30.5 });
  });

  it('ends with the recording, and is nowhere when it was never heard', () => {
    expect(spanOf(text, 'film', [[5, 1]], 9)).toEqual({ from: 7, to: 9 });
    expect(spanOf(text, 'kot', marks, 60)).toEqual({});
    expect(spanOf(text, 'film', [], 60)).toEqual({});
  });

  it('marks only a change in how much has been heard', () => {
    expect(withMark(withMark(withMark([], 5, 1.04), 5, 2), 9, 3.26)).toEqual([[5, 1], [9, 3.3]]);
  });
});

describe('one recording out of several', () => {
  const take = (n: number, value: number, rate = 10) => ({ rate, samples: new Float32Array(n).fill(value) });

  it('keeps the quiet between them', () => {
    const all = joined([{ at: 2, take: take(10, 0.5) }, { at: 4, take: take(5, 0.25) }])!;
    expect(all.rate).toBe(10);
    expect([...all.samples]).toEqual([...Array(10).fill(0.5), ...Array(10).fill(0), ...Array(5).fill(0.25)]);
  });

  it('is nothing without a sound, and leaves out one made another way', () => {
    expect(joined([])).toBeNull();
    expect(joined([{ at: 0, take: take(0, 0) }])).toBeNull();
    expect(joined([{ at: 0, take: take(3, 1) }, { at: 1, take: take(3, 1, 20) }])!.samples).toHaveLength(3);
  });

  it('cuts a sentence out', () => {
    const { samples } = cut({ rate: 10, samples: Float32Array.from({ length: 30 }, (_, i) => i) }, 1, 1.5);
    expect([...samples]).toEqual([10, 11, 12, 13, 14]);
    expect(cut(take(30, 1), 2.5, 9).samples).toHaveLength(5);
  });
});
