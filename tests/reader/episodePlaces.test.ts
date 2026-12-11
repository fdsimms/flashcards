import { describe, expect, it } from 'vitest';
import { episodeItem } from '../../src/reader/audioQueue';
import {
  continueListening, keepPlace, markFinished, markUnfinished, parsePlaces, placeItem, placeLabel, placeOf, placeShare, PLACES_KEPT, startAt, watchedEpisode,
} from '../../src/reader/episodePlaces';

const show = { feed: 'https://feeds.example.com/riam', title: 'RIAM THAI', artwork: '' };
const ep = (guid: string, seconds: number | null = 1200) => episodeItem(show, { guid, title: `EP ${guid}`, audio: `https://cdn.example.com/${guid}.mp3`, seconds }, 'th');

describe("an episode's place", () => {
  it('is kept with the newest first, once', () => {
    let list = keepPlace([], ep('1'), 300, 1200, 1000);
    list = keepPlace(list, ep('2'), 60, 1180, 2000);
    list = keepPlace(list, ep('1'), 320, null, 3000);
    expect(list.map((p) => [p.guid, p.at, p.duration])).toEqual([['1', 320, 1200], ['2', 60, 1180]]);
  });

  it("isn't kept for a tap on Play stopped in the first seconds", () => {
    expect(keepPlace([], ep('1'), 4, 1200, 1000)).toEqual([]);
  });

  it('moves back to the start once an earlier place goes back near it', () => {
    const list = keepPlace(keepPlace([], ep('1'), 300, 1200, 1000), ep('1'), 2, 1200, 2000);
    expect(placeOf(list, show.feed, '1')).toMatchObject({ at: 2, finished: false });
  });

  it('counts the last half minute as finished, and a finished one starts from the beginning', () => {
    const list = keepPlace([], ep('1'), 1180, 1200, 1000);
    const place = placeOf(list, show.feed, '1');
    expect(place).toMatchObject({ finished: true, at: 0 });
    expect(startAt(place)).toBe(0);
    expect(placeLabel(place)).toBe('Played');
    expect(placeItem(place!).resume).toBeUndefined();
  });

  it('is finished when it plays to its end, even with no length known', () => {
    const list = markFinished([], ep('1', null), null, 1000);
    expect(placeOf(list, show.feed, '1')?.finished).toBe(true);
  });

  it('says how much is left, from the length the player found or else the feed', () => {
    const place = placeOf(keepPlace([], ep('1', 1500), 94, 1149, 1000), show.feed, '1')!;
    expect(placeLabel(place)).toBe('18 min left');
    expect(placeShare(place)).toBeCloseTo(94 / 1149);
    expect(placeLabel(placeOf(keepPlace([], ep('2', null), 94, null, 1000), show.feed, '2'))).toBe('Started, 1:34 in');
    expect(placeLabel(undefined)).toBeNull();
    expect(startAt(place)).toBe(94);
    expect(placeItem(place).resume).toBe(94);
  });

  it('lists the episodes started and not finished under Continue listening, the one played last first', () => {
    let list = keepPlace([], ep('1'), 300, 1200, 3000);
    list = keepPlace(list, ep('2'), 1190, 1200, 4000);
    list = keepPlace(list, ep('3'), 60, 1200, 1000);
    expect(continueListening(list).map((p) => p.guid)).toEqual(['1', '3']);
    expect(continueListening(list, 1).map((p) => p.guid)).toEqual(['1']);
  });

  it('keeps at most PLACES_KEPT, dropping the oldest', () => {
    let list = keepPlace([], ep('first'), 60, 1200, 0);
    for (let i = 0; i < PLACES_KEPT; i++) list = keepPlace(list, ep(String(i)), 60, 1200, i + 1);
    expect(list).toHaveLength(PLACES_KEPT);
    expect(placeOf(list, show.feed, 'first')).toBeUndefined();
  });

  it('reads the kept file leniently', () => {
    const list = keepPlace([], ep('1'), 300, 1200, 1000);
    expect(parsePlaces(JSON.parse(JSON.stringify(list)))).toEqual(list);
    expect(parsePlaces([null, { feed: 'x' }, ...list, ...list])).toEqual(list);
    expect(parsePlaces('nope')).toEqual([]);
  });
});

describe("a prepared episode's text", () => {
  const podcast = { show: 'RIAM THAI', artwork: '', audio: 'https://cdn.example.com/2.mp3', times: [] as [number, number][] };
  it('is the same episode as its show list gives, so it shares its place', () => {
    const item = watchedEpisode({ title: 'EP 2', language: 'th', podcast: { ...podcast, feed: show.feed, guid: '2' } });
    expect(item && placeOf(keepPlace([], item, 300, 1200, 1), show.feed, '2')?.at).toBe(300);
  });
  it("isn't one when the server didn't say which episode it is, or for another text", () => {
    expect(watchedEpisode({ title: 'EP 2', language: 'th', podcast })).toBeNull();
    expect(watchedEpisode({ title: 'A story', language: 'th' })).toBeNull();
  });
});

describe('marking an episode not played', () => {
  it('drops a finished place so the episode starts over untagged', () => {
    const list = markFinished(keepPlace([], ep('2'), 60, 1200, 500), ep('1'), null, 1000);
    const after = markUnfinished(list, ep('1'));
    expect(placeOf(after, show.feed, '1')).toBeUndefined();
    expect(placeLabel(placeOf(after, show.feed, '1'))).toBeNull();
    expect(placeOf(after, show.feed, '2')).toBeDefined();
  });

  it('leaves an episode in progress alone', () => {
    const list = keepPlace([], ep('1'), 300, 1200, 1000);
    expect(markUnfinished(list, ep('1'))).toEqual(list);
  });
});
