import { describe, expect, it } from 'vitest';
import { countedSeconds, MAX_SESSION_SECONDS, running, setRunning, stopped } from '../../src/reader/activeTime';

const t = (seconds: number) => seconds * 1000;

describe('activeTime', () => {
  it('counts while running', () => {
    expect(countedSeconds(running(t(10)), t(70))).toBe(60);
  });

  it('counts nothing while stopped, and nothing before it has been started', () => {
    expect(countedSeconds(stopped(), t(500))).toBe(0);
  });

  it('leaves out the time it was stopped', () => {
    let w = running(0);
    w = setRunning(w, false, t(30)); // the app went to the background, nothing playing
    w = setRunning(w, true, t(3630)); // an hour later
    expect(countedSeconds(w, t(3650))).toBe(50);
  });

  it('is unchanged by starting a running one or stopping a stopped one', () => {
    const on = running(t(5));
    expect(setRunning(on, true, t(50))).toBe(on);
    const off = stopped();
    expect(setRunning(off, false, t(50))).toBe(off);
  });

  it('counts no more than the limit for one text', () => {
    expect(countedSeconds(running(0), t(9 * 3600))).toBe(MAX_SESSION_SECONDS);
  });

  it('never counts a negative stretch if the clock moved back', () => {
    expect(countedSeconds(running(t(100)), t(40))).toBe(0);
    expect(countedSeconds(setRunning(running(t(100)), false, t(40)), t(200))).toBe(0);
  });
});
