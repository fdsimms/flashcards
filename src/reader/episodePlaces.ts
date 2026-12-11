// Where each podcast episode stopped (docs/read-and-listen/architecture.md, "Playing an episode"):
// kept on the phone apart from Up Next, so an episode starts again where it stopped however it is
// played (from its show's list, Now Playing, Continue listening, or Watch once it's prepared), and so
// a show's list can say how much of each is left. Pure, so it's tested; useEpisodePlaces.ts keeps
// the list in the documents folder. Nothing here grades a card.
import { episodeKey, type QueuedEpisode } from './audioQueue';
import type { GlossLanguage } from './api';
import { clock } from './lessons';

/** An episode's place: the episode as Up Next plays it, and how far into it playing got. */
export type EpisodePlace = Omit<QueuedEpisode, 'resume'> & {
  /** Seconds in. */
  at: number;
  /** Its length as the player found it, in seconds; null until it was played far enough to know. */
  duration: number | null;
  /** Played to (near) its end: it starts from the beginning again, and isn't under Continue listening. */
  finished: boolean;
  /** When the place was last kept (epoch ms), for Continue listening's order. */
  updatedAt: number;
};

/** The most episodes whose place is kept; the oldest go first. */
export const PLACES_KEPT = 200;

/**
 * How close to the end counts as finished, in seconds: a show's closing music and credits are
 * rarely listened to, and a podcast app marks an episode played there too.
 */
export const FINISHED_WITHIN = 30;

/** Under this many seconds in, an episode hasn't really been started: it isn't kept as a place. */
export const STARTED_AFTER = 10;

/** How many episodes Continue listening shows. */
export const CONTINUE_SHOWN = 5;

export const placeKey = (p: Pick<EpisodePlace, 'feed' | 'guid'>): string => episodeKey(p.feed, p.guid);

/** The length to go by: what the player found, or else what the feed said. */
const lengthOf = (p: Pick<EpisodePlace, 'duration' | 'seconds'>): number | null => p.duration ?? p.seconds;

/**
 * The list with `episode`'s place at `at` seconds (of `duration`, when the player knows it), newest
 * first. Within `FINISHED_WITHIN` of the end it's finished. A place in the first few seconds of an
 * episode not started before isn't kept, so tapping Play and stopping at once leaves no trace.
 */
export function keepPlace(list: readonly EpisodePlace[], episode: QueuedEpisode, at: number, duration: number | null, now: number): EpisodePlace[] {
  const key = episodeKey(episode.feed, episode.guid);
  const before = list.find((p) => placeKey(p) === key);
  const known = duration && duration > 0 ? duration : before?.duration ?? null;
  const length = known ?? episode.seconds;
  const finished = length !== null && length > 0 && at >= length - FINISHED_WITHIN;
  if (!before && !finished && at < STARTED_AFTER) return [...list];
  const { resume: _resume, ...rest } = episode;
  const place: EpisodePlace = { ...rest, at: finished ? 0 : Math.max(0, at), duration: known, finished, updatedAt: now };
  return [place, ...list.filter((p) => placeKey(p) !== key)].slice(0, PLACES_KEPT);
}

/** The list with `episode` played to its end. */
export function markFinished(list: readonly EpisodePlace[], episode: QueuedEpisode, duration: number | null, now: number): EpisodePlace[] {
  const key = episodeKey(episode.feed, episode.guid);
  const before = list.find((p) => placeKey(p) === key);
  const { resume: _resume, ...rest } = episode;
  const place: EpisodePlace = { ...rest, at: 0, duration: duration && duration > 0 ? duration : before?.duration ?? null, finished: true, updatedAt: now };
  return [place, ...list.filter((p) => placeKey(p) !== key)].slice(0, PLACES_KEPT);
}

/**
 * The list with `episode` not played: its place is dropped, so it starts from the beginning and its
 * show's list tags it as nothing. A finished place has already gone back to second 0, so none is lost.
 */
export function markUnfinished(list: readonly EpisodePlace[], episode: QueuedEpisode): EpisodePlace[] {
  const key = episodeKey(episode.feed, episode.guid);
  return list.filter((p) => placeKey(p) !== key || !p.finished);
}

export function placeOf(list: readonly EpisodePlace[], feed: string, guid: string): EpisodePlace | undefined {
  const key = episodeKey(feed, guid);
  return list.find((p) => placeKey(p) === key);
}

/** Where an episode starts: where it stopped, or the beginning when it was finished or never played. */
export function startAt(place: EpisodePlace | undefined): number {
  return place && !place.finished ? place.at : 0;
}

/** Continue listening: the episodes started and not finished, the one played last first. */
export function continueListening(list: readonly EpisodePlace[], limit = CONTINUE_SHOWN): EpisodePlace[] {
  return list
    .filter((p) => !p.finished && p.at >= STARTED_AFTER)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, limit);
}

/** What an episode's row says about how far it got: "18 min left", "Played", or null when it wasn't started. */
export function placeLabel(place: EpisodePlace | undefined): string | null {
  if (!place) return null;
  if (place.finished) return 'Played';
  const length = lengthOf(place);
  if (!length) return `Started, ${clock(place.at)} in`;
  return `${Math.max(1, Math.round((length - place.at) / 60))} min left`;
}

/** How far through it is, 0 to 1, for a progress bar; null when its length isn't known. */
export function placeShare(place: EpisodePlace): number | null {
  const length = lengthOf(place);
  return length ? Math.max(0, Math.min(1, place.at / length)) : null;
}

/** The kept list, read leniently: anything unreadable is dropped. */
export function parsePlaces(raw: unknown): EpisodePlace[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.flatMap((x): EpisodePlace[] => {
    if (!x || typeof x !== 'object') return [];
    const o = x as Record<string, unknown>;
    const { feed, guid, title, audio, language, at, updatedAt } = o;
    if (typeof feed !== 'string' || !feed || typeof guid !== 'string' || !guid || typeof audio !== 'string' || !audio) return [];
    if (typeof title !== 'string' || typeof language !== 'string' || typeof at !== 'number' || typeof updatedAt !== 'number') return [];
    const key = episodeKey(feed, guid);
    if (seen.has(key)) return [];
    seen.add(key);
    const positive = (v: unknown) => (typeof v === 'number' && v > 0 ? v : null);
    return [{
      kind: 'episode', feed, guid, title, audio, language: language as EpisodePlace['language'],
      show: typeof o.show === 'string' ? o.show : '', artwork: typeof o.artwork === 'string' ? o.artwork : '',
      seconds: positive(o.seconds), duration: positive(o.duration), at: Math.max(0, at), finished: o.finished === true, updatedAt,
    }];
  }).slice(0, PLACES_KEPT);
}

/** An episode's place as a queue item to play again from where it stopped. */
export function placeItem(place: EpisodePlace): QueuedEpisode {
  const { at, duration: _duration, finished, updatedAt: _updatedAt, ...episode } = place;
  return finished || at <= 0 ? episode : { ...episode, resume: at };
}

/**
 * The episode a prepared text plays (its Watch), as Up Next would play it, so its place is the same
 * one its show's list and Up Next keep. Null for any other text, and for one from a server too old to
 * say which episode it is.
 */
export function watchedEpisode(text: { title: string; language: GlossLanguage; podcast?: { feed?: string; guid?: string; show: string; artwork: string; audio: string } }): QueuedEpisode | null {
  const p = text.podcast;
  if (!p?.feed || !p.guid || !p.audio) return null;
  return { kind: 'episode', feed: p.feed, guid: p.guid, title: text.title, show: p.show, artwork: p.artwork, audio: p.audio, language: text.language, seconds: null };
}
