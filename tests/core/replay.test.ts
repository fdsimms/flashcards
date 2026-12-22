import { describe, expect, it } from 'vitest';
import { askReplay, NO_REPLAY, replayFor, replayPage } from '../../src/core/replay';

describe('Replay audio', () => {
  const front = replayPage('a', 0, 'front');
  const back = replayPage('a', 0, 'back');

  it('counts each press on the same side', () => {
    const once = askReplay(NO_REPLAY, front, []);
    const twice = askReplay(once, front, []);
    expect(replayFor(once, front)?.key).toBe(1);
    expect(replayFor(twice, front)?.key).toBe(2);
  });

  it("plays the question's sounds first on the answer, and only there", () => {
    const asked = askReplay(askReplay(NO_REPLAY, front, []), back, ['q.mp3']);
    expect(replayFor(asked, back)).toMatchObject({ key: 2, first: ['q.mp3'] });
    expect(replayFor(asked, front)).toBeUndefined();
  });

  it("isn't passed on to the next card, or to the same card shown again", () => {
    const asked = askReplay(NO_REPLAY, back, ['q.mp3']);
    for (const page of [replayPage('b', 1, 'front'), replayPage('b', 1, 'back'), replayPage('a', 1, 'back')]) expect(replayFor(asked, page), page).toBeUndefined();
  });

  it('is nothing before the first press', () => {
    expect(replayFor(NO_REPLAY, front)).toBeUndefined();
  });
});
