import { useCallback, useEffect, useRef, useState } from 'react';
import { busyLine, openLine, timingLine, withSample, type AnswerTiming, type OpenTiming } from '../core/answerTiming';
import { busySoFar, setBusyMonitor } from './busyMonitor';

// A diagnostic, turned on from Settings, Decks and cards: it stays on until the app is closed, across decks.
let timingOn = false;

/** Whether answer timing is on, for its switch in Settings. */
export const answerTimingOn = (): boolean => timingOn;

/** Turns answer timing on or off; Review reads it each time it opens. */
export function setAnswerTimingOn(on: boolean): void {
  timingOn = on;
  setBusyMonitor(on);
}

// The tap that last opened a deck, for the opening line: taken by the review screen it opened.
let deckTapAt: number | undefined;
/** A tap that opens a review screen: called just before the push, by each screen that opens a deck. */
export function markDeckTap(): void {
  deckTapAt = timingOn ? performance.now() : undefined;
}
/** A marked tap goes with the screen that opens within this long of it; an older one opened nothing. */
const TAP_GOES_WITH_MS = 60_000;

/**
 * Review's answer timing (src/core/answerTiming.ts): `revealPressed` and `revealShown` around Show
 * answer, `pressed` when an answer button is, then `shown`, `queueTook` and `saved` as each step happens, and
 * `opened` for each step of opening the deck (from `markDeckTap`). Every call is a no-op while it's off, and
 * nothing here sets state until a step is known, so the answer itself isn't slowed by it.
 */
export function useAnswerTiming() {
  const [on] = useState(timingOn);
  const [latest, setLatest] = useState<AnswerTiming>();
  const [recent, setRecent] = useState<number[]>([]);
  // The last flip, kept until the next one: it happens before the answer, so it isn't part of a sample.
  const [flip, setFlip] = useState<number>();
  const flipAt = useRef<number | null>(null);
  // The answer being timed: when its button was pressed, the showing it was pressed on, and what's known so far.
  const sample = useRef<{ at: number; from: string; timing: AnswerTiming } | null>(null);
  // Opening the deck (`OpenTiming`): timed from the tap that opened it, else from this first render.
  const openFrom = useRef<{ at: number; tapped: boolean } | null>(null);
  if (timingOn && openFrom.current === null) {
    const now = performance.now();
    const tap = deckTapAt !== undefined && now - deckTapAt < TAP_GOES_WITH_MS ? deckTapAt : undefined;
    deckTapAt = undefined;
    openFrom.current = { at: tap ?? now, tapped: tap !== undefined };
  }
  const openParts = useRef<OpenTiming>({});
  const [opening, setOpening] = useState<OpenTiming>();
  useEffect(() => {
    const from = openFrom.current;
    if (!from?.tapped) return undefined;
    const frame = requestAnimationFrame(() => { openParts.current.screen = performance.now() - from.at; });
    return () => cancelAnimationFrame(frame);
  }, []);


  /** Show answer was pressed (or the card tapped). */
  const revealPressed = useCallback(() => {
    if (timingOn) flipAt.current = performance.now();
  }, []);

  /**
   * The back has been committed. Measured to the second frame after it: the first is drawn with the
   * mount's layout, and a fade-in that stalls shows up in the one after.
   */
  const revealShown = useCallback(() => {
    const at = flipAt.current;
    if (at === null) return;
    flipAt.current = null;
    requestAnimationFrame(() => requestAnimationFrame(() => setFlip(performance.now() - at)));
  }, []);

  /** An answer button was pressed on `from` (the showing). Returns the sample, for `saved`. */
  const pressed = useCallback((from: string) => {
    if (!timingOn) return null;
    sample.current = { at: performance.now(), from, timing: {} };
    return sample.current;
  }, []);

  /**
   * A step of opening the deck took `ms` (`OpenTiming`), noted until the first card shows. A step is
   * kept from the first load; a load read again counts in `again`.
   */
  const opened = useCallback((step: 'reads' | 'counts' | 'holds' | 'queue', ms: number) => {
    if (!openFrom.current || openParts.current.card !== undefined) return;
    if (openParts.current[step] === undefined) openParts.current[step] = ms;
    else if (step === 'reads') openParts.current.again = (openParts.current.again ?? 0) + 1;
  }, []);

  /** A card is on screen. Counted once per answer, and only for a card other than the one answered. */
  const shown = useCallback((showing: string) => {
    const from = openFrom.current;
    if (from && openParts.current.card === undefined) {
      openParts.current = { ...openParts.current, card: performance.now() - from.at, fromTap: from.tapped };
      setOpening(openParts.current);
    }
    const s = sample.current;
    if (!s || s.timing.shown !== undefined || showing === s.from) return;
    const ms = performance.now() - s.at;
    s.timing = { ...s.timing, shown: ms };
    setLatest(s.timing);
    setRecent((r) => withSample(r, ms));
  }, []);

  /** The queue was rebuilt in `ms`. Called while rendering, so it's only noted; `flush` shows it. */
  const queueTook = useCallback((ms: number) => {
    const s = sample.current;
    if (s && s.timing.queue === undefined) s.timing = { ...s.timing, queue: ms };
  }, []);

  /** Shows what's been noted since (the queue's time), from an effect. */
  const flush = useCallback(() => {
    const s = sample.current;
    if (s) setLatest((l) => (l === s.timing ? l : s.timing));
  }, []);

  /** The answer pressed as `of` is saved. Ignored once a newer answer is being timed. */
  const saved = useCallback((of: ReturnType<typeof pressed>) => {
    if (!of || of !== sample.current) return;
    of.timing = { ...of.timing, saved: performance.now() - of.at };
    setLatest(of.timing);
  }, []);

  const busyText = () => { const b = busySoFar(); return busyLine(b.stalls, b.passes, b.now); };
  const withFlip = flip === undefined ? latest : { ...latest, flip };
  // The opening's line stays above the answers' until the first answer is timed.
  const lines = [latest === undefined ? openLine(opening) : null, timingLine(withFlip, recent), on ? busyText() : null].filter((l): l is string => l !== null);
  return { on, revealPressed, revealShown, pressed, shown, opened, queueTook, flush, saved, line: on && lines.length ? lines.join('\n') : null };
}
