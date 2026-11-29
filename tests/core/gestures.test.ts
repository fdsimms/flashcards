import { describe, expect, it } from 'vitest';
import { DEFAULT_GESTURES, gestureRating, gesturesFrom, tapThird } from '../../src/core/gestures';

describe('taps and swipes', () => {
  it('start as Review was: a tap shows the answer, the answer takes no taps, the swipes are Again and Good', () => {
    expect(DEFAULT_GESTURES).toEqual({ questionTaps: ['showAnswer', 'showAnswer', 'showAnswer'], answerTaps: ['none', 'none', 'none'], swipeLeft: 'again', swipeRight: 'good' });
  });

  it('read what was saved, keeping the default for anything missing, unreadable or out of place', () => {
    const saved = JSON.stringify({ questionTaps: ['undo', 'showAnswer', 'good'], answerTaps: ['again', 'none', 'good'], swipeRight: 'easy', swipeLeft: 'nonsense' });
    expect(gesturesFrom(saved)).toEqual({
      // A rating isn't something a tap on the question can do.
      questionTaps: ['undo', 'showAnswer', 'showAnswer'],
      answerTaps: ['again', 'none', 'good'],
      swipeLeft: 'again',
      swipeRight: 'easy',
    });
    expect(gesturesFrom('not json')).toEqual(DEFAULT_GESTURES);
    expect(gesturesFrom(null)).toEqual(DEFAULT_GESTURES);
  });

  it('find the third a tap falls in, and the rating an action gives', () => {
    expect([0, 99, 100, 199, 200, 299].map((x) => tapThird(x, 300))).toEqual([0, 0, 1, 1, 2, 2]);
    expect(tapThird(10, 0)).toBe(1);
    expect(['again', 'hard', 'good', 'easy', 'bury'].map((a) => gestureRating(a as never))).toEqual([1, 2, 3, 4, undefined]);
  });
});
