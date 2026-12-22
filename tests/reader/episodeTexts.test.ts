import { describe, expect, it } from 'vitest';
import type { PodcastEpisodes, Shelf } from '../../src/reader/api';
import { episodeKey } from '../../src/reader/audioQueue';
import { fromEpisodes, fromShelf, fromText, parseEpisodeTexts, playerText } from '../../src/reader/episodeTexts';

const feed = 'https://show.example/feed';
const podcast = { show: 'Show', artwork: '', feed, guid: '1' };
const key = episodeKey(feed, '1');

describe('episodeTexts', () => {
  it('learns a prepared episode from the shelf and from a text', () => {
    const shelf = { texts: [], own: [{ id: 7, podcast }, { id: 8 }] } as unknown as Shelf;
    expect(fromShelf({}, shelf)).toEqual({ [key]: 7 });
    expect(fromText({}, { id: 9, podcast: { ...podcast, audio: 'a', times: [] } })).toEqual({ [key]: 9 });
  });

  it('hands back the same map when nothing changed', () => {
    const map = { [key]: 7 };
    expect(fromText(map, { id: 7, podcast: { ...podcast, audio: 'a', times: [] } })).toBe(map);
  });

  it("goes by a show's list: an episode with no text, or one being made again, is taken out", () => {
    const listed = (e: object) => ({ show: { feed }, episodes: [{ guid: '1', ...e }] }) as unknown as PodcastEpisodes;
    expect(fromEpisodes({}, listed({ text_id: 7 }))).toEqual({ [key]: 7 });
    expect(fromEpisodes({ [key]: 7 }, listed({ text_id: null }))).toEqual({});
    expect(fromEpisodes({ [key]: 7 }, listed({ text_id: 7, preparing: true }))).toEqual({});
  });

  it('keeps the plain player when the text is out of reach', () => {
    const map = { [key]: 7 };
    expect(playerText(map, key, { unreachable: false, kept: () => false })).toBe(7);
    expect(playerText(map, key, { unreachable: true, kept: () => true })).toBe(7);
    expect(playerText(map, key, { unreachable: true, kept: () => false })).toBeNull();
    expect(playerText(map, 'other', { unreachable: false, kept: () => true })).toBeNull();
  });

  it('reads a saved map leniently', () => {
    expect(parseEpisodeTexts({ a: 1, b: 'x' })).toEqual({ a: 1 });
    expect(parseEpisodeTexts(null)).toEqual({});
  });
});
