import { describe, expect, it } from 'vitest';
import { isVideoTime, keepVideoPlace, parseVideoFile, videoPlaceLine, videoPlaceOf, videoShare, videoShareLabel, videoStartAt, VIDEO_PLACES_KEPT, watchParams, type VideoPlace, type WatchedVideo } from '../../src/reader/videoPlace';

const video: WatchedVideo = { id: 'abc123', textId: 7, title: 'Ordering street food', channel: 'Thai Lessons', language: 'th', list: null };
const other: WatchedVideo = { ...video, id: 'zzz999', title: 'Another' };

describe("a video's place", () => {
  it('is kept with how far in it is and its length, newest first, once', () => {
    let list = keepVideoPlace([], video, 477, 1931);
    list = keepVideoPlace(list, other, 60, 600);
    list = keepVideoPlace(list, video, 500, null);
    expect(list.map((p) => [p.id, p.at, p.duration])).toEqual([['abc123', 500, 1931], ['zzz999', 60, 600]]);
  });

  it("isn't taken from the player's 0 before it starts, only from one after", () => {
    expect(isVideoTime(false, 0)).toBe(false);
    expect(isVideoTime(false, 477_000)).toBe(true);
    expect(isVideoTime(true, 0)).toBe(true);
  });

  it("isn't kept for a tap on Play stopped in the first seconds, and leaves the others alone", () => {
    const before = keepVideoPlace([], other, 300, 1200);
    expect(keepVideoPlace([], video, 4, 1931)).toEqual([]);
    expect(keepVideoPlace(before, video, 4, 1931)).toEqual(before);
  });

  it('goes back near the start for a video that was already kept', () => {
    const list = keepVideoPlace(keepVideoPlace([], video, 300, 1931), video, 2, 1931);
    expect(videoPlaceOf(list, 'abc123')?.at).toBe(2);
  });

  it('is dropped within the last half minute, and then starts from the beginning', () => {
    const list = keepVideoPlace(keepVideoPlace([], video, 300, 1931), video, 1910, 1931);
    expect(list).toEqual([]);
    expect(videoStartAt(videoPlaceOf(list, 'abc123'))).toBe(0);
  });

  it('starts where it stopped', () => {
    expect(videoStartAt(videoPlaceOf(keepVideoPlace([], video, 300, 1931), 'abc123'))).toBe(300);
  });

  it('keeps only the latest few', () => {
    let list: VideoPlace[] = [];
    for (let i = 0; i < VIDEO_PLACES_KEPT + 5; i++) list = keepVideoPlace(list, { ...video, id: `v${i}` }, 100, 1000);
    expect(list).toHaveLength(VIDEO_PLACES_KEPT);
    expect(list[0].id).toBe(`v${VIDEO_PLACES_KEPT + 4}`);
  });
});

describe("the way back to a video's Watch", () => {
  const place: VideoPlace = { ...video, at: 477.8, duration: 1931 };

  it("opens its text from where it stopped, playing", () => {
    expect(watchParams(place)).toEqual({ text: '7', at: '477', play: '1' });
  });

  it('opens a video with no text yet by its id and language, and keeps the list', () => {
    expect(watchParams({ ...place, textId: null, list: 'playlist:PL1' })).toEqual({ video: 'abc123', language: 'th', at: '477', list: 'playlist:PL1', play: '1' });
  });

  it("leaves out `at` for the first second", () => {
    expect(watchParams({ ...place, at: 0.5 })).toEqual({ text: '7', play: '1' });
  });
});

describe('the line under the title', () => {
  it('is the channel', () => {
    expect(videoPlaceLine({ ...video, at: 477, duration: 1931 })).toBe('Thai Lessons');
  });

  it('is how far in it is when the channel is not known', () => {
    expect(videoPlaceLine({ ...video, channel: '', at: 477, duration: 1931 })).toBe('7:57 of 32:11');
    expect(videoPlaceLine({ ...video, channel: '', at: 477, duration: null })).toBe('7:57');
  });
});

describe('the kept file', () => {
  it('reads back what was written', () => {
    const file = { places: [{ ...video, list: 'channel:UC1', at: 12, duration: 90 }], pill: false };
    expect(parseVideoFile(JSON.parse(JSON.stringify(file)))).toEqual(file);
  });

  it('shows the pill unless it was closed, and drops anything unreadable', () => {
    expect(parseVideoFile(null)).toEqual({ places: [], pill: true });
    expect(parseVideoFile({ places: [{ id: 'x', title: 'T' }, 5, null] })).toEqual({ places: [], pill: true });
  });

  it('keeps one place for a video', () => {
    const p = { ...video, at: 5, duration: null };
    expect(parseVideoFile({ places: [p, { ...p, at: 9 }] }).places).toHaveLength(1);
  });
});

describe("the bar on a video's picture", () => {
  it('is how far in it stopped', () => {
    expect(videoShare({ ...video, at: 30, duration: 120 })).toBe(0.25);
    expect(videoShare({ ...video, at: 130, duration: 120 })).toBe(1);
    expect(videoShareLabel(0.25)).toBe('25% watched');
  });

  it('is absent with no place or no length', () => {
    expect(videoShare(undefined)).toBeNull();
    expect(videoShare({ ...video, at: 30, duration: null })).toBeNull();
    expect(videoShare({ ...video, at: 0, duration: 120 })).toBeNull();
    expect(videoShareLabel(null)).toBeNull();
  });
});
