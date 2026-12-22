import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import type { Api, GlossLanguage, HeardLog } from '../reader/api';
import { listenKey } from '../reader/offlineApi';

/** Less than this isn't sent on its own: a line played by itself adds to the next. */
const MIN_HEARD_SECONDS = 10;
/** Sent this often while it plays, so closing the app loses little of a long episode. */
const SEND_EVERY_MS = 5 * 60_000;

/**
 * Time a video or a podcast episode plays, for This week and the weekly review, where it counts as
 * listening: counted while `playing`, and sent (held while offline, `logHeard`) as it stops. An episode
 * plays on with the screen locked; a video can't, and YouTube's player says nothing as the app goes to
 * the background, so its count stops there. `what` null: nothing is playing here.
 */
export function useHeardTime(api: Pick<Api, 'logHeard'> | null | undefined, what: { language: GlossLanguage; kind: HeardLog['kind'] } | null, playing: boolean): void {
  const total = useRef<{ of: string; ms: number }>({ of: '', ms: 0 });
  const latest = useRef(api);
  latest.current = api;
  const language = what?.language;
  const kind = what?.kind;

  useEffect(() => {
    if (!playing || !language || !kind) return;
    const of = `${kind}|${language}`;
    if (total.current.of !== of) total.current = { of, ms: 0 };
    let since: number | null = kind === 'podcast' || AppState.currentState === 'active' ? Date.now() : null;
    const pause = () => { if (since !== null) { total.current.ms += Date.now() - since; since = null; } };
    const send = () => {
      const seconds = Math.round(total.current.ms / 1000);
      if (!latest.current || seconds < MIN_HEARD_SECONDS) return;
      total.current.ms = 0;
      latest.current.logHeard({ language, kind, seconds, key: listenKey() }).catch(() => undefined);
    };
    const timer = setInterval(() => { if (since !== null) { pause(); since = Date.now(); send(); } }, SEND_EVERY_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (kind === 'podcast') return;
      if (s === 'active') { if (since === null) since = Date.now(); } else { pause(); send(); }
    });
    return () => { clearInterval(timer); sub.remove(); pause(); send(); };
  }, [playing, language, kind]);
}
