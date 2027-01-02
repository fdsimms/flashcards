import { describe, expect, it } from 'vitest';
import { mostLevel, movement, saidLevel, seemsLevel, whichWay } from '../../src/core/levelLine';
import type { PitchLine } from '../../src/core/pitch';

/** A line through these semitones, evenly spaced; null is a gap in the voice. */
const line = (...st: (number | null)[]): PitchLine => ({
  points: st.map((semitones, i) => (semitones === null ? null : { t: i / Math.max(1, st.length - 1), semitones })), start: 0, seconds: st.length / 100,
});
/** Up and down by `by` semitones, `times` times. */
const waves = (by: number, times = 3) => line(...Array.from({ length: 120 }, (_, i) => by * Math.sin((i / 120) * 2 * Math.PI * times)));

describe('a line said almost level', () => {
  it('measures how much the pitch moves, wherever it sits and whatever gaps it has', () => {
    expect(movement(line(3, 3, null, 3))).toBe(0);
    expect(movement(line(1, -1, null, 1, -1))).toBeCloseTo(1);
    expect(movement(line(6, 4, 6, 4))).toBeCloseTo(1);
  });

  it('picks out a take that stays level where the recording goes up and down', () => {
    expect(saidLevel(waves(0.8), waves(3.5))).toBe(true);
    expect(saidLevel(waves(2.5), waves(3.5))).toBe(false);
  });

  it('leaves out a line that the recording says almost level too: its tones are nearly all mid', () => {
    expect(seemsLevel(waves(1))).toBe(true);
    expect(saidLevel(waves(1), waves(1.6))).toBe(false);
  });

  it('puts the most level first, and leaves out the ones that move', () => {
    const takes = [{ id: 'some', yours: waves(1.3) }, { id: 'moves', yours: waves(4) }, { id: 'flat', yours: waves(0.3) }];
    expect(mostLevel(takes).map((t) => t.id)).toEqual(['flat', 'some']);
  });
});

describe('which way a word went', () => {
  it('hears a rise after a dip, and a fall after a climb', () => {
    expect(whichWay(line(0, -1, -2, -2.5, -1, 1, 2))).toBe('rose');
    expect(whichWay(line(1, 2.5, 3, 1, -2, -4))).toBe('fell');
  });

  it('hears a rise that dipped about as far as it then climbed', () => {
    // A native recording of หา and a close copy of it.
    expect(whichWay(line(4.2, 2, 0, -1.4, -1.6, -1.6, 0, 3, 5))).toBe('rose');
    expect(whichWay(line(2.6, 2, 0, -1.2, -1.4, -1.6, 0, 3, 3.8))).toBe('rose');
  });

  it("doesn't take a word that did neither for the nearer of the two", () => {
    expect(whichWay(line(0, 0.3, 0, -0.2, 0.1))).toBe('unclear');
    // Up and back down again as far.
    expect(whichWay(line(-2, 0, 2, 0, -2))).toBe('unclear');
  });

  it('asks more of a fall, since a voice said flat drifts down by itself', () => {
    expect(whichWay(line(1.5, 0.8, 0, -0.8, -1.5))).toBe('unclear');
    expect(whichWay(line(-0.8, -0.3, 0.2, 0.7))).toBe('rose');
  });
});
