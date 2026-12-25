// When the owner's turn is over in a hands-free conversation (handsFree.ts; docs/read-and-listen/architecture.md,
// "Hands-free"). iOS ends a sentence at a gap of about a second, which cuts off anyone who stops to think, so
// the microphone stays open and the turn ends only once it has been quiet for as long as Settings says. Quiet
// means no new words and no sound: iOS often leaves "um" and "อ่า" out of its text, so words alone would call
// someone thinking out loud finished. Pure, so it's tested with made-up microphones.
import { onlyHesitation } from './hesitation';

/** How many seconds of quiet send the line (Settings, Reading and listening, Situations). 'tap': only Send does. */
export type SendAfter = 3 | 5 | 8 | 'tap';
export const SEND_AFTER: readonly SendAfter[] = [3, 5, 8, 'tap'];

/** The last part of the wait, shown as a bar that runs out: what's left after two fifths of it have passed. */
export const barMs = (sendAfter: SendAfter): number => (sendAfter === 'tap' ? 0 : sendAfter * 600);

/** How long the microphone stays open with nothing said, from its opening or the last sound, before it pauses itself. */
export const START_MS = 30_000;
/** The same however much it hears: somewhere loud, sound alone never stops. */
export const START_MAX_MS = 120_000;
/** When only Send sends: how long a line may wait in quiet before the microphone is given a rest. */
export const TAP_QUIET_MS = 120_000;
/** How long sound with no new words goes on counting as the owner talking: past it, it's the street. */
export const SOUND_ONLY_MS = 8_000;

/** How often the microphone's loudness is asked for. */
export const LEVEL_EVERY_MS = 100;
/** Loudness comes from -2 to 10, 5 dB a step (expo-speech-recognition's `volumechange`); under this nobody could hear it. */
const AUDIBLE = 0.5;
/** How far over the room's own noise a voice is: 10 dB. */
const OVER_NOISE = 2;
/** How long a sound lasts before it counts, so a knock or a tap on the phone doesn't. */
const SOUND_MS = 200;
/** The room's noise is followed down fast (the gaps between words show it) and up slowly (a voice isn't noise). */
const FALL = 0.4;
const RISE_PER_MS = 0.0003;

/** What the microphone has made out in this turn. Times are ms since the epoch. */
export interface Ear {
  openedAt: number;
  /** The last time the words changed; the opening, before any. */
  wordsAt: number;
  /** The last sound over the room's noise. */
  soundAt: number;
  /** Whether this opening has heard anything yet, words or sound. */
  heardAny: boolean;
  /** When the sound now being heard began, or null in quiet. */
  loudSince: number | null;
  /** The room's noise, on the same scale, once anything has been measured. Kept from turn to turn. */
  noise: number | null;
  levelAt: number;
}

/** A turn begins. `before` is the last one's ear, whose idea of the room's noise still holds. */
export function newTurn(now: number, before?: Ear): Ear {
  return { openedAt: now, wordsAt: now, soundAt: now, heardAny: false, loudSince: null, noise: before?.noise ?? null, levelAt: now };
}

/** The microphone measured `level`. */
export function hearLevel(ear: Ear, level: number, now: number): Ear {
  if (!Number.isFinite(level)) return ear;
  const was = ear.noise ?? level;
  const noise = level < was ? was + (level - was) * FALL : Math.min(level, was + RISE_PER_MS * Math.max(0, now - ear.levelAt));
  const loud = level > Math.max(AUDIBLE, noise + OVER_NOISE);
  const loudSince = loud ? ear.loudSince ?? now : null;
  const sound = loudSince !== null && now - loudSince >= SOUND_MS;
  return { ...ear, noise, levelAt: now, loudSince, soundAt: sound ? now : ear.soundAt, heardAny: ear.heardAny || sound };
}

/** The words heard so far changed. */
export const hearWords = (ear: Ear, now: number): Ear => ({ ...ear, wordsAt: now, heardAny: true });

/** When the quiet the microphone is in began. */
export const quietSince = (ear: Ear): number => Math.max(ear.wordsAt, Math.min(ear.soundAt, ear.wordsAt + SOUND_ONLY_MS));

/**
 * What to do with the turn now. 'open': go on listening. 'ending': the same, with the bar running out. 'send':
 * the line is finished. 'rest': nobody is talking, so pause rather than keep the microphone open.
 */
export type Turn = 'open' | 'ending' | 'send' | 'rest';

export function turnNow(ear: Ear, now: number, o: { line: string; sendAfter: SendAfter }): Turn {
  // A line kept from before a pause waits the same way: whoever tapped Resume has more to say, or taps Send.
  if (onlyHesitation(o.line) || !ear.heardAny) {
    return now - Math.max(ear.openedAt, ear.soundAt, ear.wordsAt) >= START_MS || now - ear.openedAt >= START_MAX_MS ? 'rest' : 'open';
  }
  const quiet = now - quietSince(ear);
  if (o.sendAfter === 'tap') return quiet >= TAP_QUIET_MS ? 'rest' : 'open';
  const wait = o.sendAfter * 1000;
  if (quiet >= wait) return 'send';
  return quiet >= wait - barMs(o.sendAfter) ? 'ending' : 'open';
}
