import { useEffect, useRef } from 'react';
import type { Api, GlossLanguage } from '../../reader/api';
import { endCounts, reachedEnd } from '../../reader/finished';
import type { QueueItem, QueuePosition } from '../../reader/watchPlaylist';
import { onWatchPick, setWatchNow } from './watchList';
import { useWatchQueue, type WatchQueue } from './useWatchQueue';

/**
 * What Watch does with the playlist or channel list it was opened from (docs/read-and-listen/architecture.md,
 * "Playlists, channels and shows as pages"), whether the video playing has a text (ReadWatch) or not (WatchVideo): tells the list which
 * video is playing, switches when a row of the list sheet is tapped, and goes on to the next one when the
 * video ends, stopping after the last. Whether or not it was opened from a list, the video counts as
 * watched once it plays into its last part (`reachedEnd`, src/reader/finished.ts): `finished` is then
 * called, once per video (it logs it as read, or marks it watched). Starting it is not enough, and the
 * player reporting an end far from the end isn't one. `bar` is what the playlist bar shows, null when
 * Watch wasn't opened from a list or its videos aren't known yet. `queue` is the whole of it, for Up next.
 */
export function useWatchPlaylist({ api, videoId, language, list, onSwitch, finished, refresh }: {
  api: Api;
  videoId: string | undefined;
  language: GlossLanguage | undefined;
  list: string | undefined;
  onSwitch: (item: QueueItem, autoplay: boolean) => void;
  /** The video was watched to its last part: logs it as read, or marks it watched. A failure is the caller's to keep quiet. */
  finished: () => void;
  refresh?: number;
}): {
  bar: { title: string; position: QueuePosition } | null;
  queue: WatchQueue | null;
  switchTo: (item: QueueItem) => void;
  onEnded: () => void;
  /** The player's time and, once it knows it, the video's length, both in milliseconds. */
  onTime: (ms: number, lengthMs?: number) => void;
} {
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

  // Where the video is, in seconds, and the video it's counted for; reset when another starts.
  const last = useRef<{ id: string | undefined; seconds: number; length: number | null }>({ id: videoId, seconds: 0, length: null });
  if (last.current.id !== videoId) last.current = { id: videoId, seconds: 0, length: null };
  const counted = useRef<string | undefined>(undefined);
  const finishedNow = useRef(finished);
  finishedNow.current = finished;
  const count = () => {
    if (!videoId || counted.current === videoId) return;
    counted.current = videoId;
    finishedNow.current();
  };

  const onTime = (ms: number, lengthMs?: number) => {
    const length = lengthMs ? lengthMs / 1000 : last.current.length;
    last.current = { id: videoId, seconds: ms / 1000, length };
    if (reachedEnd(ms / 1000, length)) count();
  };

  const switchTo = (item: QueueItem) => onSwitch(item, true);
  const onEnded = () => {
    if (!endCounts(last.current.seconds, last.current.length)) return;
    count();
    if (here?.position.next) switchTo(here.position.next);
  };
  return { bar: here, queue: wq, switchTo, onEnded, onTime };
}
