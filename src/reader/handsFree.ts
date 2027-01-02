// Hands-free Situations (docs/read-and-listen/architecture.md, Situations, "Hands-free"): their line plays, the
// microphone opens by itself and stays open while the owner talks and thinks, and once it has been quiet long
// enough (turnTaking.ts), or Send is tapped, the line is sent and their reply plays. What the loop decides, pure
// so it's tested; src/ui/tools/useHandsFree.ts runs it. Nothing here grades a card.
import type { SendAfter } from './turnTaking';

/** Times in a row the microphone may close by itself, having heard nothing, before the loop pauses itself. */
export const MAX_FAILED = 3;
/** Open at least this long, the microphone was working: closing after it isn't counted as failing. */
export const WORKED_MS = 5000;
/** How long to wait for their line to start sounding before opening the microphone anyway (a voice that failed). */
export const SOUND_START_MS = 4000;
/** A beat between their line ending and the microphone opening, so its tone isn't heard over the line's end. */
export const LISTEN_DELAY_MS = 300;
/** How long a finished line waits for the microphone's last words before it's sent with what there is. */
export const CLOSE_MS = 2500;

export type HandsFreeStep =
  /** Their line is coming or being played. */
  | 'theirs'
  /** The microphone is open. */
  | 'listening'
  /** The line is finished; the microphone is closing, which can still change its last words. */
  | 'sending'
  /** Sent; their reply is being written. */
  | 'waiting'
  /** Stopped until Resume: paused by a tap, by quiet, by a fix, by a microphone that won't stay open, or by the app leaving the screen. */
  | 'paused';

export type PauseReason = 'tapped' | 'silent' | 'stopped' | 'fixing' | 'away';

export interface HandsFree {
  step: HandsFreeStep;
  /** The line so far: what's been heard, with any [English] word put in. */
  line: string;
  /** What was heard before the microphone now open was: before an English word, a pause, or a microphone that closed by itself. */
  committed: string;
  /** It's been quiet for a while: the bar is running out, and the line is sent when it has. */
  ending: boolean;
  /** Times in a row the microphone closed by itself with nothing heard. */
  failed: number;
  paused?: PauseReason;
}

/** Nothing said yet: the other person's first line, or the scene the learner starts, is on its way. */
export const START: HandsFree = { step: 'waiting', line: '', committed: '', ending: false, failed: 0 };

/** The microphone opens: after their line, where the line starts empty, or after a pause, where it goes on from what was said. */
export const listen = (s: HandsFree): HandsFree => ({ ...s, step: 'listening', line: s.committed, ending: false, failed: 0, paused: undefined });

/** Joins what was heard to what came before it, with one space. */
export function joinLine(before: string, heard: string): string {
  return [before.trim(), heard.trim()].filter(Boolean).join(' ');
}

/** What the microphone has heard so far, as the line shows it. */
export const hearing = (s: HandsFree, heard: string): HandsFree => ({ ...s, line: joinLine(s.committed, heard) });

/** Whether the bar shows. The same state when nothing changes, since it's asked many times a second. */
export const withEnding = (s: HandsFree, ending: boolean): HandsFree => (s.step !== 'listening' || s.ending === ending ? s : { ...s, ending });

/**
 * The microphone closed by itself, which isn't the end of the line: iOS stops listening after a minute or so in a
 * language Apple's servers hear, and after a long quiet. It opens again with what was said kept, unless it
 * keeps closing at once with nothing heard.
 */
export function closedByItself(s: HandsFree, openForMs: number): HandsFree {
  if (s.line !== s.committed || openForMs >= WORKED_MS) return { ...s, committed: s.line, failed: 0 };
  const failed = s.failed + 1;
  return failed >= MAX_FAILED ? { ...pause(s, 'stopped'), failed: 0 } : { ...s, failed };
}

/** An English word said while holding Say it in English: put in [brackets], and the microphone opens again for the rest. */
export function withEnglish(s: HandsFree, english: string): HandsFree {
  const word = english.trim();
  const committed = word ? joinLine(s.line, `[${word}]`) : s.line;
  return { ...s, step: 'listening', ending: false, committed, line: committed };
}

/** The line is finished, by quiet or by Send: one with nothing in it isn't. */
export const sending = (s: HandsFree): HandsFree => (s.step === 'listening' && s.line.trim() ? { ...s, step: 'sending', ending: false } : s);

/** The line went, and their reply is awaited. */
export const sent = (s: HandsFree): HandsFree => ({ ...s, step: 'waiting', line: '', committed: '', ending: false });

/** Their reply came: it plays, then the microphone opens. */
export const replied = (s: HandsFree): HandsFree => (s.step === 'paused' ? s : { ...s, step: 'theirs' });

/** Something plays while the owner is talking (a line's play button): what was said so far is kept for after it. */
export const interrupted = (s: HandsFree): HandsFree => (s.step === 'listening' ? { ...s, step: 'theirs', committed: s.line, ending: false } : s);

/** Stopped until Resume, which goes on from what was said so far. */
export const pause = (s: HandsFree, reason: PauseReason): HandsFree => ({ ...s, step: 'paused', paused: reason, committed: s.line, ending: false });

/** The line goes in the box to be fixed and sent by hand. */
export const fixing = (s: HandsFree): HandsFree => pause({ ...s, line: '' }, 'fixing');

/** Clear: what was heard is thrown out, to start the line again. A paused loop stays paused until Resume. */
export const cleared = (s: HandsFree): HandsFree => ({ ...s, line: '', committed: '', ending: false, failed: 0, paused: s.step === 'paused' ? 'tapped' : undefined });

/** Say it in English while it's held: its microphone opening, hearing, and, let go, finishing the word. */
export type EnglishPhase = 'ready' | 'live' | 'finishing';

/** What the status says meanwhile, in place of `handsFreeStatus`. */
export const englishStatus = (phase: EnglishPhase): string => (phase === 'live' ? 'Listening in English. Let go to add the word.' : 'One moment');

/** What the status under the conversation says. `opening`: the line being waited for is the conversation's first, and the learner's to say. */
export function handsFreeStatus(s: HandsFree, name: string, sendAfter: SendAfter, opening: boolean): string {
  switch (s.step) {
    case 'theirs': return `${name} is speaking`;
    case 'listening':
      return s.ending ? 'Sending soon. Keep talking to add more.'
        : `${opening && !s.line ? 'You start.' : 'Listening.'} ${sendAfter === 'tap' ? "Tap Send when you're done." : 'Take your time.'}`;
    case 'sending': return 'Sending';
    case 'waiting': return `${name} is answering`;
    case 'paused':
      return s.paused === 'silent' ? (s.line ? "Paused after a long quiet. Tap Resume when you're ready." : "Paused: nothing was heard. Tap Resume when you're ready.")
        : s.paused === 'stopped' ? 'Paused: the microphone stopped. Tap Resume to try again.'
        : s.paused === 'away' ? 'Paused while Franki was in the background.'
        : s.paused === 'fixing' ? 'Fix your line, then send it.'
        : 'Paused.';
  }
}
