// How long a reading or a listening really took: a stopwatch that runs only while the text is in
// front of the learner or its audio is playing, so a text left open, or paused, or on a locked
// phone with nothing playing, adds nothing to the home's This week card (inputTime.ts). Pure, so
// it's tested; nothing here grades a card.

export type Stopwatch = {
  /** Milliseconds counted before the last start. */
  ms: number;
  /** When it was last started, or null while it is stopped. */
  since: number | null;
};

/**
 * The most one text counts for, in seconds. A text takes minutes to read or hear; this is the
 * backstop for one left in front of the learner, awake, with nothing touched. The server holds the
 * same limit for what an older app logged (`MAX_SESSION_SECONDS` in server/reader's store.py).
 */
export const MAX_SESSION_SECONDS = 60 * 60;

export function stopped(): Stopwatch {
  return { ms: 0, since: null };
}

export function running(now: number): Stopwatch {
  return { ms: 0, since: now };
}

/** Starts or stops it. Starting a running one, or stopping a stopped one, changes nothing. */
export function setRunning(watch: Stopwatch, on: boolean, now: number): Stopwatch {
  if (on) return watch.since === null ? { ...watch, since: now } : watch;
  return watch.since === null ? watch : { ms: watch.ms + Math.max(0, now - watch.since), since: null };
}

/** The whole seconds counted so far, at most `MAX_SESSION_SECONDS`. */
export function countedSeconds(watch: Stopwatch, now: number): number {
  const ms = watch.ms + (watch.since === null ? 0 : Math.max(0, now - watch.since));
  return Math.min(MAX_SESSION_SECONDS, Math.round(ms / 1000));
}
