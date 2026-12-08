import { describe, expect, test } from 'vitest';
import {
  DEFAULT_DOWNLOAD_SETTINGS, EMPTY_EPISODE_DOWNLOADS, KEEP_NEWEST, REMOVE_PLAYED_AFTER_MS,
  approxBytes, downloadMark, draftOf, episodeFile, hasRoom, isAuto, keptNewestFirst, mayDownloadEpisode, newestEpisodes,
  parseDownloadSettings, parseEpisodeDownloads, planShow, playedToRemove, sizeLabel, usageLabel, withAuto,
  type AutoShow, type EpisodeDownloads, type ListedForDownload, type SavedEpisode,
} from '../../src/reader/episodeDownloads';
import type { EpisodePlace } from '../../src/reader/episodePlaces';

const FEED = 'https://example.com/feed.xml';
const SHOW: AutoShow = { feed: FEED, title: 'RIAM THAI', artwork: 'https://example.com/a.jpg', language: 'th' };

const listed = (guid: string, published: string | null, audio = `https://cdn.example.com/${guid}.mp3?t=1`): ListedForDownload =>
  ({ guid, title: `Episode ${guid}`, audio, seconds: 1200, published });

const saved = (guid: string, over: Partial<SavedEpisode> = {}): SavedEpisode => ({
  ...draftOf(SHOW, listed(guid, null), 'th', true), bytes: 30_000_000, savedAt: 1, ...over,
});

const place = (guid: string, over: Partial<EpisodePlace> = {}): EpisodePlace => ({
  kind: 'episode', feed: FEED, guid, title: guid, show: SHOW.title, artwork: '', audio: '', language: 'th', seconds: 1200,
  at: 100, duration: 1200, finished: false, updatedAt: 0, ...over,
});

const index = (episodes: SavedEpisode[]): EpisodeDownloads => ({ ...EMPTY_EPISODE_DOWNLOADS, episodes });

describe('newestEpisodes', () => {
  test('takes the newest by date, and the feed order where there is none', () => {
    const list = [listed('a', '2026-11-01T10:00'), listed('b', '2026-12-01T10:00'), listed('c', null), listed('d', '2026-11-15T10:00')];
    expect(newestEpisodes(list).map((e) => e.guid)).toEqual(['b', 'd', 'a']);
    expect(newestEpisodes([listed('x', null), listed('y', null)]).map((e) => e.guid)).toEqual(['x', 'y']);
  });

  test('leaves out an episode with no audio', () => {
    expect(newestEpisodes([listed('a', null, ''), listed('b', null)]).map((e) => e.guid)).toEqual(['b']);
  });
});

describe('planShow', () => {
  const four = [listed('4', '2026-12-04T10:00'), listed('3', '2026-12-03T10:00'), listed('2', '2026-12-02T10:00'), listed('1', '2026-12-01T10:00')];

  test(`downloads the newest ${KEEP_NEWEST} not kept yet`, () => {
    const plan = planShow(index([saved('4')]), SHOW, four, []);
    expect(plan.fetch.map((e) => e.guid)).toEqual(['3', '2']);
    expect(plan.fetch.every((e) => e.auto && e.language === 'th' && e.show === 'RIAM THAI')).toBe(true);
    expect(plan.drop).toEqual([]);
  });

  test('skips one already played, and deletes an automatic one that dropped out', () => {
    const plan = planShow(index([saved('1'), saved('4')]), SHOW, four, [place('4', { finished: true, at: 0 })]);
    expect(plan.fetch.map((e) => e.guid)).toEqual(['3', '2']);
    expect(plan.drop).toEqual([`episode:${FEED}#1`, `episode:${FEED}#4`]);
  });

  test('keeps one that dropped out while it is half played, and never deletes one downloaded by a tap', () => {
    const plan = planShow(index([saved('1'), saved('0', { auto: false })]), SHOW, four, [place('1')]);
    expect(plan.drop).toEqual([]);
  });
});

test('Remove after playing takes the episodes finished a day ago or more', () => {
  const now = 10 * REMOVE_PLAYED_AFTER_MS;
  const kept = index([saved('a'), saved('b'), saved('c')]);
  const places = [
    place('a', { finished: true, updatedAt: now - REMOVE_PLAYED_AFTER_MS }),
    place('b', { finished: true, updatedAt: now - 1000 }),
    place('c', { finished: false, updatedAt: 0 }),
  ];
  expect(playedToRemove(kept, places, now)).toEqual([`episode:${FEED}#a`]);
});

