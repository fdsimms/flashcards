import type { Api, PodcastFollow } from '../../reader/api';
import { saveFollowsCopy } from '../../reader/podcastStorage';
import { episodeDownloads } from './episodeDownloadStore';

/**
 * Stops following a show, on the server first, and returns the list without it. Only a followed show
 * downloads its new episodes, so that goes off too; what's downloaded stays. Throws when the server
 * refuses, with nothing changed.
 */
export async function unfollowShow(api: Api, followed: readonly PodcastFollow[], show: { feed: string; title: string; artwork: string; language: PodcastFollow['language'] }): Promise<PodcastFollow[]> {
  await api.unfollowPodcast(show.feed);
  episodeDownloads.setAuto({ feed: show.feed, title: show.title, artwork: show.artwork, language: show.language }, false);
  const next = followed.filter((f) => f.feed !== show.feed);
  saveFollowsCopy(next);
  return next;
}
