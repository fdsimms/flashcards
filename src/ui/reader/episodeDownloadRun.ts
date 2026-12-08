import type { Api } from '../../reader/api';
import type { NetworkPath } from '../../core/connection';
import { hasRoom, mayDownloadEpisode, planShow, playedToRemove } from '../../reader/episodeDownloads';
import { episodeDownloads } from './episodeDownloadStore';
import { episodePlacesNow, loadEpisodePlaces } from './useEpisodePlaces';

let running: Promise<void> | null = null;
let again = false;

/**
 * One pass over the shows set to Download new episodes (src/reader/episodeDownloads.ts): deletes what
 * Remove after playing takes, then for each show reads its episodes from the server, deletes the
 * automatic downloads that have dropped out of its newest few, and downloads the new ones, one at a
 * time, while the connection and Most space to use allow. The app runs it (EpisodeAutoDownloads.tsx)
 * and so does the background task (episodeBackgroundTask.ts); a pass asked for while one runs makes
 * that one go round again once it ends (a show turned on mid-pass), rather than starting a second.
 * `path` is read before each download, since it can change.
 */
export function runEpisodeDownloads(api: Api, path: () => NetworkPath, stop: () => boolean = () => false): Promise<void> {
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      do {
        again = false;
        await pass(api, path, stop);
      } while (again && !stop());
    } finally {
      running = null;
    }
  })();
  return running;
}

async function pass(api: Api, path: () => NetworkPath, stop: () => boolean): Promise<void> {
  await Promise.all([episodeDownloads.load(), loadEpisodePlaces()]);
  const settings = () => episodeDownloads.settings();
  if (settings().removePlayed) episodeDownloads.remove(playedToRemove(episodeDownloads.get(), episodePlacesNow(), Date.now()));
  for (const show of episodeDownloads.get().auto) {
    if (stop() || !mayDownloadEpisode(settings(), path(), false)) return;
    let listed;
    try {
      listed = (await api.podcastEpisodes(show.language, show.feed)).episodes;
    } catch {
      continue; // The server or the show's feed didn't answer: the next pass tries again.
    }
    const plan = planShow(episodeDownloads.get(), show, listed, episodePlacesNow());
    episodeDownloads.remove(plan.drop);
    for (const draft of plan.fetch) {
      if (stop() || !mayDownloadEpisode(settings(), path(), false) || !hasRoom(episodeDownloads.get(), settings().space)) return;
      // Turned off while this show's pass was running.
      if (!episodeDownloads.get().auto.some((s) => s.feed === show.feed)) break;
      try {
        await episodeDownloads.download(draft);
      } catch {
        // Cut off, or the show's site refused: the next pass tries again.
      }
    }
  }
}
