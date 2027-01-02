// How a show's episode list, or a playlist's or channel's video list, is ordered and narrowed
// (docs/read-and-listen/architecture.md, "Sorting, filtering and archiving episodes"): the sort and
// the filter each list keeps, and the items archived out of it. Pure, so it's tested; src/ui/reader/useEpisodeView.ts keeps the
// file on the phone. Nothing here grades a card or touches the server.
import type { EpisodePlace } from './episodePlaces';

export type EpisodeSort = 'newest' | 'oldest' | 'easiest' | 'shortest' | 'longest';
export type EpisodeFilter = 'all' | 'unplayed' | 'progress' | 'played' | 'downloaded' | 'listen' | 'archived';
export type EpisodeView = { sort: EpisodeSort; filter: EpisodeFilter };

export const DEFAULT_VIEW: EpisodeView = { sort: 'newest', filter: 'all' };

/** The sorts and filters in the order their menus list them, with the words each shows. */
export const SORTS: readonly { value: EpisodeSort; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'easiest', label: 'Easiest first' },
  { value: 'shortest', label: 'Shortest first' },
  { value: 'longest', label: 'Longest first' },
];
export const FILTERS: readonly { value: EpisodeFilter; label: string }[] = [
  { value: 'all', label: 'All episodes' },
  { value: 'unplayed', label: 'Not played' },
  { value: 'progress', label: 'In progress' },
  { value: 'played', label: 'Played' },
  { value: 'downloaded', label: 'Downloaded' },
  { value: 'listen', label: 'On Listen' },
  { value: 'archived', label: 'Archived' },
];

export const sortLabel = (sort: EpisodeSort): string => SORTS.find((s) => s.value === sort)?.label ?? SORTS[0].label;
export const filterLabel = (filter: EpisodeFilter): string => FILTERS.find((f) => f.value === filter)?.label ?? FILTERS[0].label;

/** The most archived episodes kept per show; the oldest archived go first. */
export const ARCHIVED_KEPT = 1000;
/** The most shows whose view or archive is kept. */
export const SHOWS_KEPT = 100;

/** An episode as the view needs it: the list's own fields. */
export type ViewEpisode = { guid: string; published?: string | null; seconds?: number | null; text_id?: number | null; preparing?: boolean };

/** What the view reads about an episode that the list itself doesn't say. */
export type ViewContext = {
  place: (guid: string) => EpisodePlace | undefined;
  downloaded: (guid: string) => boolean;
  archived: ReadonlySet<string>;
  /** Marked played from outside the app (the MCP's mark_episodes_played), which the server keeps: it counts as played with no place on the phone. */
  marked: (guid: string) => boolean;
  /** How much of the episode the deck knows (`/api/podcasts/known`), for Easiest first; undefined until it's scored, or when it can't be. */
  known: (guid: string) => number | undefined;
};

/**
 * Whether the filter keeps `e`. Archived episodes are out of every filter but Archived, which holds
 * only them. Not played is every episode not played to its end, so one in progress is still there.
 */
export function matchesFilter(e: ViewEpisode, filter: EpisodeFilter, ctx: ViewContext): boolean {
  const archived = ctx.archived.has(e.guid);
  if (filter === 'archived') return archived;
  if (archived) return false;
  const place = ctx.place(e.guid);
  const played = !!place?.finished || ctx.marked(e.guid);
  switch (filter) {
    case 'all': return true;
    case 'unplayed': return !played;
    case 'progress': return !!place && !played;
    case 'played': return played;
    case 'downloaded': return ctx.downloaded(e.guid);
    case 'listen': return e.text_id != null && !e.preparing;
  }
}

const dateOf = (e: ViewEpisode): number | null => {
  if (!e.published) return null;
  const t = new Date(e.published).getTime();
  return Number.isNaN(t) ? null : t;
};

/**
 * The episodes the view shows. An episode missing what the sort goes by (no date, no length, no score)
 * goes last either way, and ties keep the feed's own order. Easiest first is the most known first.
 */
export function viewEpisodes<T extends ViewEpisode>(episodes: readonly T[], view: EpisodeView, ctx: ViewContext): T[] {
  const kept = episodes.map((e, i) => ({ e, i })).filter(({ e }) => matchesFilter(e, view.filter, ctx));
  const key = ({ e }: { e: T }): number | null =>
    view.sort === 'newest' || view.sort === 'oldest' ? dateOf(e)
      : view.sort === 'easiest' ? ctx.known(e.guid) ?? null
        : e.seconds && e.seconds > 0 ? e.seconds : null;
  const up = view.sort === 'oldest' || view.sort === 'shortest';
  kept.sort((a, b) => {
    const x = key(a);
    const y = key(b);
    if (x === null || y === null) return x === y ? a.i - b.i : x === null ? 1 : -1;
    return x === y ? a.i - b.i : up ? x - y : y - x;
  });
  return kept.map(({ e }) => e);
}

