import { useEffect, useState } from 'react';
import type { QueuedEpisode } from '../../reader/audioQueue';
import { readAlongAsk } from '../../reader/podcasts';
import { useApp } from '../AppContext';

/**
 * What Now Playing's Read along button says for the episode playing: its state on the server (on
 * Listen, being prepared, a transcript to add, a price to transcribe, none), read once as Now
 * Playing opens for it. Until that answers, or when the server can't be reached, it is the plain
 * Read along, which still does the right thing on a tap (`readAlongAsk`).
 */
export function useEpisodeReadAlong(episode: QueuedEpisode | null) {
  const api = useApp().reader.api;
  const key = episode ? `${episode.feed}\n${episode.guid}` : null;
  const [read, setRead] = useState<{ key: string; listed: Parameters<typeof readAlongAsk>[0] } | null>(null);
  useEffect(() => {
    if (!api || !episode || !key) return;
    let live = true;
    api.podcastEpisodes(episode.language, episode.feed).then(
      (got) => { if (live) setRead({ key, listed: got.episodes.find((e) => e.guid === episode.guid) }); },
      () => undefined,
    );
    return () => { live = false; };
  }, [api, key]); // eslint-disable-line react-hooks/exhaustive-deps -- the episode is named by its key
  // An answer for the episode before this one (Next item) is not this one's.
  return readAlongAsk(read?.key === key ? read?.listed : undefined);
}
