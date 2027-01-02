/**
 * Closes the open microphone before a sound plays. Speech recognition holds the audio session in record
 * mode, and switching it back to playback under a sound that has started cuts off about its first second.
 * So a sound's wake (`useOutputWake`) asks for the microphone first, and plays once the session is back.
 */
export interface MicHold {
  /** A microphone opened, which `close` shuts. Returns what to call once it's shut and the session is back to playback. */
  opened(close: () => void): () => void;
  /**
   * A sound is about to play: tells the listeners, then closes the open microphone. Settles once the session
   * is back to playback (true), or at once when no microphone was open (false).
   */
  release(): Promise<boolean>;
  /** Hears of every sound about to play, with a microphone open or about to open. */
  subscribe(listener: () => void): () => void;
}

/** The longest a sound waits for the microphone to report that it closed. */
export const MIC_CLOSE_MS = 2000;

export function createMicHold(): MicHold {
  let open: { close: () => void; shut: Promise<void> } | null = null;
  const listeners = new Set<() => void>();
  return {
    opened(close) {
      let done = () => {};
      const shut = new Promise<void>((resolve) => { done = resolve; });
      const mine = { close, shut };
      open = mine;
      return () => { if (open === mine) open = null; done(); };
    },
    async release() {
      for (const l of [...listeners]) l();
      const mic = open;
      if (!mic) return false;
      mic.close();
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([mic.shut, new Promise<void>((resolve) => { timer = setTimeout(resolve, MIC_CLOSE_MS); })]);
      clearTimeout(timer);
      return true;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

/** The app's one: there's one recognizer. */
export const micHold = createMicHold();
