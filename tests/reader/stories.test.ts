import { describe, expect, it } from 'vitest';
import type { PastText, ShelfText, StoryListItem } from '../../src/reader/api';
import { episodeItem, episodeSections, storyWriting, orderSections, parseSeasonChoices, seasonOpen, seasonsFold, seasonSummary, storyAt, storyName, storyNext, storyPlace } from '../../src/reader/stories';

const episode = (n: number): ShelfText => ({
  id: 10 + n, title: 'Le zoo', topic: 'Night at the Zoo', topic_id: 1, form: 'story', lines: 12,
  stretch: [], reason: 'story', coverage: 0.95, episode: n,
});

const story = (over: Partial<StoryListItem> = {}): StoryListItem => ({
  id: 1, title: 'Night at the Zoo', about: '', read: 1, season: 1, season_episode: 2, season_length: 8,
  last_recap: '', next: null, writing: false, failed: null, running: true, pinned: false, ...over,
});

describe('a series name', () => {
  it('is the title, else what the learner asked for, else "New series"', () => {
    expect(storyName(story())).toBe('Night at the Zoo');
    expect(storyName(story({ title: '', about: '  A  night\nat the zoo ' }))).toBe('A night at the zoo');
    expect(storyName(story({ title: '', about: 'A detective who only works on rainy days in a small town by the sea' }))).toBe('A detective who only works on rainy days…');
    expect(storyName(story({ title: '', about: '   ' }))).toBe('New series');
  });
});

describe('the Stories list', () => {
  it('says where a running story is, and how much of an ended one was read', () => {
    expect(storyPlace(story({ next: episode(2) }))).toBe('Season 1\nEpisode 2 of 8');
    expect(storyPlace(story({ season: 2, season_episode: 8 }))).toBe('Season 2\nEpisode 8 of 8 (the finale)');
    // A server older than seasons: the running number.
    expect(storyPlace(story({ season: undefined, season_episode: undefined, read: 4 }))).toBe('Episode 5');
    expect(storyPlace(story({ running: false, read: 8 }))).toBe('8 episodes read');
    expect(storyPlace(story({ running: false, read: 1 }))).toBe('1 episode read');
    expect(storyAt(story({ next: episode(2) }))).toBe('Episode 2 of 8');
    expect(storyAt(story({ running: false, read: 8 }))).toBe('8 episodes read');
  });

  it('says whether the next episode is ready, being written, failed, or not asked for yet', () => {
    expect(storyNext(story({ next: episode(2) }))).toEqual({ text: 'Episode 2 is ready', ready: true });
    expect(storyNext(story({ writing: true }))).toEqual({ text: 'Writing episode 2', ready: false });
    expect(storyNext(story({ failed: 'The model was busy.' }))?.text).toBe("Couldn't write episode 2. The server tries again in half an hour.");
    expect(storyNext(story())?.text).toBe("Episode 2 isn't written yet");
    expect(storyNext(story({ running: false }))).toBeNull();
  });

});

