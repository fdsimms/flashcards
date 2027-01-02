// The reader plays a line at normal speed or slowly. Slow is its own recording, spoken slowly by
// Azure (server/reader tts.SLOW_RATE), because the player stretching a normal one sounds robotic.
// The rate is kept as a number: 1 for normal, SLOW_RATE for slow (what a reading log's audio speed holds).
export const NORMAL_RATE = 1;
export const SLOW_RATE = 0.65;

// The speeds the reader offers, slowest first.
export const RATES = [SLOW_RATE, NORMAL_RATE];

/** Whether a rate asks for the slow recording. */
export function isSlow(rate: number): boolean {
  return rate < NORMAL_RATE;
}

/**
 * A saved speed as one the reader offers. Any speed below normal (the reader once offered 0.7 to
 * 0.9) is slow; anything else is normal.
 */
export function toRate(saved: unknown): number {
  return typeof saved === 'number' && saved < NORMAL_RATE ? SLOW_RATE : NORMAL_RATE;
}

// The speed button's menu of a video or a podcast episode, slowest first. The player stretches the sound itself.

/** A podcast episode's speeds: the app's own player takes any, and most of them are just under normal, for listening practice (the owner's choice, 2 January 2027). */
export const PODCAST_RATES = [0.5, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.1, 1.25, 1.5] as const;
/** A video's speeds: only steps of 0.25, which is what YouTube's player takes. */
export const VIDEO_RATES = [0.5, 0.75, 1, 1.25, 1.5] as const satisfies readonly MediaRate[];
export type MediaRate = (typeof PODCAST_RATES)[number];