/** "23 of 31 episodes" once the view leaves some out, or null when it shows them all. */
export function countLine(shown: number, total: number, noun: 'episodes' | 'videos' = 'episodes'): string | null {
  return shown === total ? null : `${shown} of ${total} ${noun}`;
}

/** "157 of 206 watched" (a video list) or "12 of 40 played" (a show), whatever the view shows, or null for a list with nothing in it. */
export function progressLine(done: number, total: number, verb: 'watched' | 'played'): string | null {
  return total > 0 ? `${done} of ${total} ${verb}` : null;
}

/** What the list says when the view leaves nothing. `hidingWatched` is a video list that leaves out the watched ones. */
export function emptyLine(filter: string, noun: 'episode' | 'video' = 'episode', hidingWatched = false): string {
  if (filter === 'archived') return `No ${noun}s are archived.`;
  if (filter === 'all') return hidingWatched ? `Every ${noun} is watched or archived.` : `Every ${noun} is archived.`;
  return `No ${noun}s match this filter.`;
}

export type VideoSort = 'listed' | 'reversed' | 'shortest' | 'longest';
export type VideoFilter = 'all' | 'unwatched' | 'watched' | 'listen' | 'unprepared' | 'archived';
/** `hideWatched` leaves watched videos out of the list (a watched video is still under Watched and Archived). */
export type VideoView = { sort: VideoSort; filter: VideoFilter; hideWatched: boolean };

/** A playlist's or a channel's videos start as YouTube lists them. */
export const DEFAULT_VIDEO_VIEW: VideoView = { sort: 'listed', filter: 'all', hideWatched: false };

export const VIDEO_SORTS: readonly { value: VideoSort; label: string }[] = [
  { value: 'listed', label: 'As listed' },
  { value: 'reversed', label: 'Reverse order' },
  { value: 'shortest', label: 'Shortest first' },
  { value: 'longest', label: 'Longest first' },
];
export const VIDEO_FILTERS: readonly { value: VideoFilter; label: string }[] = [
  { value: 'all', label: 'All videos' },
  { value: 'unwatched', label: 'Not watched' },
  { value: 'watched', label: 'Watched' },
  { value: 'listen', label: 'On Listen' },
  { value: 'unprepared', label: 'Not prepared' },
  { value: 'archived', label: 'Archived' },
];

/** What the video view reads about a video that the list itself doesn't say: its text on the shelf, if it has one. */
export type VideoContext = {
  shelf: (id: string) => { textId: number; preparing: boolean; watched: boolean } | undefined;
  archived: ReadonlySet<string>;
  /** The videos marked watched by hand (videoMarks.ts); they count as watched whether or not they're on the shelf. */
  marked: ReadonlySet<string>;
};

/**
 * The videos the view shows. Archived videos are out of every filter but Archived. A video with no
 * length goes last under the length sorts; ties keep YouTube's order.
 */
export function viewVideos<T extends { id: string; seconds: number | null }>(videos: readonly T[], view: VideoView, ctx: VideoContext): T[] {
  const kept = videos.map((v, i) => ({ v, i })).filter(({ v }) => {
    const archived = ctx.archived.has(v.id);
    if (view.filter === 'archived') return archived;
    if (archived) return false;
    const have = ctx.shelf(v.id);
    // Under Watched it would leave nothing, so the switch only applies to the other filters.
    if (view.hideWatched && view.filter !== 'watched' && (have?.watched || ctx.marked.has(v.id))) return false;
    switch (view.filter) {
      case 'all': return true;
      case 'unwatched': return !have?.watched && !ctx.marked.has(v.id);
      case 'watched': return !!have?.watched || ctx.marked.has(v.id);
      case 'listen': return !!have && !have.preparing;
      case 'unprepared': return !have;
    }
  });
  if (view.sort === 'reversed') kept.reverse();
  else if (view.sort !== 'listed') {
    const up = view.sort === 'shortest';
    kept.sort((a, b) => {
      const x = a.v.seconds && a.v.seconds > 0 ? a.v.seconds : null;
      const y = b.v.seconds && b.v.seconds > 0 ? b.v.seconds : null;
      if (x === null || y === null) return x === y ? a.i - b.i : x === null ? 1 : -1;
      return x === y ? a.i - b.i : up ? x - y : y - x;
    });
  }
  return kept.map(({ v }) => v);
}

/** Every video's id in the view's sort, archived and watched ones too: the order Up next and Watch go through. The filter only narrows what's listed. */
export function videoOrder(videos: readonly { id: string; seconds: number | null }[], sort: VideoSort): string[] {
  const everything: VideoContext = { shelf: () => undefined, archived: new Set(), marked: new Set() };
  return viewVideos(videos, { sort, filter: 'all', hideWatched: false }, everything).map((v) => v.id);
}

/**
 * The sort and filter each show keeps (`views`, by feed) and each playlist or channel (`videoViews`, by its
 * id), and the guids or video ids archived out of each list (`archived`, by the same key).
 */
