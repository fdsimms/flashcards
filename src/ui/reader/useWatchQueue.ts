import { useEffect, useMemo, useState } from 'react';
import type { Api } from '../../reader/api';
import { queuePosition, watchQueue, type QueueItem, type QueuePosition, type ShelfEntry, type WatchList } from '../../reader/watchPlaylist';
import { useWatchListState } from './watchList';
import { useEpisodeListState } from './useEpisodeView';

/** What Watch's playlist bar and list show: the videos of the list that can be played, and where the one playing is. */
export type WatchQueue = { list: WatchList; queue: QueueItem[]; position: QueuePosition | null };

/**
 * The queue for the list Watch was opened from, or null when it wasn't opened from one (or `listId` isn't
 * the list held). The server says which of its videos are on the shelf (`/api/videos/shelf`), read again
 * each time the video playing changes, so one just read to the end shows as watched. A read that fails
 * keeps the last answer, and the bar stays hidden until there is one.
 */
export function useWatchQueue(api: Api | null, listId: string | undefined): WatchQueue | null {
  const { list, now } = useWatchListState();
  const archived = useEpisodeListState().archived;
  const [shelf, setShelf] = useState<Map<string, ShelfEntry> | null>(null);
  const active = list && listId && list.id === listId ? list : null;
  const language = now?.language;
  const videoId = now?.videoId ?? null;

  useEffect(() => {
    if (!api || !active || !language) return;
    let current = true;
    api.videoShelf(language, active.videos.map((v) => v.id)).then(
      (got) => { if (current) setShelf(new Map(got.videos.map((v) => [v.video_id, { textId: v.text_id, preparing: v.preparing, watched: v.watched }]))); },
      () => undefined,
    );
    return () => { current = false; };
  }, [api, active, language, videoId]);

  const hidden = active ? archived[active.id] : undefined;
  return useMemo(() => {
    if (!active || !shelf) return null;
    const queue = watchQueue(active, (id) => shelf.get(id), new Set(hidden ?? []), videoId);
    return { list: active, queue, position: queuePosition(queue, videoId) };
  }, [active, shelf, hidden, videoId]);
}