test('a file name is the same each time, keeps the extension, and differs by episode', () => {
  expect(episodeFile(FEED, 'a', 'https://x.com/a.M4A?x=1')).toBe(episodeFile(FEED, 'a', 'https://x.com/a.M4A?x=1'));
  expect(episodeFile(FEED, 'a', 'https://x.com/a.M4A?x=1')).toMatch(/^episode-[0-9a-f]{8}-1\.m4a$/);
  expect(episodeFile(FEED, 'a', 'https://x.com/listen')).toMatch(/\.mp3$/);
  expect(episodeFile(FEED, 'a', 'https://x.com/a.mp3')).not.toBe(episodeFile(FEED, 'b', 'https://x.com/a.mp3'));
});

test('a show is turned on and off for new episodes', () => {
  const on = withAuto(EMPTY_EPISODE_DOWNLOADS, SHOW, true);
  expect(isAuto(on, FEED)).toBe(true);
  expect(withAuto(on, SHOW, true).auto).toHaveLength(1);
  expect(isAuto(withAuto(on, SHOW, false), FEED)).toBe(false);
});

test('room is left until the space is used, and one download fits into none', () => {
  expect(hasRoom(index([]), 500_000_000)).toBe(true);
  expect(hasRoom(index([saved('a', { bytes: 600_000_000 })]), 500_000_000)).toBe(false);
  expect(hasRoom(index([saved('a', { bytes: 100_000_000 })]), 500_000_000)).toBe(true);
});

test('sizes and usage read as a person says them', () => {
  expect(sizeLabel(412_300_000)).toBe('412 MB');
  expect(sizeLabel(1_000_000_000)).toBe('1 GB');
  expect(sizeLabel(1_240_000_000)).toBe('1.2 GB');
  expect(sizeLabel(200_000)).toBe('1 MB');
  expect(usageLabel(index([saved('a', { bytes: 412_000_000 })]), 1_000_000_000)).toBe('412 MB of 1 GB used');
  expect(usageLabel(index([]), 1_000_000_000)).toBe('Nothing downloaded yet');
});

test('kept episodes list the newest download first', () => {
  expect(keptNewestFirst(index([saved('a', { savedAt: 1 }), saved('b', { savedAt: 3 })])).map((e) => e.guid)).toEqual(['b', 'a']);
});

test('an automatic download waits for Wi-Fi under Only on Wi-Fi; one asked for goes on any connection', () => {
  expect(mayDownloadEpisode({ wifiOnly: true }, 'cellular', false)).toBe(false);
  expect(mayDownloadEpisode({ wifiOnly: true }, 'wifi', false)).toBe(true);
  expect(mayDownloadEpisode({ wifiOnly: true }, 'cellular', true)).toBe(true);
  expect(mayDownloadEpisode({ wifiOnly: false }, 'cellular', false)).toBe(true);
  expect(mayDownloadEpisode({ wifiOnly: false }, 'none', true)).toBe(false);
});

test('what is kept reads back, and anything unreadable is left out', () => {
  const kept: EpisodeDownloads = { version: 1, episodes: [saved('a')], auto: [SHOW] };
  expect(parseEpisodeDownloads(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
  expect(parseEpisodeDownloads({ version: 1, episodes: [{ feed: 1 }], auto: [{}] })).toEqual(EMPTY_EPISODE_DOWNLOADS);
  expect(parseEpisodeDownloads(null)).toEqual(EMPTY_EPISODE_DOWNLOADS);
  expect(parseEpisodeDownloads({ version: 2 })).toEqual(EMPTY_EPISODE_DOWNLOADS);
});

test('settings read back, and a space not offered falls back', () => {
  expect(parseDownloadSettings({ wifiOnly: false, removePlayed: false, space: 2_000_000_000 })).toEqual({ wifiOnly: false, removePlayed: false, space: 2_000_000_000 });
  expect(parseDownloadSettings({ space: 3 })).toEqual(DEFAULT_DOWNLOAD_SETTINGS);
  expect(parseDownloadSettings('x')).toEqual(DEFAULT_DOWNLOAD_SETTINGS);
});

test("a row's tag says it's downloaded, how far a download has got, and where it stopped", () => {
  expect(downloadMark(null, false, undefined)).toBeNull();
  expect(downloadMark('Played', false, undefined)).toEqual({ text: 'Played', spoken: 'Played', quiet: true });
  expect(downloadMark(null, true, undefined)).toEqual({ text: 'Downloaded', spoken: 'Downloaded', icon: 'arrow.down.circle.fill', quiet: true });
  expect(downloadMark('18 min left', true, undefined)).toEqual({ text: '18 min left', spoken: 'Downloaded. 18 min left', icon: 'arrow.down.circle.fill', quiet: false });
  expect(downloadMark('18 min left', false, 0.456)?.text).toBe('Downloading 46%');
  expect(downloadMark(null, false, null)?.text).toBe('Downloading');
});

test('an episode of known length is about 1 MB a minute', () => {
  expect(approxBytes(60)).toBe(960_000);
  expect(approxBytes(null)).toBeNull();
});
