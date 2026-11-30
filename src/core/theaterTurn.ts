// Watch's theater mode leaves when the phone is held upright again (docs/read-and-listen/architecture.md,
// "Videos"). The screen stays locked to landscape, so the turn is read from the accelerometer: gravity's
// x and y, in g, as iOS reports them (upright is y near -1, on its side is x near 1 or -1). Pure, so it's tested.

/** Samples in a row held upright before it counts, so a tilt or a bump on the way doesn't leave theater. */
export const UPRIGHT_SAMPLES = 3;

export type TurnState = {
  /** The phone has been on its side since theater opened: entering from an upright phone isn't a turn back. */
  sideways: boolean;
  /** Upright samples in a row. */
  upright: number;
};

export const START_TURN: TurnState = { sideways: false, upright: 0 };

/** The next state for one accelerometer sample, and whether theater should leave. */
export function turnStep(prev: TurnState, x: number, y: number): { state: TurnState; leave: boolean } {
  const onSide = Math.abs(x) > 0.7 && Math.abs(y) < 0.5;
  const upright = y < -0.8 && Math.abs(x) < 0.5;
  const state: TurnState = { sideways: prev.sideways || onSide, upright: upright ? prev.upright + 1 : 0 };
  return { state, leave: state.sideways && state.upright >= UPRIGHT_SAMPLES };
}
