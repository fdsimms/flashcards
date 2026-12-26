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
  /**
   * What the button `id` was pressed for isn't sounding yet: its audio is being fetched until `until`
   * settles, a sound starts or another button is pressed, whichever comes first.
   */
  awaits(id: unknown, until: Promise<unknown>): void;
  /** Stops the sound that's playing, if any, and a button's wait for one still being fetched. */
  stop(): void;
  /** Whether a sound is playing and `id` is the button pressed last. */
  playing(id: unknown): boolean;
  /** Whether the audio `id` was pressed for is still being fetched, so another press waits for it. */
  fetching(id: unknown): boolean;
  /** `fetching`, once it has taken `FETCH_SHOWN_AFTER_MS`: the button draws a spinner. */
  loading(id: unknown): boolean;
  /** When the last sound ended (ms since the epoch), -Infinity before any, or null while one plays. */
  quietSince(): number | null;
  subscribe(listener: () => void): () => void;
}

/** How long a sound may take to start before its button shows a spinner: one already on the phone starts sooner, and a spinner for it would only flash. */
export const FETCH_SHOWN_AFTER_MS = 250;

export function createSounding(clock: () => number = Date.now): Sounding {
  let next = 0;
  let current: { token: number; stop: () => void } | null = null;
  let quietAt = Number.NEGATIVE_INFINITY;
  let pressed: unknown = null;
  let fetch: { shown: boolean; timer: ReturnType<typeof setTimeout> } | null = null;
  const listeners = new Set<() => void>();
  const emit = () => { for (const l of [...listeners]) l(); };
  const fetched = () => {
    if (!fetch) return;
    clearTimeout(fetch.timer);
    fetch = null;
  };
  return {
    begin(stop) {
      const token = ++next;
      current = { token, stop };
      fetched();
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
      fetched();
      emit();
    },
    awaits(id, until) {
      if (pressed !== id) return;
      fetched();
      const mine = { shown: false, timer: setTimeout(() => { mine.shown = true; emit(); }, FETCH_SHOWN_AFTER_MS) };
      fetch = mine;
      const done = () => {
        if (fetch !== mine) return;
        fetched();
        emit();
      };
      until.then(done, done);
    },
    stop() {
      const waited = fetch !== null;
      fetched();
      const c = current;
      if (!c) { if (waited) emit(); return; }
      current = null;
      quietAt = clock();
      try { c.stop(); } catch { /* already gone */ }
      emit();
    },
    playing: (id) => current !== null && pressed === id,
    fetching: (id) => fetch !== null && pressed === id,
    loading: (id) => fetch !== null && fetch.shown && pressed === id,
    quietSince: () => (current ? null : quietAt),
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

/** The longest a player told to play is taken as sounding before it reports that it started. */
export const PLAY_START_MS = 5000;
/** A player can report that it isn't playing for a moment while it is: it has this long to report playing again. */
export const PLAY_GAP_MS = 250;

/**
 * Reports one audio player to `s`. `asked` as it's told to play, then `status` with each report it makes.
 * The reports come late, and a player paused and told to play again straight after may never report
 * the pause, so going by them alone called a playing clip quiet and the next card's sound cut it off.
 */
export function playerTracker(s: Sounding, stop: () => void) {
  let token: number | null = null;
  // Told to play and not heard yet: "not playing" then means it's still loading.
  let starting = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clear = () => { clearTimeout(timer); timer = undefined; };
  const end = () => {
    clear();
    starting = false;
    if (token === null) return;
    const ended = token;
    token = null;
    s.end(ended);
  };
  return {
    asked() {
      clear();
      starting = true;
      // A new token even while one is held: whatever stopped the sound before has let go of it.
      token = s.begin(stop);
      timer = setTimeout(end, PLAY_START_MS);
    },
    status({ playing, didJustFinish }: { playing: boolean; didJustFinish?: boolean }) {
      if (didJustFinish) end();
      else if (playing) {
        clear();
        starting = false;
        token ??= s.begin(stop);
      } else if (token !== null && !starting && timer === undefined) timer = setTimeout(end, PLAY_GAP_MS);
    },
    /** The player is being released. */
    end,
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