export type EpisodeListState = { views: Record<string, EpisodeView>; videoViews: Record<string, VideoView>; archived: Record<string, string[]> };

export const EMPTY_LIST_STATE: EpisodeListState = { views: {}, videoViews: {}, archived: {} };

export const videoViewOf = (state: EpisodeListState, id: string): VideoView => state.videoViews[id] ?? DEFAULT_VIDEO_VIEW;

/** The state with a playlist's or channel's view set; the default view isn't kept. */
export function withVideoView(state: EpisodeListState, id: string, view: VideoView): EpisodeListState {
  const { [id]: _old, ...rest } = state.videoViews;
  const isDefault = view.sort === DEFAULT_VIDEO_VIEW.sort && view.filter === DEFAULT_VIDEO_VIEW.filter && view.hideWatched === DEFAULT_VIDEO_VIEW.hideWatched;
  return { ...state, videoViews: isDefault ? rest : { ...rest, [id]: view } };
}

export const viewOf = (state: EpisodeListState, feed: string): EpisodeView => state.views[feed] ?? DEFAULT_VIEW;

/** The state with `feed`'s view set; the default view isn't kept. */
export function withView(state: EpisodeListState, feed: string, view: EpisodeView): EpisodeListState {
  const { [feed]: _old, ...rest } = state.views;
  const isDefault = view.sort === DEFAULT_VIEW.sort && view.filter === DEFAULT_VIEW.filter;
  return { ...state, views: isDefault ? rest : { ...rest, [feed]: view } };
}

/** The state with `guids` of `feed` archived or not. A show left with none archived isn't kept. */
export function withArchived(state: EpisodeListState, feed: string, guids: readonly string[], on: boolean): EpisodeListState {
  const before = state.archived[feed] ?? [];
  const next = on ? [...before.filter((g) => !guids.includes(g)), ...guids].slice(-ARCHIVED_KEPT) : before.filter((g) => !guids.includes(g));
  const { [feed]: _old, ...rest } = state.archived;
  return { ...state, archived: next.length ? { ...rest, [feed]: next } : rest };
}

const SORT_VALUES = new Set<string>(SORTS.map((s) => s.value));
const FILTER_VALUES = new Set<string>(FILTERS.map((f) => f.value));

/** What the phone kept, read leniently: anything unreadable is dropped. */
export function parseListState(raw: unknown): EpisodeListState {
  if (!raw || typeof raw !== 'object') return EMPTY_LIST_STATE;
  const { views, videoViews, archived } = raw as Record<string, unknown>;
  const outViews: Record<string, EpisodeView> = {};
  if (views && typeof views === 'object') {
    for (const [feed, v] of Object.entries(views as Record<string, unknown>).slice(0, SHOWS_KEPT)) {
      if (!feed || !v || typeof v !== 'object') continue;
      const { sort, filter } = v as Record<string, unknown>;
      const view: EpisodeView = {
        sort: typeof sort === 'string' && SORT_VALUES.has(sort) ? (sort as EpisodeSort) : DEFAULT_VIEW.sort,
        filter: typeof filter === 'string' && FILTER_VALUES.has(filter) ? (filter as EpisodeFilter) : DEFAULT_VIEW.filter,
      };
      if (view.sort !== DEFAULT_VIEW.sort || view.filter !== DEFAULT_VIEW.filter) outViews[feed] = view;
    }
  }
  const outVideoViews: Record<string, VideoView> = {};
  if (videoViews && typeof videoViews === 'object') {
    const sorts = new Set<string>(VIDEO_SORTS.map((x) => x.value));
    const filters = new Set<string>(VIDEO_FILTERS.map((x) => x.value));
    for (const [id, v] of Object.entries(videoViews as Record<string, unknown>).slice(0, SHOWS_KEPT)) {
      if (!id || !v || typeof v !== 'object') continue;
      const { sort, filter, hideWatched } = v as Record<string, unknown>;
      const view: VideoView = {
        sort: typeof sort === 'string' && sorts.has(sort) ? (sort as VideoSort) : DEFAULT_VIDEO_VIEW.sort,
        filter: typeof filter === 'string' && filters.has(filter) ? (filter as VideoFilter) : DEFAULT_VIDEO_VIEW.filter,
        hideWatched: hideWatched === true,
      };
      if (view.sort !== DEFAULT_VIDEO_VIEW.sort || view.filter !== DEFAULT_VIDEO_VIEW.filter || view.hideWatched) outVideoViews[id] = view;
    }
  }
  const outArchived: Record<string, string[]> = {};
  if (archived && typeof archived === 'object') {
    for (const [feed, list] of Object.entries(archived as Record<string, unknown>).slice(0, SHOWS_KEPT)) {
      if (!feed || !Array.isArray(list)) continue;
      const guids = [...new Set(list.filter((g): g is string => typeof g === 'string' && g !== ''))].slice(-ARCHIVED_KEPT);
      if (guids.length) outArchived[feed] = guids;
    }
  }
  return { views: outViews, videoViews: outVideoViews, archived: outArchived };
}
