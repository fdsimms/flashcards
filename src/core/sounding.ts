/**
 * Which button's sound is playing now, so a play button can turn into a pause button while its
 * audio runs and stop it when tapped again. Nothing here plays audio: whatever does (the phone's
 * voice, a recording) reports `begin` and `end`, and a button reports that it was pressed.
 *
 * A sound belongs to the button pressed last: a screen's other play buttons stay play buttons while
 * it sounds, and audio nobody pressed for (autoplay) shows no pause button at all. Only the latest
 * sound counts: `end` with an old token (a stopped sound's callback arriving after the next one
 * began) leaves the new one alone. Starting a sound doesn't stop the previous one; the code that
 * plays already does that, and a second stop here could cut off a queued utterance.
 */
export interface Sounding {
  /** A sound started. `stop` ends it. Returns the token `end` takes. */
  begin(stop: () => void): number;
  /** The sound that started with `token` finished or was stopped. A token that is no longer the current one is ignored. */
  end(token: number): void;
  /** The button `id` was pressed. */
  press(id: unknown): void;
  /** Stops the sound that's playing, if any. */
  stop(): void;
  /** Whether a sound is playing and `id` is the button pressed last. */
  playing(id: unknown): boolean;
  /** When the last sound ended (ms since the epoch), -Infinity before any, or null while one plays. */
  quietSince(): number | null;
  subscribe(listener: () => void): () => void;
}

export function createSounding(clock: () => number = Date.now): Sounding {
  let next = 0;
  let current: { token: number; stop: () => void } | null = null;
  let quietAt = Number.NEGATIVE_INFINITY;
  let pressed: unknown = null;
  const listeners = new Set<() => void>();
  const emit = () => { for (const l of [...listeners]) l(); };
  return {
    begin(stop) {
      const token = ++next;
      current = { token, stop };
      emit();
      return token;
    },
    end(token) {
      if (current?.token !== token) return;
      current = null;
      quietAt = clock();
      emit();
    },
    press(id) {
      if (pressed === id) return;
      pressed = id;
      emit();
    },
    stop() {
      const c = current;
      if (!c) return;
      current = null;
      quietAt = clock();
      try { c.stop(); } catch { /* already gone */ }
      emit();
    },
    playing: (id) => current !== null && pressed === id,
    quietSince: () => (current ? null : quietAt),
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

/** The app's one: every play button and every sound reports here. */
export const sounding = createSounding();

/** The longest a sound nobody asked for waits for the one before it to finish before it plays anyway. */
export const AUTOPLAY_WAIT_MS = 6000;

/**
 * Resolves once nothing reported to `s` is playing, or after `maxMs`, whichever comes first, and says
 * whether it was quiet. A sound that starts by itself (a card's autoplay) waits its turn with this
 * instead of talking over the one before it; a play button's tap doesn't wait.
 */
export function whenQuiet(s: Sounding, maxMs: number): Promise<boolean> {
  if (s.quietSince() !== null) return Promise.resolve(true);
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = s.subscribe(() => {
      if (s.quietSince() === null) return;
      clearTimeout(timer);
      off();
      resolve(true);
    });
    timer = setTimeout(() => { off(); resolve(false); }, maxMs);
  });
}

/**
 * What the phone's voice does when a template card's side comes up. `read`: the side's {{tts:}} tags, once
 * what is playing has finished. `stop`: end what is playing, since the page plays a sound of its own or the
 * answer is showing. `leave`: the side plays nothing by itself, so the word the card before was still
 * saying finishes, as under a native card.
 */
export function pageSideSpeech(side: { revealed: boolean; hasSound: boolean; mediaSound: boolean; tts: number; autoplay: boolean }): 'read' | 'stop' | 'leave' {
  if (side.autoplay && !side.hasSound && side.tts > 0) return 'read';
  if (side.revealed || (side.autoplay && (side.hasSound || side.mediaSound))) return 'stop';
  return 'leave';
}
