import { describe, expect, it } from 'vitest';
import { countLine, DEFAULT_VIEW, emptyLine, EMPTY_LIST_STATE, parseListState, viewEpisodes, viewOf, withArchived, withView, ARCHIVED_KEPT, type ViewContext, type ViewEpisode } from '../../src/reader/episodeView';
import type { EpisodePlace } from '../../src/reader/episodePlaces';

const ep = (guid: string, published: string | null, seconds: number | null, extra: Partial<ViewEpisode> = {}): ViewEpisode => ({ guid, published, seconds, ...extra });
const place = (finished: boolean): EpisodePlace => ({ kind: 'episode', feed: 'f', guid: 'x', title: 't', show: 's', artwork: '', audio: 'a', language: 'th', seconds: 600, at: finished ? 0 : 100, duration: 600, finished, updatedAt: 1 });
const ctx = (over: Partial<ViewContext> = {}): ViewContext => ({ place: () => undefined, downloaded: () => false, archived: new Set(), ...over });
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
    })).toEqual({ views: { f: { sort: 'oldest', filter: 'all' } }, archived: { f: ['a'] } });
    expect(parseListState(null)).toEqual(EMPTY_LIST_STATE);
    expect(parseListState([])).toEqual(EMPTY_LIST_STATE);
  });
});
