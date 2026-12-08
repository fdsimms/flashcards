import { useEffect, useSyncExternalStore } from 'react';
import type { Api, AutoPrepare, AutoSourceKind, GlossLanguage } from '../../reader/api';
import { autoVideoPass } from '../../reader/autoPrepare';
import { fetchVideoCaptions } from '../../reader/youtubeCaptions';
import { listedNow } from '../../reader/youtubeChannel';
import { youtubeFetch } from './youtubeFetch';

/**
 * Preparing automatically (docs/read-and-listen/architecture.md, "Preparing automatically"), as the
 * server last said: the month's limit, what's spent of it, and which shows, channels and playlists
 * prepare their new ones. Shared by a show's and a channel's switch and the Downloads screen, so a
 * change on one shows on the others. The server's is the one that counts; this is read again after
 * each change.
 */
let state: AutoPrepare | null = null;
const listeners = new Set<() => void>();
const changed = () => { for (const l of listeners) l(); };

export const autoPrepare = {
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  async load(api: Api): Promise<void> {
    state = await api.autoPrepare();
    changed();
  },
  /** Turns preparing new ones on or off for a followed show (by feed), channel or playlist. `there`: a channel's or playlist's videos listed now, which aren't prepared. Throws when the server refuses. */
  async set(api: Api, kind: AutoSourceKind, source: string, language: GlossLanguage, on: boolean, there: readonly string[] = []): Promise<void> {
    await api.setAutoPrepare({ kind, source, language, on, there: [...new Set(there)].slice(0, 500) });
    await autoPrepare.load(api);
  },
  async setLimit(api: Api, usd: number): Promise<void> {
    await api.updateSettings({ auto_prepare_usd: usd });
    await autoPrepare.load(api);
  },
};

/** The state, read from the server when a screen showing it opens. Null until read, or when it can't be. */
export function useAutoPrepare(api: Api | null): AutoPrepare | null {
  useEffect(() => { if (api) autoPrepare.load(api).catch(() => undefined); }, [api]);
  return useSyncExternalStore(autoPrepare.subscribe, autoPrepare.get);
}

// How often the phone looks for new videos to prepare while Franki is open: YouTube is asked each time.
const VIDEOS_EVERY_MS = 30 * 60 * 1000;
let lastVideos = 0;
let runningVideos = false;

/**
 * Prepares the new videos of the channels and playlists set to (`autoVideoPass`), at most every half
 * hour, one pass at a time. Never throws: it runs unattended. EpisodeAutoDownloads calls it.
 */
export async function runAutoVideos(api: Api): Promise<void> {
  if (runningVideos || Date.now() - lastVideos < VIDEOS_EVERY_MS) return;
  runningVideos = true;
  lastVideos = Date.now();
  try {
    const prepared = await autoVideoPass({
      api,
      listed: (kind, source) => listedNow(youtubeFetch(), kind, source),
      captions: (id, language, name) => fetchVideoCaptions(youtubeFetch(), id, language, name),
    });
    if (prepared) await autoPrepare.load(api);
  } catch {
    // The server couldn't be asked: the next pass tries again.
    lastVideos = 0;
  } finally {
    runningVideos = false;
  }
}
