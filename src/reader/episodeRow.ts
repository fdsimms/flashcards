import { placeLabel, placeShare, type EpisodePlace } from './episodePlaces';

/** What an episode row's play button says: its length, how much is left, or that it was played. */
export type PlayPill = {
  text: string;
  played: boolean;
  /** How far through a started one is, 0 to 1, for the bar; null for none. */
  share: number | null;
};

/** Null only for an episode with nothing to play and no length to say. */
export function playPill({ marked, place, seconds, audio }: { marked: boolean; place: EpisodePlace | undefined; seconds: number | null | undefined; audio: boolean }): PlayPill | null {
  if (marked || place?.finished) return { text: 'Played', played: true, share: null };
  const left = placeLabel(place);
  if (place && left) return { text: left, played: false, share: placeShare(place) };
  if (seconds) return { text: `${Math.max(1, Math.round(seconds / 60))} min`, played: false, share: null };
  return audio ? { text: 'Play', played: false, share: null } : null;
}
