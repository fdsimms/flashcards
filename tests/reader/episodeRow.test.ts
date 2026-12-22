import { describe, expect, it } from 'vitest';
import type { EpisodePlace } from '../../src/reader/episodePlaces';
import { playPill } from '../../src/reader/episodeRow';

const place = (over: Partial<EpisodePlace>) => ({ at: 600, duration: 1500, seconds: null, finished: false, updatedAt: 0, ...over }) as EpisodePlace;
const episode = { marked: false, place: undefined, seconds: 1860, audio: true };

describe("an episode row's play button", () => {
  it('says the length of one not started', () => {
    expect(playPill(episode)).toEqual({ text: '31 min', played: false, share: null });
  });

  it('says how much is left of a started one, with how far through it is', () => {
    expect(playPill({ ...episode, place: place({}) })).toEqual({ text: '15 min left', played: false, share: 0.4 });
  });

  it('says Played for a finished listen or a mark', () => {
    expect(playPill({ ...episode, place: place({ finished: true }) })?.text).toBe('Played');
    expect(playPill({ ...episode, marked: true, place: place({}) })).toEqual({ text: 'Played', played: true, share: null });
  });

  it('says Play with no length, and nothing when there is no audio either', () => {
    expect(playPill({ ...episode, seconds: null })?.text).toBe('Play');
    expect(playPill({ ...episode, seconds: null, audio: false })).toBeNull();
  });
});
