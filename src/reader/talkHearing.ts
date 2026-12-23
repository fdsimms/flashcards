// What a One-minute talk's microphone gives, turned into what the screen needs (talk.ts): how often the learner
// went quiet, where in the recording each sentence is, and one recording out of the pieces iOS leaves. Pure, so
// it's tested with made-up microphones.
import type { Take } from '../core/takeLevel';
import { hearLevel, newTurn, type Ear } from './turnTaking';

/** A pause worth counting: longer than a breath or the gap between two sentences. */
export const PAUSE_MS = 2000;

/** The minute so far, by sound alone: words come late from the recognizer, so they'd make every gap look shorter. */
export interface Listening {
  ear: Ear;
  pauses: number;
  /** The quiet they're in now has already been counted. */
  paused: boolean;
}

export const startListening = (now: number): Listening => ({ ear: newTurn(now), pauses: 0, paused: false });

/** The microphone measured `level`. A quiet counts once it has lasted over 2 seconds, and none does before the first sound: that's getting ready. */
export function listenLevel(l: Listening, level: number, now: number): Listening {
  const ear = hearLevel(l.ear, level, now);
  if (!ear.heardAny || ear.soundAt === now) return { ...l, ear, paused: false };
  if (l.paused || now - ear.soundAt <= PAUSE_MS) return { ...l, ear };
  return { ear, pauses: l.pauses + 1, paused: true };
}

/** How much had been heard by when: characters of the text, and seconds from the start. */
export type Mark = [chars: number, seconds: number];

/** The recognizer wrote down more (or took something back). */
export const withMark = (marks: readonly Mark[], chars: number, seconds: number): Mark[] => (
  marks.length && marks[marks.length - 1][0] === chars ? [...marks] : [...marks, [chars, Math.round(seconds * 10) / 10]]
);

/** Words are written down after they're said: how far before that a sentence is taken to start, and how long after its last word it's let run. */
const LEAD_S = 2;
const TAIL_S = 0.5;

/** Where `said` is in the recording, near enough to play: from a moment before it was first written down. Empty when it isn't in the text. */
export function spanOf(text: string, said: string, marks: readonly Mark[], seconds: number): { from?: number; to?: number } {
  const at = text.indexOf(said);
  if (at < 0 || !marks.length) return {};
  // The recognizer takes words back and writes them again, so the last time the text was this short is the one that counts.
  const passed = (chars: number): number => {
    let i = marks.length - 1;
    while (i >= 0 && marks[i][0] >= chars) i--;
    return marks[i + 1]?.[1] ?? seconds;
  };
  const from = Math.max(0, passed(at + 1) - LEAD_S);
  const to = Math.min(seconds, passed(at + said.length) + TAIL_S);
  return to > from ? { from, to } : {};
}

/** The pieces of a talk as one recording: iOS can close the microphone at a long quiet, and each opening leaves its own file. `at` is when it opened, in seconds from the start, so the quiet between them is kept. */
export function joined(parts: readonly { at: number; take: Take }[]): Take | null {
  const rate = parts[0]?.take.rate;
  const same = parts.filter((p) => p.take.rate === rate && p.take.samples.length);
  if (!rate || !same.length) return null;
  const starts = same.map((p) => Math.max(0, Math.round((p.at - same[0].at) * rate)));
  const samples = new Float32Array(Math.max(...same.map((p, i) => starts[i] + p.take.samples.length)));
  same.forEach((p, i) => samples.set(p.take.samples, starts[i]));
  return { rate, samples };
}

/** Part of a recording, for one sentence of it. */
export function cut({ rate, samples }: Take, from: number, to: number): Take {
  return { rate, samples: samples.slice(Math.max(0, Math.floor(from * rate)), Math.min(samples.length, Math.ceil(to * rate))) };
}
