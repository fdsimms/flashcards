import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSounding, FETCH_SHOWN_AFTER_MS, pageSideSpeech, PLAY_GAP_MS, PLAY_START_MS, playerTracker, whenQuiet } from '../../src/core/sounding';

describe('sounding', () => {
  it('shows pause on the pressed button while its sound plays', () => {
    const s = createSounding();
    const a = {}; const b = {};
    s.press(a);
    expect(s.playing(a)).toBe(false);
    const t = s.begin(() => {});
    expect(s.playing(a)).toBe(true);
    expect(s.playing(b)).toBe(false);
    s.end(t);
    expect(s.playing(a)).toBe(false);
  });

  it('moves to the button pressed next', () => {
    const s = createSounding();
    const a = {}; const b = {};
    s.press(a);
    s.begin(() => {});
    s.press(b);
    expect(s.playing(a)).toBe(false);
    expect(s.playing(b)).toBe(true);
  });

  it('ignores a stopped sound\'s late end once the next has begun', () => {
    const s = createSounding();
    const a = {};
    const stopFirst = vi.fn();
    s.press(a);
    const first = s.begin(stopFirst);
    const second = s.begin(() => {});
    expect(stopFirst).not.toHaveBeenCalled();
    s.end(first);
    expect(s.playing(a)).toBe(true);
    s.end(second);
    expect(s.playing(a)).toBe(false);
  });

  it('stop() calls the sound\'s stop and clears it', () => {
    const s = createSounding();
    const a = {};
    const stop = vi.fn();
    s.press(a);
    s.begin(stop);
    s.stop();
    expect(stop).toHaveBeenCalledOnce();
    expect(s.playing(a)).toBe(false);
    s.stop();
    expect(stop).toHaveBeenCalledOnce();
  });

  it('tells subscribers, and stops telling after unsubscribe', () => {
    const s = createSounding();
    const l = vi.fn();
    const off = s.subscribe(l);
    s.press({});
    const t = s.begin(() => {});
    s.end(t);
    expect(l).toHaveBeenCalledTimes(3);
    off();
    s.press({});
    expect(l).toHaveBeenCalledTimes(3);
  });

  it('says since when it has been quiet: never before a sound, not while one plays, then when it ended or was stopped', () => {
    let now = 1000;
    const s = createSounding(() => now);
    expect(s.quietSince()).toBe(Number.NEGATIVE_INFINITY);
    const first = s.begin(() => {});
    expect(s.quietSince()).toBeNull();
    const second = s.begin(() => {});
    now = 2000;
    s.end(first);
    expect(s.quietSince()).toBeNull();
    s.end(second);
    expect(s.quietSince()).toBe(2000);
    s.begin(() => {});
    now = 3000;
    s.stop();
    expect(s.quietSince()).toBe(3000);
  });

  it('whenQuiet resolves at once when nothing plays, and after the sound ends otherwise', async () => {
    const s = createSounding();
    expect(await whenQuiet(s, 50)).toBe(true);
    const t = s.begin(() => {});
    let done: boolean | undefined;
    const waiting = whenQuiet(s, 1000).then((v) => { done = v; });
    await Promise.resolve();
    expect(done).toBeUndefined();
    s.end(t);
    await waiting;
    expect(done).toBe(true);
  });

  it('whenQuiet gives up after its limit while a sound keeps playing', async () => {
    const s = createSounding();
    s.begin(() => {});
    expect(await whenQuiet(s, 20)).toBe(false);
  });
});

