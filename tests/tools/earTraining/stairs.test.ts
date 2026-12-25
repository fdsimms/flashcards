import { describe, expect, it } from 'vitest';
import { stepsOf, type EarMode } from '../../../src/tools/earTraining/questions';
import { bassOf, isFlat, numberOf, stairAt, stairName, stairsFor, tileLines, type Stair, type Stairs } from '../../../src/tools/earTraining/stairs';

const WIDTH = 308;
/** What the review card leaves on the narrowest phone. */
const NARROW = 240;
const EVERY = (['chords', 'notes'] as EarMode[]).flatMap((mode) => stepsOf(mode).map((s) => ({ name: `${mode}: ${s.title}`, mode, s })));
const step = (s: Stairs, label: string) => s.steps.find((x) => x.label === label)!;
const touch = (a: Stair, b: Stair) => a.x < b.x + b.width - 0.01 && b.x < a.x + a.width - 0.01 && a.y < b.y + b.height - 0.01 && b.y < a.y + a.height - 0.01;

describe('stairsFor', () => {
  it.each(EVERY)('has a place for every answer, inside the staircase and clear of the others: $name', ({ mode, s }) => {
    for (const [width, short] of [[WIDTH, false], [NARROW, false], [560, false], [WIDTH, true], [NARROW, true]] as const) {
      const stairs = stairsFor(mode, s, width, short);
      expect([...new Set(stairs.steps.filter((x) => x.asked).map((x) => x.label))].sort()).toEqual([...s.choices].sort());
      for (const x of stairs.steps) {
        expect(x.x, x.label).toBeGreaterThanOrEqual(0);
        expect(x.x + x.width, x.label).toBeLessThanOrEqual(width + 0.01);
        expect(x.y, x.label).toBeGreaterThanOrEqual(0);
        for (const y of stairs.steps) if (x !== y) expect(touch(x, y), `${x.label} and ${y.label} at ${width}`).toBe(false);
      }
      // As tall before its width is known, so nothing moves once it is.
      expect(stairsFor(mode, s, 0, short).height).toBe(stairs.height);
      if (short) expect(stairs.height).toBeLessThan(stairsFor(mode, s, width).height * 0.8);
    }
  });

  it('stands taller the higher the note, with 1 at both ends and the ones not asked in place', () => {
    const s = stairsFor('notes', stepsOf('notes')[0], WIDTH);
    expect(s.steps.map((x) => x.label)).toEqual(['1', '2', '3', '4', '5', '6', '7', '1']);
    expect(s.steps.filter((x) => x.asked).map((x) => x.label)).toEqual(['1', '3', '5', '1']);
    expect(s.steps.every((x) => x.y + x.height === s.height)).toBe(true);
    expect(step(s, '2').height - step(s, '1').height).toBe(2 * (step(s, '4').height - step(s, '3').height));
  });

  it('floats a flat between its neighbors and a second chord over its own number', () => {
    const s = stairsFor('chords', stepsOf('chords').find((x) => x.id === 'outside')!, WIDTH);
    const middle = (label: string) => step(s, label).x + step(s, label).width / 2;
    expect(s.steps.filter((x) => x.floating).map((x) => x.label)).toEqual(['b3', '4m', 'b6', 'b7']);
    expect(middle('4m')).toBeCloseTo(middle('4'));
    expect(middle('b3')).toBeCloseTo((middle('2m') + middle('3m')) / 2);
  });
});

describe('stairAt', () => {
  const s = stairsFor('notes', stepsOf('notes')[0], WIDTH);
  const three = step(s, '3');

  it('gives the step under the finger, the nearer one in a gap, and one just under it', () => {
    expect(stairAt(s, three.x + 5, s.height - 20)?.label).toBe('3');
    expect(stairAt(stairsFor('notes', stepsOf('notes').find((x) => x.id === 'scale')!, WIDTH), three.x - 2, s.height - 20)?.label).toBe('3');
    expect(stairAt(s, three.x + 10, three.y - 15)?.label).toBe('3');
    expect(stairAt(s, WIDTH - 4, s.height - 100)).toMatchObject({ label: '1', semitones: 12 });
  });

  it("is nothing on a step that isn't asked, or away from them all", () => {
    expect(stairAt(s, step(s, '2').x + 15, s.height - 20)).toBeUndefined();
    expect(stairAt(s, 10, 10)).toBeUndefined();
  });
});

describe('numbers', () => {
  it("are written with a 7th's or a sus chord's kind under them, and know an inversion's bass", () => {
    expect(['5⁷', '4maj7', '2m7', '1sus4'].map(tileLines)).toEqual([{ number: '5', kind: '7' }, { number: '4', kind: 'maj7' }, { number: '2m', kind: '7' }, { number: '1', kind: 'sus4' }]);
    expect(['6m', 'b7', '1/3', '7dim'].map(tileLines)).toEqual([{ number: '6m' }, { number: 'b7' }, { number: '1/3' }, { number: '7dim' }]);
    expect(['1/3', '5/7', '6m'].map(bassOf)).toEqual(['3', '7', undefined]);
  });

  it("are a chord's root's, flat or not", () => {
    expect(['1', 'b3', '6m', '2dim', 'b7'].map(numberOf)).toEqual([1, 3, 6, 2, 7]);
    expect(['1', 'b3', '6m'].map(isFlat)).toEqual([false, true, false]);
  });

  it('are read out in words, the top 1 apart from the lower one', () => {
    expect(['1', 'b3', '6m', '7dim'].map((label) => stairName({ label, semitones: 0 }))).toEqual(['1', 'flat 3', '6 minor', '7 diminished']);
    expect(['1/3', '5⁷', '4maj7', '2m7', '1sus4'].map((label) => stairName({ label, semitones: 0 }))).toEqual(['1 over 3', '5 seven', '4 major seven', '2 minor seven', '1 sus 4']);
    expect(stairName({ label: '1', semitones: 12 })).toBe('high 1');
  });
});
