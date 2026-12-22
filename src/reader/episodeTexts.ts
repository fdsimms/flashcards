// Which podcast episodes have a text to read along with, kept on the phone so that opening an episode's
// player is decided at the tap, with no request (docs/read-and-listen/architecture.md, "Playing an
// episode"). Learned from whatever the server says: the shelf, a show's episodes and a text itself.
// Pure, so it's tested; src/ui/reader/episodeTextStore.ts keeps it.
import type { PodcastEpisodes, ReaderText, Shelf, ShelfText } from './api';
import { episodeKey } from './audioQueue';
import { readableTextId } from './podcasts';

/** Episode keys (audioQueue.ts) to text ids. */
export type EpisodeTexts = Readonly<Record<string, number>>;

/** The map with each entry set, or taken out where it's null; the same map when nothing changes. */
function withEntries(map: EpisodeTexts, entries: readonly (readonly [string, number | null])[]): EpisodeTexts {
  if (entries.every(([key, id]) => (map[key] ?? null) === id)) return map;
  const next = { ...map };
  for (const [key, id] of entries) {
    if (id === null) delete next[key];
    else next[key] = id;
  }
  return next;
}

const entryOf = (id: number, p: { feed?: string; guid?: string } | undefined) => (p?.feed && p.guid ? [[episodeKey(p.feed, p.guid), id] as const] : []);

export function fromShelf(map: EpisodeTexts, shelf: Pick<Shelf, 'texts' | 'own'>): EpisodeTexts {
  return withEntries(map, [...shelf.texts, ...(shelf.own ?? [])].flatMap((t: ShelfText) => entryOf(t.id, t.podcast)));
}

export function fromText(map: EpisodeTexts, text: Pick<ReaderText, 'id' | 'podcast'>): EpisodeTexts {
  return withEntries(map, entryOf(text.id, text.podcast));
}

/** A show's list speaks for each episode on it: one with no text (removed, or being made again) is taken out. */
export function fromEpisodes(map: EpisodeTexts, listed: PodcastEpisodes): EpisodeTexts {
  return withEntries(map, listed.episodes.map((e) => [episodeKey(listed.show.feed, e.guid), readableTextId(e)] as const));
}

export function parseEpisodeTexts(raw: unknown): EpisodeTexts {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(Object.entries(raw).filter((e): e is [string, number] => Number.isInteger(e[1])));
}

/**
 * The text to open an episode's player on, or null for the plain Now Playing: it has none, or the
 * server can't be reached and the text isn't on this iPhone.
 */
export function playerText(map: EpisodeTexts, key: string, at: { unreachable: boolean; kept: (id: number) => boolean }): number | null {
  const id = map[key];
  return id === undefined || (at.unreachable && !at.kept(id)) ? null : id;
}