describe('sounding, while audio is fetched', () => {
  afterEach(() => { vi.useRealTimers(); });
  const pending = () => {
    let settle = { resolve: () => {}, reject: (_: Error) => {} };
    const until = new Promise<void>((resolve, reject) => { settle = { resolve, reject }; });
    return { until, ...settle };
  };

  it('shows a spinner on the pressed button once the fetch has taken a moment, until the sound starts', () => {
    vi.useFakeTimers();
    const s = createSounding();
    const a = {}; const b = {};
    s.press(a);
    s.awaits(a, pending().until);
    expect(s.fetching(a)).toBe(true);
    expect(s.loading(a)).toBe(false);
    vi.advanceTimersByTime(FETCH_SHOWN_AFTER_MS);
    expect(s.loading(a)).toBe(true);
    expect(s.loading(b)).toBe(false);
    s.begin(() => {});
    expect(s.loading(a)).toBe(false);
    expect(s.playing(a)).toBe(true);
  });

  it('never shows one for a sound that starts at once', () => {
    vi.useFakeTimers();
    const s = createSounding();
    const a = {};
    const l = vi.fn();
    s.press(a);
    s.awaits(a, pending().until);
    s.begin(() => {});
    s.subscribe(l);
    vi.advanceTimersByTime(FETCH_SHOWN_AFTER_MS * 2);
    expect(s.loading(a)).toBe(false);
    expect(l).not.toHaveBeenCalled();
  });

  it('ends when the fetch does, whether or not it worked', async () => {
    for (const how of ['resolve', 'reject'] as const) {
      const s = createSounding();
      const a = {};
      const p = pending();
      s.press(a);
      s.awaits(a, p.until);
      if (how === 'resolve') p.resolve(); else p.reject(new Error('offline'));
      await Promise.resolve();
      await Promise.resolve();
      expect(s.fetching(a)).toBe(false);
    }
  });

  it('gives way to another button, whose fetch an earlier one ending leaves alone', async () => {
    const s = createSounding();
    const a = {}; const b = {};
    const first = pending();
    s.press(a);
    s.awaits(a, first.until);
    s.press(b);
    expect(s.fetching(a)).toBe(false);
    s.awaits(b, pending().until);
    first.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(s.fetching(b)).toBe(true);
  });

  it('ends when everything is told to stop', () => {
    const s = createSounding();
    const a = {};
    s.press(a);
    s.awaits(a, pending().until);
    const l = vi.fn();
    s.subscribe(l);
    s.stop();
    expect(s.fetching(a)).toBe(false);
    expect(l).toHaveBeenCalledOnce();
  });

  it('ignores a fetch for a button that is no longer the one pressed', () => {
    const s = createSounding();
    const a = {}; const b = {};
    s.press(a);
    s.press(b);
    s.awaits(a, pending().until);
    expect(s.fetching(a)).toBe(false);
    expect(s.fetching(b)).toBe(false);
  });
});

describe('pageSideSpeech', () => {
  const silent = { revealed: false, hasSound: false, mediaSound: false, tts: 0, autoplay: true };
  it('lets the previous word finish under a question that plays nothing', () => {
    expect(pageSideSpeech(silent)).toBe('leave');
    expect(pageSideSpeech({ ...silent, hasSound: true, tts: 1, autoplay: false })).toBe('leave');
  });
  it('reads a side with tags and no recording', () => {
    expect(pageSideSpeech({ ...silent, tts: 1 })).toBe('read');
  });
  it('ends the voice for a page that plays its own sound, and for an answer', () => {
    expect(pageSideSpeech({ ...silent, hasSound: true })).toBe('stop');
    expect(pageSideSpeech({ ...silent, mediaSound: true })).toBe('stop');
    expect(pageSideSpeech({ ...silent, revealed: true })).toBe('stop');
  });
});

describe('playerTracker', () => {
  afterEach(() => { vi.useRealTimers(); });
  const setup = () => {
    vi.useFakeTimers();
    const s = createSounding();
    return { s, t: playerTracker(s, () => {}) };
  };
  const quiet = (s: ReturnType<typeof createSounding>) => s.quietSince() !== null;

  it('counts as sounding from the moment it is told to play', () => {
    const { s, t } = setup();
    t.asked();
    t.status({ playing: false });
    vi.advanceTimersByTime(PLAY_GAP_MS * 2);
    expect(quiet(s)).toBe(false);
    t.status({ playing: true });
    t.status({ playing: false, didJustFinish: true });
    expect(quiet(s)).toBe(true);
  });

  it('counts a replay after a stop whose pause was never reported', () => {
    const { s, t } = setup();
    t.asked();
    t.status({ playing: true });
    s.stop();
    t.asked();
    t.status({ playing: true });
    expect(quiet(s)).toBe(false);
  });

  it('rides out a momentary report of not playing, and ends on a real one', () => {
    const { s, t } = setup();
    t.asked();
    t.status({ playing: true });
    t.status({ playing: false });
    t.status({ playing: true });
    vi.advanceTimersByTime(PLAY_GAP_MS * 2);
    expect(quiet(s)).toBe(false);
    t.status({ playing: false });
    vi.advanceTimersByTime(PLAY_GAP_MS);
    expect(quiet(s)).toBe(true);
  });

  it('gives up on a clip that never starts', () => {
    const { s, t } = setup();
    t.asked();
    vi.advanceTimersByTime(PLAY_START_MS);
    expect(quiet(s)).toBe(true);
  });
});
