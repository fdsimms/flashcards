import { describe, expect, it } from 'vitest';
import { START_TURN, turnStep, UPRIGHT_SAMPLES, type TurnState } from '../../src/core/theaterTurn';

const run = (samples: [number, number][]) => {
  let state: TurnState = START_TURN;
  let leave = false;
  for (const [x, y] of samples) ({ state, leave } = turnStep(state, x, y));
  return leave;
};
const upright: [number, number] = [0, -1];
const side: [number, number] = [1, 0];

describe('leaving theater by turning the phone upright', () => {
  it('stays while the phone is still upright from tapping Theater', () => {
    expect(run(Array.from({ length: 10 }, () => upright))).toBe(false);
  });

  it('leaves once it has been on its side and is held upright', () => {
    expect(run([side, side, ...Array.from({ length: UPRIGHT_SAMPLES }, () => upright)])).toBe(true);
  });

  it('needs several upright samples in a row', () => {
    expect(run([side, upright, upright, side, upright, upright])).toBe(false);
  });

  it('reads either side as sideways, and upside down as not upright', () => {
    expect(run([[-1, 0], ...Array.from({ length: 5 }, () => upright)])).toBe(true);
    expect(run([side, ...Array.from({ length: 5 }, () => [0, 1] as [number, number])])).toBe(false);
  });

  it('ignores a phone lying flat', () => {
    expect(run([side, ...Array.from({ length: 5 }, () => [0, 0] as [number, number])])).toBe(false);
  });
});
