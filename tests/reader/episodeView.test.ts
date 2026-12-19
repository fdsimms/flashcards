import { describe, expect, it } from 'vitest';
import { countLine, progressLine, DEFAULT_VIDEO_VIEW, DEFAULT_VIEW, emptyLine, EMPTY_LIST_STATE, parseListState, viewEpisodes, viewOf, viewVideos, videoViewOf, withArchived, withVideoView, withView, ARCHIVED_KEPT, type ViewContext, type ViewEpisode } from '../../src/reader/episodeView';
import type { EpisodePlace } from '../../src/reader/episodePlaces';

const ep = (guid: string, published: string | null, seconds: number | null, extra: Partial<ViewEpisode> = {}): ViewEpisode => ({ guid, published, seconds, ...extra });
const place = (finished: boolean): EpisodePlace => ({ kind: 'episode', feed: 'f', guid: 'x', title: 't', show: 's', artwork: '', audio: 'a', language: 'th', seconds: 600, at: finished ? 0 : 100, duration: 600, finished, updatedAt: 1 });
const ctx = (over: Partial<ViewContext> = {}): ViewContext => ({ place: () => undefined, downloaded: () => false, archived: new Set(), marked: () => false, known: () => undefined, ...over });
const guids = (list: ViewEpisode[]) => list.map((e) => e.guid);

const list = [
  ep('mid', new Date(2026, 5, 10).toISOString(), 1200),
  ep('new', new Date(2026, 6, 22).toISOString(), 720),
  ep('undated', null, null),
  ep('old', new Date(2026, 0, 3).toISOString(), 3000),
];

