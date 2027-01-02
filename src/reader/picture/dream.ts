// The way into a role-play with the tutor and back (Dream.tsx): the picture sways, clouds close over it, and there's another one when
// they part (the owner's choice, 2 January 2027, from a mock). `dreamAt` runs on the UI thread, once a frame. Pure, so it's tested.
import { G, L, P } from './ink';

/** How long the way in and the way back take, and the fade there is instead for anyone who asked for less motion. */
export const DREAM_IN = 1900, DREAM_BACK = 1400, DREAM_FADE = 320;
export const DREAM_VEIL = '#fffdf6';

export interface DreamFrame {
  /** How far the clouds have closed, 0 to 1. */
  cover: number;
  /** How much the picture is swaying, and how it leans right now, in degrees. */
  wave: number;
  skew: number;
  turn: number;
  veil: number;
}
/** What it looks like at `t`, 0 to 1. The pictures change places at the middle, which is hidden. */
export function dreamAt(t: number): DreamFrame {
  'worklet';
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const shut = clamp(t < 0.5 ? (t - 0.14) / 0.34 : (0.86 - t) / 0.34);
  const cover = shut < 0.5 ? 4 * shut ** 3 : 1 - (-2 * shut + 2) ** 3 / 2;
  const wave = t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t);
  return { cover, wave, skew: Math.sin(t * 26) * wave * 7, turn: Math.sin(t * 19) * wave * 2, veil: wave && Math.max(wave * 0.3, clamp((cover - 0.55) / 0.3)) };
}

/** Each cloud: where its middle starts outside the picture, where it ends over it, and how wide it is, in parts of the picture. */
export interface Cloud { from: readonly [number, number]; to: readonly [number, number]; size: number }
export const CLOUDS: readonly Cloud[] = ([
  [-0.5, 0.1, 0.02, 0.02, 0.62], [1.5, 0.05, 0.98, 0, 0.66], [-0.5, 0.75, 0.05, 0.62, 0.7], [1.5, 0.8, 0.95, 0.66, 0.68], [0.3, -0.9, 0.34, -0.02, 0.6], [0.72, -0.9, 0.68, 0.02, 0.58],
  [0.28, 1.9, 0.3, 0.82, 0.66], [0.75, 1.9, 0.72, 0.86, 0.66], [-0.5, 0.4, 0.22, 0.36, 0.6], [1.5, 0.4, 0.8, 0.38, 0.62], [0.5, 1.9, 0.5, 0.5, 0.7],
] as const).map(([x, y, toX, toY, size]) => ({ from: [x, y], to: [toX, toY], size }));
/** A cloud's height over its width. */
export const CLOUD_SHAPE = 80 / 120;
export const CLOUD_SVG = `<svg viewBox="0 0 120 80" xmlns="http://www.w3.org/2000/svg">${G('translate(0,0)', P('M24,66 C6,66 4,44 20,40 C16,20 42,10 52,24 C62,6 92,12 90,34 C112,32 116,64 96,66Z', DREAM_VEIL, 2.4) + L('M34,56 C48,61 72,61 86,56', '#dbe9ef', 5))}</svg>`;
