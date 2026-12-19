import { expect, test } from 'vitest';
import { Refusal } from '../../src/core/failure';
import { chooseTrack, fetchVideoCaptions, parseCues, playabilityRefusal, publishedDay, trackMatches } from '../../src/reader/youtubeCaptions';

const ID = 'dQw4w9WgXcQ';
const XML = '<?xml version="1.0"?><transcript><text start="1.5" dur="2">Dzie&amp;#39;n dobry</text><text start="4">Co podać?</text></transcript>';

/** A YouTube that answers the watch page, the player and the track, as given. */
function youtube(player: unknown, track: Response | string = XML, page = '"INNERTUBE_API_KEY": "abc123"') {
  const asked: string[] = [];
  const impl = async (url: string) => {
    asked.push(url);
    if (url.startsWith('https://www.youtube.com/watch')) return new Response(page);
    if (url.includes('/youtubei/v1/player')) return new Response(JSON.stringify(player));
    return typeof track === 'string' ? new Response(track) : track;
  };
  return { impl, asked };
}

const playing = (tracks: unknown[]) => ({
  playabilityStatus: { status: 'OK' },
  videoDetails: { title: 'Kawa', author: 'Easy Polish' },
  captions: { playerCaptionsTracklistRenderer: { captionTracks: tracks } },
});

test("matches YouTube's language codes", () => {
  expect(trackMatches('es-419', 'es') && trackMatches('no', 'nb') && trackMatches('PL', 'pl')).toBe(true);
  expect(trackMatches('pt-BR', 'pl')).toBe(false);
});

test("the channel's own subtitles come before automatic ones, in the language only", () => {
  const auto = { baseUrl: 'a', languageCode: 'pl', kind: 'asr' };
  const own = { baseUrl: 'b', languageCode: 'pl' };
  expect(chooseTrack([auto, { baseUrl: 'c', languageCode: 'en' }, own], 'pl')).toBe(own);
  expect(chooseTrack([auto], 'pl')).toBe(auto);
  expect(chooseTrack([{ baseUrl: 'c', languageCode: 'en' }], 'pl')).toBeNull();
});

test('reads cues with their times and leaves the text as YouTube wrote it', () => {
  expect(parseCues(XML)).toEqual([
    { start: 1.5, duration: 2, text: 'Dzie&amp;#39;n dobry' },
    { start: 4, duration: 0, text: 'Co podać?' },
  ]);
});

test('reads the subtitles, the title and the channel', async () => {
  const { impl, asked } = youtube(playing([{ baseUrl: 'https://www.youtube.com/api/timedtext?v=1&fmt=srv3', languageCode: 'pl', kind: 'asr' }]));
  const got = await fetchVideoCaptions(impl, ID, 'pl', 'Polish');
  expect(got).toMatchObject({ title: 'Kawa', channel: 'Easy Polish', generated: true });
  expect(got.cues).toHaveLength(2);
  expect(asked[1]).toBe('https://www.youtube.com/youtubei/v1/player?key=abc123');
  expect(asked[2]).toBe('https://www.youtube.com/api/timedtext?v=1');
});

test("sends the video's description for the translation to use, or an empty one", async () => {
  const track = [{ baseUrl: 'u', languageCode: 'pl' }];
  const described = { ...playing(track), videoDetails: { title: 'Kawa', author: 'Easy Polish', shortDescription: 'Two teachers talk.' } };
  expect((await fetchVideoCaptions(youtube(described).impl, ID, 'pl', 'Polish')).description).toBe('Two teachers talk.');
  expect((await fetchVideoCaptions(youtube(playing(track)).impl, ID, 'pl', 'Polish')).description).toBe('');
});

test("sends the day the video was published, from YouTube's own details, or an empty one", async () => {
  const track = [{ baseUrl: 'u', languageCode: 'pl' }];
  const dated = { ...playing(track), microformat: { playerMicroformatRenderer: { publishDate: '2026-03-14T09:30:00-07:00', uploadDate: '2026-03-13' } } };
  expect((await fetchVideoCaptions(youtube(dated).impl, ID, 'pl', 'Polish')).published).toBe('2026-03-14');
  expect((await fetchVideoCaptions(youtube(playing(track)).impl, ID, 'pl', 'Polish')).published).toBe('');
  expect(publishedDay({ uploadDate: '2026-03-13' })).toBe('2026-03-13');
  expect(publishedDay({ publishDate: '3 years ago' })).toBe('');
  expect(publishedDay(undefined)).toBe('');
});

test('uses the known key when the watch page cannot be read', async () => {
  const { impl, asked } = youtube(playing([{ baseUrl: 'u', languageCode: 'pl' }]), XML, 'nothing here');
  await fetchVideoCaptions(impl, ID, 'pl', 'Polish');
  expect(asked[1]).toContain('key=AIza');
});

test('says why a video cannot be added', async () => {
  const refused = (player: unknown, track?: Response) => fetchVideoCaptions(youtube(player, track).impl, ID, 'pl', 'Polish').catch((e) => e);
  const off = await refused({ playabilityStatus: { status: 'OK' } });
  expect(off).toBeInstanceOf(Refusal);
  expect(off.message).toBe('This video has subtitles turned off.');
  expect((await refused(playing([{ baseUrl: 'u', languageCode: 'en' }]))).message).toContain('no Polish subtitles');
  expect((await refused({ playabilityStatus: { status: 'ERROR', reason: 'This video is unavailable' } })).message).toBe("YouTube says this video isn't available.");
  expect((await refused(playing([{ baseUrl: 'u&exp=xpe', languageCode: 'pl' }]))).message).toContain("wouldn't give this phone");
  expect((await refused(playing([{ baseUrl: 'u', languageCode: 'pl' }]), new Response('', { status: 429 }))).message).toContain("wouldn't give this phone");
  expect((await refused(playing([{ baseUrl: 'u', languageCode: 'pl' }]), new Response('<transcript></transcript>'))).message).toContain("Couldn't get this video's subtitles");
});

test('a bot check is a block, and an unreachable YouTube says so', async () => {
  expect(playabilityRefusal({ status: 'LOGIN_REQUIRED', reason: 'Sign in to confirm you’re not a bot' })?.message).toContain("wouldn't give this phone");
  expect(playabilityRefusal({ status: 'OK' })).toBeNull();
  const down = async () => { throw new Error('Network request failed'); };
  await expect(fetchVideoCaptions(down, ID, 'pl', 'Polish')).rejects.toThrow("Couldn't reach YouTube");
});
