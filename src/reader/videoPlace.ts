// Where each video watched stopped (docs/read-and-listen/architecture.md, "Videos"): kept on the phone
// so a video starts again where it stopped however it is opened (its list, Listen, Today's plan, or
// the mini player), and so the mini player can take the learner back to the last one. A video plays in
// YouTube's own player on Watch, so it can't play in Up Next; this is only the way back. Pure, so it's
// tested; useVideoPlace.ts keeps the list in the documents folder. Nothing here grades a card.
import type { GlossLanguage } from './api';
import { reachedEnd } from './finished';
import { clock } from './lessons';

export type VideoPlace = {
  /** The YouTube video's id. */
  id: string;
  /** Its text on the shelf, when it has one (Watch opens that); null for a playlist's video with no text yet. */
  textId: number | null;
  title: string;
  /** Its channel; empty when unknown. */
  channel: string;
  language: GlossLanguage;
  /** The playlist or channel list it was opened from (watchList.ts), which gives Watch its playlist bar. */
  list: string | null;
  /** Seconds in. */
  at: number;
  /** Its length as the player found it, in seconds; null until known. */
  duration: number | null;
};

/** What Watch knows about the video it is playing. */
export type WatchedVideo = Omit<VideoPlace, 'at' | 'duration'>;

/** The most videos whose place is kept; the oldest go first. */
export const VIDEO_PLACES_KEPT = 100;

/** Under this many seconds in, a video not kept before hasn't really been started: it isn't kept. */
export const VIDEO_STARTED_AFTER = 10;

/**
 * The list with `video`'s place at `at` seconds (of `duration` when the player knows it), newest
 * first. In its last part (`reachedEnd`, finished.ts) it has no place: nothing is left to go back to, and
 * it starts from the beginning. A place in the first few seconds of a video not kept before isn't kept,
 * so tapping Play and stopping at once leaves no trace.
 */
export function keepVideoPlace(list: readonly VideoPlace[], video: WatchedVideo, at: number, duration: number | null): VideoPlace[] {
  const before = list.find((p) => p.id === video.id);
  const known = duration && duration > 0 ? duration : before?.duration ?? null;
  const others = list.filter((p) => p.id !== video.id);
  if (reachedEnd(at, known)) return others;
  if (!before && at < VIDEO_STARTED_AFTER) return [...list];
  return [{ ...video, at: Math.max(0, at), duration: known }, ...others].slice(0, VIDEO_PLACES_KEPT);
}

/**
 * Whether the player's time is a place yet: YouTube's player says 0 until it starts, whatever second it was told to start at,
 * so nothing is kept before its first time past 0 (`begun`). After that 0 counts, for a video taken back to its start.
 */
export const isVideoTime = (begun: boolean, ms: number): boolean => begun || ms > 0;

export const videoPlaceOf = (list: readonly VideoPlace[], id: string): VideoPlace | undefined => list.find((p) => p.id === id);

/** How far into the video its place is, 0 to 1, for the bar on its picture; null with no place or no known length. */
export const videoShare = (place: VideoPlace | undefined): number | null =>
  place?.duration && place.at > 0 ? Math.min(1, place.at / place.duration) : null;

/** The bar as a row's spoken label says it, or null without one. */
export const videoShareLabel = (share: number | null): string | null => (share === null ? null : `${Math.round(share * 100)}% watched`);

/** Where a video starts: where it stopped, or the beginning when it has no place. */
export const videoStartAt = (place: VideoPlace | undefined): number => place?.at ?? 0;

/** The route params Watch opens it with: its text when it has one, else the bare video, from where it stopped, playing. */
export function watchParams(place: VideoPlace): Record<string, string> {
  const params: Record<string, string> = place.textId !== null ? { text: String(place.textId) } : { video: place.id, language: place.language };
  if (place.at > 1) params.at = String(Math.floor(place.at));
  if (place.list) params.list = place.list;
  params.play = '1';
  return params;
}

/** The line under the title: the channel, or how far in it is when the channel isn't known. */
export function videoPlaceLine(place: VideoPlace): string {
  if (place.channel) return place.channel;
  return place.duration ? `${clock(place.at)} of ${clock(place.duration)}` : clock(place.at);
}

/** One kept place, read leniently: anything unreadable is no place. */
function parseVideoPlace(raw: unknown): VideoPlace | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== 'string' || !o.id || typeof o.title !== 'string' || typeof o.language !== 'string' || typeof o.at !== 'number') return null;
  return {
    id: o.id,
    textId: typeof o.textId === 'number' && Number.isInteger(o.textId) ? o.textId : null,
    title: o.title,
    channel: typeof o.channel === 'string' ? o.channel : '',
    language: o.language as GlossLanguage,
    list: typeof o.list === 'string' && o.list ? o.list : null,
    at: Math.max(0, o.at),
    duration: typeof o.duration === 'number' && o.duration > 0 ? o.duration : null,
  };
}

/** What the file keeps: the places, newest first, and whether the mini player shows the first (its X hides it). */
export type VideoFile = { places: VideoPlace[]; pill: boolean };

export function parseVideoFile(raw: unknown): VideoFile {
  const o = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const seen = new Set<string>();
  const places = (Array.isArray(o.places) ? o.places : []).flatMap((x): VideoPlace[] => {
    const p = parseVideoPlace(x);
    if (!p || seen.has(p.id)) return [];
    seen.add(p.id);
    return [p];
  }).slice(0, VIDEO_PLACES_KEPT);
  return { places, pill: o.pill !== false };
}
