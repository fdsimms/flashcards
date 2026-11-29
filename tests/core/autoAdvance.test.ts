import { describe, expect, it } from 'vitest';
import { autoAdvanceDue, autoAdvanceOf, autoAdvanceRating, autoAdvanceStep } from '../../src/core/autoAdvance';

describe('Auto Advance', () => {
  const a = autoAdvanceOf({ questionSecs: 5, answerSecs: 0, questionAction: 0, answerAction: 2, waitForAudio: true });

  it("reads Anki's actions by number, an unknown one as Anki's first", () => {
    expect(a).toEqual({ questionSecs: 5, answerSecs: 0, questionAction: 'showAnswer', answerAction: 'good', waitForAudio: true });
    expect(autoAdvanceOf({ questionSecs: 1, answerSecs: 1, questionAction: 9, answerAction: 9, waitForAudio: false }))
      .toMatchObject({ questionAction: 'showAnswer', answerAction: 'bury' });
    expect(autoAdvanceOf({ questionSecs: 1, answerSecs: 1, questionAction: 1, answerAction: 4, waitForAudio: false }))
      .toMatchObject({ questionAction: 'reminder', answerAction: 'reminder' });
  });

  it('waits only on a side whose seconds are set', () => {
    expect(autoAdvanceStep(a, false)).toEqual({ secs: 5, action: 'showAnswer' });
    expect(autoAdvanceStep(a, true)).toBeUndefined();
    expect(autoAdvanceStep(undefined, false)).toBeUndefined();
  });

  it('moves on once the time is up, and with Wait for audio not while a sound plays', () => {
    expect(autoAdvanceDue({ elapsedMs: 4999, secs: 5, waitForAudio: true, audioPlaying: false })).toBe(false);
    expect(autoAdvanceDue({ elapsedMs: 5000, secs: 5, waitForAudio: true, audioPlaying: true })).toBe(false);
    expect(autoAdvanceDue({ elapsedMs: 9000, secs: 5, waitForAudio: true, audioPlaying: false })).toBe(true);
    expect(autoAdvanceDue({ elapsedMs: 5000, secs: 5, waitForAudio: false, audioPlaying: true })).toBe(true);
  });

  it("gives the rating an answering action stands for, as Anki's do", () => {
    expect(['again', 'hard', 'good', 'bury', 'reminder'].map((x) => autoAdvanceRating(x as never))).toEqual([1, 2, 3, undefined, undefined]);
  });
});