describe('episode view', () => {
  it('sorts by date and length, with anything missing last either way', () => {
    expect(guids(viewEpisodes(list, { sort: 'newest', filter: 'all' }, ctx()))).toEqual(['new', 'mid', 'old', 'undated']);
    expect(guids(viewEpisodes(list, { sort: 'oldest', filter: 'all' }, ctx()))).toEqual(['old', 'mid', 'new', 'undated']);
    expect(guids(viewEpisodes(list, { sort: 'shortest', filter: 'all' }, ctx()))).toEqual(['new', 'mid', 'old', 'undated']);
    expect(guids(viewEpisodes(list, { sort: 'longest', filter: 'all' }, ctx()))).toEqual(['old', 'mid', 'new', 'undated']);
  });

  it('puts the most known first for Easiest first, with episodes not scored last', () => {
    const known: Record<string, number> = { mid: 0.91, new: 0.97, old: 0.91 };
    expect(guids(viewEpisodes(list, { sort: 'easiest', filter: 'all' }, ctx({ known: (g) => known[g] })))).toEqual(['new', 'mid', 'old', 'undated']);
    // Until the scores come in, the list keeps the feed's order.
    expect(guids(viewEpisodes(list, { sort: 'easiest', filter: 'all' }, ctx()))).toEqual(['mid', 'new', 'undated', 'old']);
  });

  it('keeps the feed order for ties', () => {
    const same = [ep('a', null, null), ep('b', null, null), ep('c', null, null)];
    expect(guids(viewEpisodes(same, { sort: 'oldest', filter: 'all' }, ctx()))).toEqual(['a', 'b', 'c']);
  });

  it('filters by what was played', () => {
    const places: Record<string, EpisodePlace> = { new: place(true), mid: place(false) };
    const c = ctx({ place: (g) => places[g] });
    const run = (filter: 'unplayed' | 'progress' | 'played') => guids(viewEpisodes(list, { sort: 'newest', filter }, c));
    expect(run('played')).toEqual(['new']);
    expect(run('progress')).toEqual(['mid']);
    expect(run('unplayed')).toEqual(['mid', 'old', 'undated']);
  });

  it('counts an episode marked played outside the app as played, even in progress or with no place', () => {
    const places: Record<string, EpisodePlace> = { mid: place(false) };
    const c = ctx({ place: (g) => places[g], marked: (g) => g === 'mid' || g === 'old' });
    const run = (filter: 'unplayed' | 'progress' | 'played') => guids(viewEpisodes(list, { sort: 'newest', filter }, c));
    expect(run('played')).toEqual(['mid', 'old']);
    expect(run('progress')).toEqual([]);
    expect(run('unplayed')).toEqual(['new', 'undated']);
  });

  it('filters downloaded and on-Listen episodes', () => {
    const withText = [ep('a', null, null, { text_id: 4 }), ep('b', null, null, { text_id: 5, preparing: true }), ep('c', null, null)];
    expect(guids(viewEpisodes(withText, { sort: 'newest', filter: 'listen' }, ctx()))).toEqual(['a']);
    expect(guids(viewEpisodes(withText, { sort: 'newest', filter: 'downloaded' }, ctx({ downloaded: (g) => g === 'c' })))).toEqual(['c']);
  });

  it('hides archived episodes from every filter but Archived', () => {
    const c = ctx({ archived: new Set(['mid']) });
    expect(guids(viewEpisodes(list, DEFAULT_VIEW, c))).not.toContain('mid');
    expect(guids(viewEpisodes(list, { sort: 'newest', filter: 'unplayed' }, c))).not.toContain('mid');
    expect(guids(viewEpisodes(list, { sort: 'newest', filter: 'archived' }, c))).toEqual(['mid']);
  });

  it('says how many are shown, and what an empty list means', () => {
    expect(countLine(31, 31)).toBeNull();
    expect(countLine(23, 31)).toBe('23 of 31 episodes');
    expect(emptyLine('archived')).toBe('No episodes are archived.');
    expect(emptyLine('played')).toBe('No episodes match this filter.');
    expect(countLine(2, 9, 'videos')).toBe('2 of 9 videos');
    expect(progressLine(157, 206, 'watched')).toBe('157 of 206 watched');
    expect(progressLine(0, 12, 'played')).toBe('0 of 12 played');
    expect(progressLine(0, 0, 'watched')).toBeNull();
    expect(emptyLine('all', 'video')).toBe('Every video is archived.');
    expect(emptyLine('all', 'video', true)).toBe('Every video is watched or archived.');
  });

  describe('videos', () => {
    const vids = [{ id: 'a', seconds: 600 }, { id: 'b', seconds: 120 }, { id: 'c', seconds: null }, { id: 'd', seconds: 900 }];
    const shelf: Record<string, { textId: number; preparing: boolean; watched: boolean }> = {
      a: { textId: 1, preparing: false, watched: true },
      b: { textId: 2, preparing: false, watched: false },
      c: { textId: 3, preparing: true, watched: false },
    };
    const v = (sort: 'listed' | 'reversed' | 'shortest' | 'longest', filter: 'all' | 'unwatched' | 'watched' | 'listen' | 'unprepared' | 'archived', archived: string[] = [], marked: string[] = [], hideWatched = false) =>
      viewVideos(vids, { sort, filter, hideWatched }, { shelf: (id) => shelf[id], archived: new Set(archived), marked: new Set(marked) }).map((x) => x.id);

    it('orders as listed, reversed, or by length with no length last', () => {
      expect(v('listed', 'all')).toEqual(['a', 'b', 'c', 'd']);
      expect(v('reversed', 'all')).toEqual(['d', 'c', 'b', 'a']);
      expect(v('shortest', 'all')).toEqual(['b', 'a', 'd', 'c']);
      expect(v('longest', 'all')).toEqual(['d', 'a', 'b', 'c']);
    });

    it('filters by the shelf and hides archived ones except under Archived', () => {
      expect(v('listed', 'unwatched')).toEqual(['b', 'c', 'd']);
      expect(v('listed', 'watched')).toEqual(['a']);
      expect(v('listed', 'listen')).toEqual(['a', 'b']);
      expect(v('listed', 'unprepared')).toEqual(['d']);
      expect(v('listed', 'all', ['b'])).toEqual(['a', 'c', 'd']);
      expect(v('listed', 'archived', ['b'])).toEqual(['b']);
    });

    it('counts a video marked watched by hand, prepared or not', () => {
      expect(v('listed', 'watched', [], ['d'])).toEqual(['a', 'd']);
      expect(v('listed', 'unwatched', [], ['b', 'd'])).toEqual(['c']);
    });

    it('leaves watched videos out when asked, except under Watched and Archived', () => {
      expect(v('listed', 'all', [], [], true)).toEqual(['b', 'c', 'd']);
      expect(v('listed', 'all', [], ['d'], true)).toEqual(['b', 'c']);
      expect(v('listed', 'listen', [], [], true)).toEqual(['b']);
      expect(v('listed', 'watched', [], [], true)).toEqual(['a']);
      expect(v('listed', 'archived', ['a'], [], true)).toEqual(['a']);
    });

    it('keeps a view per list and drops the default one', () => {
      let s = withVideoView(EMPTY_LIST_STATE, 'PL1', { sort: 'shortest', filter: 'unwatched', hideWatched: false });
      expect(videoViewOf(s, 'PL1')).toEqual({ sort: 'shortest', filter: 'unwatched', hideWatched: false });
      expect(videoViewOf(s, 'other')).toEqual(DEFAULT_VIDEO_VIEW);
      s = withVideoView(s, 'PL1', DEFAULT_VIDEO_VIEW);
      expect(s.videoViews).toEqual({});
      // Hide watched alone is a view worth keeping, and reads back after a restart.
      s = withVideoView(s, 'PL1', { ...DEFAULT_VIDEO_VIEW, hideWatched: true });
      expect(parseListState(JSON.parse(JSON.stringify(s))).videoViews).toEqual({ PL1: { sort: 'listed', filter: 'all', hideWatched: true } });
      // A view saved before the switch existed reads as off.
      expect(parseListState({ videoViews: { PL2: { sort: 'longest', filter: 'all' } } }).videoViews).toEqual({ PL2: { sort: 'longest', filter: 'all', hideWatched: false } });
    });
  });

  it('keeps a view per show and drops the default one', () => {
    let s = withView(EMPTY_LIST_STATE, 'f', { sort: 'oldest', filter: 'unplayed' });
    expect(viewOf(s, 'f')).toEqual({ sort: 'oldest', filter: 'unplayed' });
    expect(viewOf(s, 'other')).toEqual(DEFAULT_VIEW);
    s = withView(s, 'f', DEFAULT_VIEW);
    expect(s.views).toEqual({});
  });

  it('archives and unarchives, once each, and forgets a show with none', () => {
    let s = withArchived(EMPTY_LIST_STATE, 'f', ['a', 'b'], true);
    s = withArchived(s, 'f', ['a'], true);
    expect(s.archived.f).toEqual(['b', 'a']);
    s = withArchived(s, 'f', ['a', 'b'], false);
    expect(s.archived).toEqual({});
  });

  it('keeps only the latest archived per show', () => {
    const many = Array.from({ length: ARCHIVED_KEPT + 5 }, (_, i) => `g${i}`);
    const s = withArchived(EMPTY_LIST_STATE, 'f', many, true);
    expect(s.archived.f).toHaveLength(ARCHIVED_KEPT);
    expect(s.archived.f.at(-1)).toBe(`g${ARCHIVED_KEPT + 4}`);
  });

  it('reads what the phone kept leniently', () => {
    expect(parseListState({
      views: { f: { sort: 'oldest', filter: 'nonsense' }, g: { sort: 'newest', filter: 'all' }, h: 4 },
      archived: { f: ['a', 'a', 3, ''], g: [], h: 'x' },
    })).toEqual({ views: { f: { sort: 'oldest', filter: 'all' } }, videoViews: {}, archived: { f: ['a'] } });
    expect(parseListState({ videoViews: { p: { sort: 'longest', filter: 'bad' }, q: { sort: 'listed', filter: 'all' } } }).videoViews).toEqual({ p: { sort: 'longest', filter: 'all', hideWatched: false } });
    expect(parseListState(null)).toEqual(EMPTY_LIST_STATE);
    expect(parseListState([])).toEqual(EMPTY_LIST_STATE);
  });
});
