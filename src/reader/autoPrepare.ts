// Preparing automatically (docs/read-and-listen/architecture.md, "Preparing automatically"): the
// phone's side. The server prepares a followed show's new episodes itself, but it can't reach YouTube,
// so the phone finds a followed channel's or playlist's new videos, reads their subtitles and sends
// them (`autoVideoPass`); the server decides the month's limit for both. Pure over what it's given,
// so it's tested. Nothing here rates a card or writes to the collection.

import type { Api, AutoPrepare, AutoSourceKind, GlossLanguage } from './api';
import { glossInfo } from './languages';
import { VideoHasNoCaptions, type VideoCaptions } from './youtubeCaptions';

/** The monthly limits offered, in dollars. */
export const LIMIT_CHOICES = [5, 10, 20, 50] as const;
export const DEFAULT_LIMIT_USD = 10;

/** The most of one channel's or playlist's new videos read in one pass, as the server takes a show's. */
export const VIDEOS_PER_PASS = 3;

/** "$3.20 spent in December" for what's spent of the month's limit. */
export function spentLabel(spentUsd: number, now: Date): string {
  const month = now.toLocaleString('en-US', { month: 'long' });
  return `$${spentUsd.toFixed(2)} spent in ${month}`;
}

/** "$10" for a limit. */
export const limitLabel = (usd: number): string => `$${Number.isInteger(usd) ? usd : usd.toFixed(2)}`;

/** Whether a followed show, channel or playlist is set to prepare its new ones. */
export function isAutoPrepared(state: AutoPrepare | null, kind: AutoSourceKind, source: string): boolean {
  return !!state?.sources.some((s) => s.kind === kind && s.source === source);
}

type Deps = {
  api: Pick<Api, 'autoPrepare' | 'autoNewVideos' | 'autoPrepareVideo'>;
  /** What YouTube lists now for a channel (its feed) or a playlist (youtubeChannel.ts `listedNow`). */
  listed: (kind: 'channel' | 'playlist', source: string) => Promise<string[]>;
  /** A video's subtitles in a language, as Check reads them (youtubeCaptions.ts). */
  captions: (id: string, language: GlossLanguage, name: string) => Promise<VideoCaptions>;
};

/**
 * One pass over the channels and playlists set to prepare new videos: for each, what YouTube lists now,
 * the ones the server says are new, and each one's subtitles sent to be prepared, a few at a time. A
 * video with no subtitles in the language is sent with why, so it isn't read again; one YouTube or the
 * connection failed on is left for the next pass. It stops once the month's limit is reached. Returns
 * how many were prepared. Throws only when the server can't be asked at all.
 */
export async function autoVideoPass({ api, listed, captions }: Deps): Promise<number> {
  const state = await api.autoPrepare();
  let prepared = 0;
  for (const source of state.sources) {
    if (source.kind === 'podcast') continue;
    let ids: string[];
    try {
      ids = await listed(source.kind, source.source);
    } catch {
      continue;
    }
    const fresh = await api.autoNewVideos(source.kind, source.source, ids);
    if (!fresh.room) return prepared;
    for (const id of fresh.ids.slice(0, VIDEOS_PER_PASS)) {
      const link = `https://youtu.be/${id}`;
      let read: VideoCaptions;
      try {
        read = await captions(id, source.language, glossInfo(source.language).name);
      } catch (e) {
        if (e instanceof VideoHasNoCaptions) await api.autoPrepareVideo({ kind: source.kind, source: source.source, link, refused: e.message });
        continue;
      }
      const got = await api.autoPrepareVideo({ kind: source.kind, source: source.source, link, captions: read });
      if (got.outcome === 'limit') return prepared;
      if (got.outcome === 'prepared' && got.id != null) prepared++;
    }
  }
  return prepared;
}
