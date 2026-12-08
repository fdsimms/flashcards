// The YouTube channels and playlists followed (docs/read-and-listen/architecture.md, "Following channels
// and playlists"): kept on the server, with the phone's copy read back here. Pure, so it's tested.

import type { VideoFollow, VideoFollowKind } from './api';
import { isKnownLanguage } from './languages';

/** The most followed at once, as the server allows (video_store.MAX_FOLLOWS). */
export const MAX_VIDEO_FOLLOWS = 40;

/** One followed channel's or playlist's key, for counts and the route (`channel:UC...`). */
export const followKey = (kind: VideoFollowKind, source: string): string => `${kind}:${source}`;

/** A key back as what it names, or null when it isn't one. */
export function parseFollowKey(key: string): { kind: VideoFollowKind; source: string } | null {
  const m = /^(channel|playlist):([A-Za-z0-9_-]{13,64})$/.exec(key);
  return m ? { kind: m[1] as VideoFollowKind, source: m[2] } : null;
}

/** The phone's copy of the follows, as it was written; anything malformed is left out. */
export function parseVideoFollows(raw: unknown): VideoFollow[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x): VideoFollow[] => {
    if (!x || typeof x !== 'object') return [];
    const { kind, source, language, title, author, thumbnail, seen } = x as Record<string, unknown>;
    if ((kind !== 'channel' && kind !== 'playlist') || typeof source !== 'string' || !source || typeof title !== 'string') return [];
    if (typeof language !== 'string' || !isKnownLanguage(language)) return [];
    return [{
      kind,
      source,
      language,
      title,
      author: typeof author === 'string' ? author : '',
      thumbnail: typeof thumbnail === 'string' ? thumbnail : '',
      seen: Array.isArray(seen) ? seen.filter((s): s is string => typeof s === 'string') : [],
    }];
  }).slice(0, MAX_VIDEO_FOLLOWS);
}

/** What a followed channel's or playlist's cover says it is. */
export const followKindLabel = (kind: VideoFollowKind): string => (kind === 'channel' ? 'Channel' : 'Playlist');

/** The channels and playlists followed in `language`: Listen's Videos page lists the shown language's only. */
export const videoFollowsIn = (list: readonly VideoFollow[], language: string): VideoFollow[] => list.filter((f) => f.language === language);
