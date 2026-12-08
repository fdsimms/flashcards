// How a show's episode list is ordered and narrowed (docs/read-and-listen/architecture.md,
// "Sorting, filtering and archiving episodes"): the sort and the filter each show keeps, and the
// episodes archived out of its list. Pure, so it's tested; src/ui/reader/useEpisodeView.ts keeps the
// file on the phone. Nothing here grades a card or touches the server.
import type { EpisodePlace } from './episodePlaces';

export type EpisodeSort = 'newest' | 'oldest' | 'shortest' | 'longest';
export type EpisodeFilter = 'all' | 'unplayed' | 'progress' | 'played' | 'downloaded' | 'listen' | 'archived';
export type EpisodeView = { sort: EpisodeSort; filter: EpisodeFilter };

export const DEFAULT_VIEW: EpisodeView = { sort: 'newest', filter: 'all' };

/** The sorts and filters in the order their menus list them, with the words each shows. */
export const SORTS: readonly { value: EpisodeSort; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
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
  switch (filter) {
    case 'all': return true;
    case 'unplayed': return !place?.finished;
    case 'progress': return !!place && !place.finished;
    case 'played': return !!place?.finished;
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
 * The episodes the view shows. An episode missing what the sort goes by (no date, no length) goes last
 * either way, and ties keep the feed's own order.
 */
export function viewEpisodes<T extends ViewEpisode>(episodes: readonly T[], view: EpisodeView, ctx: ViewContext): T[] {
  const kept = episodes.map((e, i) => ({ e, i })).filter(({ e }) => matchesFilter(e, view.filter, ctx));
  const key = ({ e }: { e: T }): number | null =>
    view.sort === 'newest' || view.sort === 'oldest' ? dateOf(e) : e.seconds && e.seconds > 0 ? e.seconds : null;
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
export function countLine(shown: number, total: number): string | null {
  return shown === total ? null : `${shown} of ${total} episodes`;
}

/** What the list says when the view leaves nothing. */
export function emptyLine(filter: EpisodeFilter): string {
  return filter === 'archived' ? 'No episodes are archived.' : filter === 'all' ? 'Every episode is archived.' : 'No episodes match this filter.';
}

/** The sort and filter each show keeps, and the guids archived out of each show's list, by feed. */
export type EpisodeListState = { views: Record<string, EpisodeView>; archived: Record<string, string[]> };

export const EMPTY_LIST_STATE: EpisodeListState = { views: {}, archived: {} };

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
  const { views, archived } = raw as Record<string, unknown>;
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
  const outArchived: Record<string, string[]> = {};
  if (archived && typeof archived === 'object') {
    for (const [feed, list] of Object.entries(archived as Record<string, unknown>).slice(0, SHOWS_KEPT)) {
      if (!feed || !Array.isArray(list)) continue;
      const guids = [...new Set(list.filter((g): g is string => typeof g === 'string' && g !== ''))].slice(-ARCHIVED_KEPT);
      if (guids.length) outArchived[feed] = guids;
    }
  }
  return { views: outViews, archived: outArchived };
}
