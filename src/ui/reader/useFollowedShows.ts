import { useEffect, useState } from 'react';
import type { Api, PodcastEpisode, PodcastFollow } from '../../reader/api';
import { newEpisodeGuids } from '../../reader/podcasts';
import { loadFollowsCopy, saveFollowsCopy } from '../../reader/podcastStorage';
import { NEWEST_IN_MENU } from '../../reader/youtubeChannel';

/**
 * The podcasts followed, and how many new episodes with a transcript each has (by feed), once its
 * feed has been read. The list is the server's, with the phone's copy standing in when it can't be
 * reached. Read again whenever `refresh` changes (Listen bumps it each time it comes into view), and
 * not at all while `on` is false (Settings, Reading and listening, Texts, videos and podcasts, Podcasts). Listen's Shows you
 * follow and A podcast's Following both count through here, so the two never disagree.
 */
export function useFollowedShows(api: Api, on: boolean, refresh = 0) {
  const [followed, setFollowed] = useState<PodcastFollow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  // Whether the list has been read (from the server or the copy), so a show can wait for it before it opens.
  const [loaded, setLoaded] = useState(false);
  // Each show's newest episodes that play (by feed), for its touch and hold on Listen.
  const [newest, setNewest] = useState<Record<string, PodcastEpisode[]>>({});
  useEffect(() => {
    if (!on) return;
    let live = true;
    void (async () => {
      let list: PodcastFollow[];
      try {
        list = (await api.podcastFollows()).shows;
        saveFollowsCopy(list);
      } catch {
        list = await loadFollowsCopy();
      }
      if (!live) return;
      setFollowed(list);
      setLoaded(true);
      for (const show of list) {
        api.podcastEpisodes(show.language, show.feed).then((got) => {
          if (!live) return;
          setCounts((c) => ({ ...c, [show.feed]: newEpisodeGuids(got.episodes, show.seen_guid).length }));
          setNewest((n) => ({ ...n, [show.feed]: got.episodes.filter((e) => e.audio).slice(0, NEWEST_IN_MENU) }));
        }, () => undefined);
      }
    })();
    return () => { live = false; };
  }, [api, on, refresh]);
  return { followed, setFollowed, counts, setCounts, newest, loaded };
}
