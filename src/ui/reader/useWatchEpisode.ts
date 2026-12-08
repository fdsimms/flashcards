import { useEffect, useMemo, useState } from 'react';
import type { ReaderText } from '../../reader/api';
import { placeOf, startAt, watchedEpisode } from '../../reader/episodePlaces';
import { useAudioQueue } from '../useAudioQueue';
import { episodePlacesNow, keepEpisodePlace, loadEpisodePlaces } from './useEpisodePlaces';

/**
 * A prepared episode on Watch shares its place with Up Next and its show's list ("Playing an
 * episode"): it starts where it stopped (or at `at` seconds, from Now Playing's Read along), its place
 * is kept as it plays, and leaving Watch while it plays carries it on in Up Next from that second,
 * as leaving a lesson that's playing does. Undefined props for a text that isn't an episode, or one
 * from a server too old to say which episode it is (EpisodePane then starts at the beginning).
 */
export function useWatchEpisode(text: ReaderText | null, at: number | undefined) {
  const queue = useAudioQueue();
  const episode = useMemo(() => (text ? watchedEpisode(text) : null), [text?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- the same text read again is the same episode
  const [start, setStart] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (!text) return;
    if (!episode) { setStart(0); return; }
    let live = true;
    void loadEpisodePlaces().then(() => {
      if (live) setStart(at ?? startAt(placeOf(episodePlacesNow(), episode.feed, episode.guid)));
    });
    return () => { live = false; };
  }, [episode, text?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- `at` is read once, as Watch opens
  if (!episode) return { startAt: text ? 0 : undefined };
  return {
    startAt: start,
    onPlace: (seconds: number, duration: number | null) => keepEpisodePlace(episode, seconds, duration),
    onLeave: (seconds: number, duration: number | null, playing: boolean) => {
      keepEpisodePlace(episode, seconds, duration);
      // Up Next starts it from the place just kept.
      if (playing) queue.playNow(episode);
    },
  };
}
