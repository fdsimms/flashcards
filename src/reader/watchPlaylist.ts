// A playlist or channel watched as a playlist (docs/read-and-listen/architecture.md, "Playlists, channels and shows as pages"): every
// one of its videos plays on Watch, prepared for reading along or not, so the queue holds them all, in
// the list's order or shuffled. Which one Play starts with, where the one playing is among them, and
// what Watch opens for each. Pure, so it's tested. Nothing here grades a card or touches the collection.

/** A playlist's or channel's video as the list screen has it. */
export type WatchListVideo = { id: string; title: string; channel: string; seconds: number | null };

/** The channel all of a list's videos share, said once above them; '' for a list of several channels' videos. */
export function sharedChannel(videos: readonly { channel: string }[]): string {
  const channels = new Set(videos.map((v) => v.channel));
  return channels.size === 1 ? [...channels][0] : '';
}

/**
 * The list Watch was opened from: kept in memory by `watchList.ts` so Watch needs no request to YouTube.
 * `order` is the shuffled order of its ids once Shuffle was tapped, null for the list's own.
 */
export type WatchList = { id: string; title: string; channel: string; videos: WatchListVideo[]; order: readonly string[] | null };

/** What the server says of a video in the language: its text, whether that is still being made, whether it was read to the end. */
export type ShelfEntry = { textId: number; preparing: boolean; watched: boolean };

/** A video of the list, with its text when it has one (prepared for reading along) and whether it was watched. */
export type QueueItem = WatchListVideo & { textId: number | null; preparing: boolean; watched: boolean };

/** The list's videos in the order they play: shuffled when `order` is set (any not in it after, as listed). */
function inOrder(list: WatchList): WatchListVideo[] {
  if (!list.order) return list.videos;
  const at = new Map(list.order.map((id, i) => [id, i]));
  return [...list.videos].sort((a, b) => (at.get(a.id) ?? Infinity) - (at.get(b.id) ?? Infinity));
}

/**
 * Every video Watch can play from the list, in the order they play. An archived one is left out,
 * unless it is the one playing, so the list still shows where you are. Watched is the server's (read
 * to the end, or marked from outside the app) or a mark made on this phone (`marked`).
 */
export function watchQueue(list: WatchList, shelf: (id: string) => ShelfEntry | undefined, archived: ReadonlySet<string>, marked: ReadonlySet<string>, currentId: string | null): QueueItem[] {
  const queue: QueueItem[] = [];
  for (const v of inOrder(list)) {
    if (archived.has(v.id) && v.id !== currentId) continue;
    const have = shelf(v.id);
    queue.push({ ...v, textId: have?.textId ?? null, preparing: !!have?.preparing, watched: !!have?.watched || marked.has(v.id) });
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

/** "3 of 206": the position among the list's videos. */
export function positionLine(p: Pick<QueuePosition, 'index' | 'total'>): string {
  return `${p.index + 1} of ${p.total}`;
}

/** Whether a video's text is made, so Watch reads along with it. */
export const isReadable = (v: Pick<QueueItem, 'textId' | 'preparing'>): boolean => v.textId !== null && !v.preparing;

/** What a video of a list says under its title: being prepared, watched, ready to read along, or nothing. */
export function videoStatus(v: Pick<QueueItem, 'textId' | 'preparing' | 'watched'>): 'Being prepared' | 'Watched' | 'Ready to read along' | null {
  if (v.preparing) return 'Being prepared';
  if (v.watched) return 'Watched';
  return isReadable(v) ? 'Ready to read along' : null;
}

/** What Watch opens for a video: its text when it's prepared, else the video itself, which plays without one. */
export function watchTarget(v: Pick<QueueItem, 'id' | 'textId' | 'preparing'>): { text: string } | { video: string } {
  return isReadable(v) ? { text: String(v.textId) } : { video: v.id };
}

/** Where Play starts: the first video not yet watched, or the first one when all are. Null for an empty queue. */
export function firstToPlay(queue: readonly QueueItem[]): QueueItem | null {
  return queue.find((v) => !v.watched) ?? queue[0] ?? null;
}

/** The ids in a random order (Fisher-Yates), `random` given so a test can pin it. */
export function shuffledIds(ids: readonly string[], random: () => number = Math.random): string[] {
  const out = [...ids];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
