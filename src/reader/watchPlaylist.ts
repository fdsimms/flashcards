// Watch's playlist bar and list (docs/read-and-listen/architecture.md, "Playlists"): which of the
// playlist's videos can be played here, and which is before and after the one playing. Pure, so it's
// tested. Nothing here grades a card or touches the collection.

/** A playlist's or channel's video as the list screen has it. */
export type WatchListVideo = { id: string; title: string; channel: string; seconds: number | null };

/** The channel all of a list's videos share, said once above them; '' for a list of several channels' videos. */
export function sharedChannel(videos: readonly { channel: string }[]): string {
  const channels = new Set(videos.map((v) => v.channel));
  return channels.size === 1 ? [...channels][0] : '';
}

/** The list Watch was opened from: kept in memory by `watchList.ts` so Watch needs no request to YouTube. */
export type WatchList = { id: string; title: string; channel: string; videos: WatchListVideo[] };

/** What the server says of a video in the language: its text, whether that is still being made, whether it was read to the end. */
export type ShelfEntry = { textId: number; preparing: boolean; watched: boolean };

/** A video of the list that can be played in Watch now. */
export type QueueItem = WatchListVideo & { textId: number; watched: boolean };

/**
 * The videos Watch can play from the list, in the list's order (YouTube's, whatever sort the list screen
 * is on): those on the shelf and finished preparing. An archived one is left out, unless it is the one
 * playing, so the list still shows where you are.
 */
export function watchQueue(list: WatchList, shelf: (id: string) => ShelfEntry | undefined, archived: ReadonlySet<string>, currentId: string | null): QueueItem[] {
  const queue: QueueItem[] = [];
  for (const v of list.videos) {
    const have = shelf(v.id);
    if (!have || have.preparing) continue;
    if (archived.has(v.id) && v.id !== currentId) continue;
    queue.push({ ...v, textId: have.textId, watched: have.watched });
  }
  return queue;
}

export type QueuePosition = { index: number; total: number; previous: QueueItem | null; next: QueueItem | null };

/** Where the video playing is among the queue, or null when it isn't in it (the list was changed under it). */
export function queuePosition(queue: readonly QueueItem[], currentId: string | null): QueuePosition | null {
  const index = queue.findIndex((v) => v.id === currentId);
  if (index < 0) return null;
  return { index, total: queue.length, previous: queue[index - 1] ?? null, next: queue[index + 1] ?? null };
}

/** "3 of 12 prepared": the position among the videos that can be played, not among all the playlist's. */
export function positionLine(p: Pick<QueuePosition, 'index' | 'total'>): string {
  return `${p.index + 1} of ${p.total} prepared`;
}
