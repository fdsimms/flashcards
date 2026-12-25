/**
 * Whose turn it is to sound, across every hook that plays a word or a line: a request takes the turn when
 * it's made, and after each `await` before its sound starts (a recording being made, headphones waking)
 * checks that nothing newer has taken it since. Without it a line waiting on its recording starts over the
 * word tapped meanwhile, which another hook on the same screen plays. What is already playing is stopped
 * with `sounding.stop()` (sounding.ts).
 */
let latest = 0;

/** Takes the turn, dropping every request still waiting to sound. */
export const takeSoundTurn = (): number => ++latest;

/** Whether nothing has taken the turn since `turn` was. */
export const hasSoundTurn = (turn: number): boolean => turn === latest;