describe("a story's page", () => {
  const past = (episode: number): PastText => ({ id: 100 + episode, topic: 'Night at the Zoo', title: `Titre ${episode}`, rating: null, read_at: '2026-11-16T20:00', coverage: 0.95, form: 'story', episode });

  it('lists the episodes read and the next one by season', () => {
    const sections = episodeSections(story({ read: 9, season: 2, season_episode: 2, next: episode(10) }), [1, 2, 3, 4, 5, 6, 7, 8, 9].map(past));
    expect(sections.map((s) => [s.season, s.rows.map((r) => r.episode)])).toEqual([[1, [1, 2, 3, 4, 5, 6, 7, 8]], [2, [9, 10]]]);
    const next = sections[1].rows[1];
    expect(next).toMatchObject({ kind: 'next', title: 'Le zoo', textId: 20, status: 'Episode 10 is ready', ready: true });
  });

  it('names an episode not written yet by its number, and lists no next one for an ended story', () => {
    const [only] = episodeSections(story({ read: 1, writing: true }), [past(1)]);
    expect(only.rows[1]).toMatchObject({ kind: 'next', title: 'Episode 2', textId: null, status: 'Writing episode 2', ready: false, stage: null });
    expect(episodeSections(story({ read: 1, writing: true, stage: 'recording' }), [past(1)])[0].rows[1]).toMatchObject({ stage: 'recording' });
    expect(episodeSections(story({ running: false, read: 1 }), [past(1)])[0].rows.map((r) => r.kind)).toEqual(['read']);
  });

  it('gives Up Next an episode read before as a past text, and the one waiting as a shelf text', () => {
    const running = story({ read: 1, next: episode(2) });
    const [read, next] = episodeSections(running, [past(1)])[0].rows;
    expect(episodeItem(read, running, 'fr')).toEqual({ kind: 'text', textId: 101, title: 'Titre 1', language: 'fr', form: 'story', series: { name: 'Night at the Zoo', episode: 1, storyId: 1 }, from: 'past', past: past(1) });
    expect(episodeItem(next, running, 'fr')).toEqual({ kind: 'text', textId: 12, title: 'Le zoo', language: 'fr', form: 'story', lines: 12, series: { name: 'Night at the Zoo', episode: 2, storyId: 1 }, from: 'shelf' });
    // Not written yet: nothing to play.
    const writing = story({ read: 1, writing: true });
    expect(episodeItem(episodeSections(writing, [past(1)])[0].rows[1], writing, 'fr')).toBeNull();
  });

  it('keeps every episode in one list from a server older than seasons', () => {
    const sections = episodeSections(story({ season: undefined, season_episode: undefined, season_length: undefined, read: 2 }), [past(1), past(2)]);
    expect(sections.map((s) => s.season)).toEqual([0]);
  });
});

describe("a story's seasons", () => {
  const past = (episode: number): PastText => ({ id: 100 + episode, topic: 'Night at the Zoo', title: `Titre ${episode}`, rating: null, read_at: '2026-11-16T20:00', coverage: 0.95, form: 'story', episode });
  const two = () => episodeSections(story({ read: 9, season: 2, season_episode: 2, next: episode(10) }), [1, 2, 3, 4, 5, 6, 7, 8, 9].map(past));

  it('puts the newest season and the newest episode first, or leaves them first to last', () => {
    expect(orderSections(two(), 'newest').map((s) => [s.season, s.rows.map((r) => r.episode)])).toEqual([[2, [10, 9]], [1, [8, 7, 6, 5, 4, 3, 2, 1]]]);
    expect(orderSections(two(), 'oldest').map((s) => s.season)).toEqual([1, 2]);
  });

  it('folds seasons only when there are several', () => {
    expect(seasonsFold(two())).toBe(true);
    expect(seasonsFold(two().slice(0, 1))).toBe(false);
    expect(seasonsFold(episodeSections(story({ season: undefined, season_episode: undefined, season_length: undefined, read: 2 }), [past(1), past(2)]))).toBe(false);
  });

  it('opens the latest season and closes the earlier ones, until the reader chooses', () => {
    expect(seasonOpen(two(), 2, {})).toBe(true);
    expect(seasonOpen(two(), 1, {})).toBe(false);
    expect(seasonOpen(two(), 1, { 1: true })).toBe(true);
    expect(seasonOpen(two(), 2, { 2: false })).toBe(false);
  });

  it('summarizes a season by what is read', () => {
    const [one, twoNd] = two();
    expect(seasonSummary(one)).toBe('8 episodes read');
    expect(seasonSummary(twoNd)).toBe('1 of 2 read');
    expect(seasonSummary({ season: 3, rows: [one.rows[0]] })).toBe('1 episode read');
  });

  it("reads the reader's choices, ignoring what isn't one", () => {
    expect(parseSeasonChoices('{"1":true,"2":false,"x":true,"3":"yes"}')).toEqual({ 1: true, 2: false });
    expect(parseSeasonChoices('nope')).toEqual({});
    expect(parseSeasonChoices(null)).toEqual({});
  });
});

describe('storyWriting', () => {
  it('names the step under way while the next episode is written', () => {
    expect(storyWriting(story({ read: 2, writing: true, stage: 'translating' }))).toBe('Writing episode 3: adding the translations');
    expect(storyWriting(story({ read: 2, writing: true }))).toBe('Writing episode 3: writing the text');
  });

  it('is null when nothing is being written, an episode is waiting, or the story ended', () => {
    expect(storyWriting(story({ writing: false }))).toBeNull();
    expect(storyWriting(story({ writing: true, running: false }))).toBeNull();
  });
});
