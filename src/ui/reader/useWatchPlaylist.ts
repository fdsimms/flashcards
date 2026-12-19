import { useEffect, useRef } from 'react';
import type { Api, GlossLanguage } from '../../reader/api';
import type { QueueItem, QueuePosition } from '../../reader/watchPlaylist';
import { onWatchPick, setWatchNow } from './watchList';
import { useWatchQueue, type WatchQueue } from './useWatchQueue';

/**
 * What Watch does with the playlist or channel list it was opened from (docs/read-and-listen/architecture.md,
 * "Playlists, channels and shows as pages"), whether the video playing has a text (ReadWatch) or not (WatchVideo): tells the list which
 * video is playing, switches when a row of the list sheet is tapped, and when the video plays to its end
 * calls `finished` (which logs it as read, or marks it watched) and goes on to the next one, stopping after
 * the last. `bar` is what the playlist bar shows, null when Watch wasn't opened from a list or its videos
 * aren't known yet. `queue` is the whole of it, for Up next.
 */
export function useWatchPlaylist({ api, videoId, language, list, onSwitch, finished, refresh }: {
  api: Api;
  videoId: string | undefined;
  language: GlossLanguage | undefined;
  list: string | undefined;
  onSwitch: (item: QueueItem, autoplay: boolean) => void;
  /** The video played to its end: logs it as read, or marks it watched. A failure is the caller's to keep quiet. */
  finished: () => void;
  refresh?: number;
}): { bar: { title: string; position: QueuePosition } | null; queue: WatchQueue | null; switchTo: (item: QueueItem) => void; onEnded: () => void } {
  const wq = useWatchQueue(api, list, refresh);

  // The list sheet reads which video is playing from here.
  useEffect(() => {
    if (list && videoId && language) setWatchNow({ videoId, language });
  }, [list, videoId, language]);

  // A row tapped in the list sheet, behind which Watch is open.
  const switching = useRef(onSwitch);
  switching.current = onSwitch;
  useEffect(() => (list ? onWatchPick((item) => switching.current(item, true)) : undefined), [list]);

  // Only the video this screen shows: the list still holds the last one for a moment after a switch.
  const position = wq?.position && wq.queue[wq.position.index]?.id === videoId ? wq.position : null;
  const here = position && wq ? { title: wq.list.title, position } : null;

  const switchTo = (item: QueueItem) => onSwitch(item, true);
  const onEnded = () => {
    if (!here) return;
    finished();
    if (here.position.next) switchTo(here.position.next);
  };
  return { bar: here, queue: wq, switchTo, onEnded };
}
