// The last video watched, and where it stopped (docs/read-and-listen/architecture.md, "Videos"): kept
// on the phone so the mini player can take the learner back to it, from that second. A video plays in
// YouTube's own player on Watch, so it can't play in Up Next; this is only the way back. Pure, so it's
// tested; useVideoPlace.ts keeps it in the documents folder. Nothing here grades a card.
import type { GlossLanguage } from './api';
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

/** Under this many seconds in, a video hasn't really been started: it doesn't replace the last one. */
export const VIDEO_STARTED_AFTER = 10;

/** Within this many seconds of the end counts as finished: nothing is left to go back to. */
export const VIDEO_FINISHED_WITHIN = 30;

/**
 * The place to keep after `video` reached `at` seconds (of `duration` when the player knows it):
 * null once it's near its end, `before` unchanged for a tap on Play stopped in the first seconds.
 */
export function keepVideoPlace(before: VideoPlace | null, video: WatchedVideo, at: number, duration: number | null): VideoPlace | null {
  const same = before?.id === video.id;
  const known = duration && duration > 0 ? duration : same ? before.duration : null;
  if (known !== null && at >= known - VIDEO_FINISHED_WITHIN) return null;
  if (at < VIDEO_STARTED_AFTER && !same) return before;
  return { ...video, at: Math.max(0, at), duration: known };
}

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

/** The kept place, read leniently: anything unreadable is no place. */
export function parseVideoPlace(raw: unknown): VideoPlace | null {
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
