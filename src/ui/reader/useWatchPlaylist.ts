import { useEffect, useRef } from 'react';
import type { Api, ReaderText } from '../../reader/api';
import type { QueueItem, QueuePosition } from '../../reader/watchPlaylist';
import { onWatchPick, setWatchNow } from './watchList';
import { useWatchQueue } from './useWatchQueue';

/**
 * What Watch does with the playlist or channel list it was opened from (docs/read-and-listen/architecture.md,
 * "Playlists"): tells the list which video is playing, switches when a row of the list sheet is tapped, and
 * when the video plays to its end logs it as read (as Finished does) and goes on to the next one that can be
 * played, stopping after the last. `bar` is what the playlist bar shows, null when Watch wasn't opened from a
 * list or its videos aren't known yet.
 */
export function useWatchPlaylist({ api, text, list, onSwitch, logFinished }: {
  api: Api;
  text: ReaderText | null;
  list: string | undefined;
  onSwitch: (textId: number, autoplay: boolean) => void;
  /** Logs the video as read to the end; once only, and a failure is thrown. */
  logFinished: () => Promise<void>;
}): { bar: { title: string; position: QueuePosition } | null; switchTo: (item: QueueItem) => void; onEnded: () => void } {
  const wq = useWatchQueue(api, list);
  const videoId = text?.video?.id;
  const language = text?.language;

  // The list sheet reads which video is playing from here.
  useEffect(() => {
    if (list && videoId && language) setWatchNow({ videoId, language });
  }, [list, videoId, language]);

  // A row tapped in the list sheet, behind which Watch is open.
  const switching = useRef(onSwitch);
  switching.current = onSwitch;
  useEffect(() => (list ? onWatchPick((textId) => switching.current(textId, true)) : undefined), [list]);

  // Only the video this screen shows: the list still holds the last one for a moment after a switch.
  const position = wq?.position && wq.queue[wq.position.index]?.id === videoId ? wq.position : null;
  const here = position && wq ? { title: wq.list.title, position } : null;

  const switchTo = (item: QueueItem) => onSwitch(item.textId, true);
  const onEnded = () => {
    if (!here) return;
    // A failure to log it doesn't stop the next video: the Finished button is still there to try again.
    void logFinished().catch(() => undefined);
    if (here.position.next) switchTo(here.position.next);
  };
  return { bar: here, switchTo, onEnded };
}
