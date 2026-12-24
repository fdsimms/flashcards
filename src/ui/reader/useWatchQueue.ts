import { useEffect, useMemo, useState } from 'react';
import type { Api } from '../../reader/api';
import { queuePosition, watchQueue, type QueueItem, type QueuePosition, type ShelfEntry, type WatchList } from '../../reader/watchPlaylist';
import { useWatchListState } from './watchList';
import { useEpisodeListState } from './useEpisodeView';
import { useWatchedVideos } from './useWatchedVideos';

/** What Watch's playlist bar and list show: the list's videos, and where the one playing is. */
export type WatchQueue = { list: WatchList; queue: QueueItem[]; position: QueuePosition | null };

/** How often the queue asks again while a video of it is being prepared, so Watch hears when its lines are ready. */
const PREPARING_POLL_MS = 5000;

/**
 * The queue for the list Watch was opened from, or null when it wasn't opened from one (or `listId` isn't
 * the list held). Every video of the list is in it; the server says which have a text (`/api/videos/shelf`),
 * read again each time the video playing changes (so one just read to the end shows as watched), every few
 * seconds while one is being prepared, and when `refresh` changes. A read that fails keeps the last answer,
 * and the bar stays hidden until there is one.
 */
export function useWatchQueue(api: Api | null, listId: string | undefined, refresh = 0): WatchQueue | null {
  const { list, now } = useWatchListState();
  const archived = useEpisodeListState().archived;
  const marked = useWatchedVideos();
  const [shelf, setShelf] = useState<Map<string, ShelfEntry> | null>(null);
  // Videos marked watched from outside the app (the MCP's mark_videos_watched): they read Watched here as they do in the list.
  const [serverMarked, setServerMarked] = useState<readonly string[]>([]);
  const [tick, setTick] = useState(0);
  const active = list && listId && list.id === listId ? list : null;
  const language = now?.language;
  const videoId = now?.videoId ?? null;

  useEffect(() => {
    if (!api || !active || !language) return;
    let current = true;
    api.videoShelf(language, active.videos.map((v) => v.id)).then(
      (got) => {
        if (!current) return;
        setShelf(new Map(got.videos.map((v) => [v.video_id, { textId: v.text_id, preparing: v.preparing, watched: v.watched }])));
        setServerMarked(got.marked);
      },
      () => undefined,
    );
    return () => { current = false; };
  }, [api, active, language, videoId, refresh, tick]);

  const preparing = !!shelf && [...shelf.values()].some((s) => s.preparing);
  useEffect(() => {
    if (!preparing) return;
    const timer = setInterval(() => setTick((t) => t + 1), PREPARING_POLL_MS);
    return () => clearInterval(timer);
  }, [preparing]);

  const hidden = active ? archived[active.id] : undefined;
  return useMemo(() => {
    if (!active || !shelf) return null;
    const queue = watchQueue(active, (id) => shelf.get(id), new Set(hidden ?? []), serverMarked.length ? new Set([...marked, ...serverMarked]) : marked, videoId);
    return { list: active, queue, position: queuePosition(queue, videoId) };
  }, [active, shelf, hidden, marked, serverMarked, videoId]);
}
