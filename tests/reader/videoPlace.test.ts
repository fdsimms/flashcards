import { describe, expect, it } from 'vitest';
import { keepVideoPlace, parseVideoPlace, videoPlaceLine, watchParams, type VideoPlace, type WatchedVideo } from '../../src/reader/videoPlace';

const video: WatchedVideo = { id: 'abc123', textId: 7, title: 'Ordering street food', channel: 'Thai Lessons', language: 'th', list: null };
const other: WatchedVideo = { ...video, id: 'zzz999', title: 'Another' };

describe("a video's place", () => {
  it('is kept with how far in it is and its length', () => {
    expect(keepVideoPlace(null, video, 477, 1931)).toMatchObject({ id: 'abc123', at: 477, duration: 1931 });
  });

  it('keeps the length it knew when the player has not said it again', () => {
    const before = keepVideoPlace(null, video, 100, 1931);
    expect(keepVideoPlace(before, video, 200, null)?.duration).toBe(1931);
  });

  it("isn't kept for a tap on Play stopped in the first seconds, and leaves the last video's place alone", () => {
    const before = keepVideoPlace(null, other, 300, 1200);
    expect(keepVideoPlace(null, video, 4, 1931)).toBeNull();
    expect(keepVideoPlace(before, video, 4, 1931)).toBe(before);
  });

  it('goes back to the start for the same video once it was already kept', () => {
    const before = keepVideoPlace(null, video, 300, 1931);
    expect(keepVideoPlace(before, video, 2, 1931)?.at).toBe(2);
  });

  it('is dropped within the last half minute: nothing is left to go back to', () => {
    const before = keepVideoPlace(null, video, 300, 1931);
    expect(keepVideoPlace(before, video, 1910, 1931)).toBeNull();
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
    const place: VideoPlace = { ...video, list: 'channel:UC1', at: 12, duration: 90 };
    expect(parseVideoPlace(JSON.parse(JSON.stringify(place)))).toEqual(place);
  });

  it('drops anything unreadable', () => {
    expect(parseVideoPlace(null)).toBeNull();
    expect(parseVideoPlace([])).toBeNull();
    expect(parseVideoPlace({ id: 'x', title: 'T' })).toBeNull();
  });
});
