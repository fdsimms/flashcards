import { expect, test } from 'vitest';
import { Refusal } from '../../src/core/failure';
import { clockSeconds, fetchPlaylist, MAX_VIDEOS, parsePage, playlistIdOf } from '../../src/reader/youtubePlaylist';

const LIST = 'PLabcdefghijklmnop';

const video = (n: number, extra: Record<string, unknown> = {}) => ({
  playlistVideoRenderer: { videoId: `vid${String(n).padStart(8, '0')}`, title: { runs: [{ text: `Lesson ${n}` }] }, shortBylineText: { runs: [{ text: 'Easy Polish' }] }, lengthSeconds: String(300 + n), ...extra },
});
/** A video as YouTube's newer playlist page lists it. */
const lockup = (id: string, title: string, badge: string | null, extra: Record<string, unknown> = {}) => ({
  lockupViewModel: {
    contentId: id,
    contentType: 'LOCKUP_CONTENT_TYPE_VIDEO',
    contentImage: { thumbnailViewModel: { overlays: [{ thumbnailBottomOverlayViewModel: { badges: badge ? [{ thumbnailBadgeViewModel: { text: badge, animatedText: 'Now playing' } }] : [] } }] } },
    metadata: { lockupMetadataViewModel: { title: { content: title }, image: { decoratedAvatarViewModel: { a11yLabel: 'Go to channel Comprehensible Thai' } } } },
    ...extra,
  },
});
const next = (token: string) => ({ continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token } } } });
const first = (items: unknown[]) => ({ header: { playlistHeaderRenderer: { title: { simpleText: 'Beginner Polish' } } }, contents: { deep: { nest: [{ playlistVideoListRenderer: { contents: items } }] } } });
const more = (items: unknown[]) => ({ onResponseReceivedActions: [{ appendContinuationItemsAction: { continuationItems: items } }] });

test('reads a playlist page link and nothing that is a video or an automatic mix', () => {
  expect(playlistIdOf(`https://www.youtube.com/playlist?list=${LIST}`)).toBe(LIST);
  expect(playlistIdOf(`youtube.com/playlist?foo=1&list=${LIST}&si=x`)).toBe(LIST);
  expect(playlistIdOf(`https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=${LIST}`)).toBeNull();
  expect(playlistIdOf('https://www.youtube.com/playlist?list=RDdQw4w9WgXcQ')).toBeNull();
  expect(playlistIdOf('hello')).toBeNull();
});

test('a page gives its playable videos, their lengths, the next token and the title', () => {
  const page = parsePage(first([video(1), video(2, { isPlayable: false }), video(3, { lengthSeconds: undefined }), { playlistVideoRenderer: { videoId: 'short' } }, next('T1')]));
  expect(page.videos.map((v) => [v.id, v.title, v.channel, v.seconds])).toEqual([
    ['vid00000001', 'Lesson 1', 'Easy Polish', 301],
    ['vid00000003', 'Lesson 3', 'Easy Polish', null],
  ]);
  expect(page.next).toBe('T1');
  expect(page.title).toBe('Beginner Polish');
  expect(parsePage(more([video(4)])).next).toBeNull();
});

test('reads the newer lockup layout: its length badge, its channel and no private or deleted videos', () => {
  const page = parsePage(first([
    lockup('iT6HWhoL9KU', 'Days of the week', '21:54'),
    lockup('abcdefghijk', 'Long one', '1:02:03'),
    lockup('bbbbbbbbbbb', 'A live stream', 'LIVE'),
    lockup('ccccccccccc', '[Private video]', null),
    lockup('ddddddddddd', '[Deleted video]', null),
    lockup('eeeeeeeeeee', 'Not a video', '1:00', { contentType: 'LOCKUP_CONTENT_TYPE_PLAYLIST' }),
    lockup('short', 'Bad id', '1:00'),
    next('T1'),
  ]));
  expect(page.videos.map((v) => [v.id, v.title, v.channel, v.seconds])).toEqual([
    ['iT6HWhoL9KU', 'Days of the week', 'Comprehensible Thai', 1314],
    ['abcdefghijk', 'Long one', 'Comprehensible Thai', 3723],
    ['bbbbbbbbbbb', 'A live stream', 'Comprehensible Thai', null],
  ]);
  expect(page.next).toBe('T1');
});

test('a clock length is read as seconds, and nothing else is', () => {
  expect(clockSeconds('21:54')).toBe(1314);
  expect(clockSeconds('1:02:03')).toBe(3723);
  expect(['LIVE', 'Now playing', '', '0:00', '12']).toEqual(['LIVE', 'Now playing', '', '0:00', '12'].filter((t) => clockSeconds(t) === null));
});

/** A YouTube that answers a browse with the pages in order. */
function youtube(pages: unknown[], status = 200) {
  const bodies: Record<string, unknown>[] = [];
  let n = 0;
  const impl = async (_url: string, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify(pages[Math.min(n++, pages.length - 1)]), { status });
  };
  return { impl, bodies };
}

test('follows the continuation to the end and asks for the playlist by its browse id', async () => {
  const y = youtube([first([video(1), next('T1')]), more([video(2), next('T2')]), more([video(3)])]);
  const list = await fetchPlaylist(y.impl, LIST);
  expect(list.videos.map((v) => v.title)).toEqual(['Lesson 1', 'Lesson 2', 'Lesson 3']);
  expect(list).toMatchObject({ id: LIST, title: 'Beginner Polish', truncated: false });
  expect(y.bodies.map((b) => b.browseId ?? b.continuation)).toEqual([`VL${LIST}`, 'T1', 'T2']);
});

test('stops at the most videos and says the rest were not read', async () => {
  const page = (from: number) => Array.from({ length: 100 }, (_, i) => video(from + i));
  const y = youtube([first([...page(0), next('T')]), more([...page(100), next('T')]), more([...page(200), next('T')]), more([...page(300), next('T')])]);
  const list = await fetchPlaylist(y.impl, LIST);
  expect(list.videos).toHaveLength(MAX_VIDEOS);
  expect(list.truncated).toBe(true);
});

test('a private playlist, a refused phone and a failed answer are refusals that say so', async () => {
  await expect(fetchPlaylist(youtube([first([])]).impl, LIST)).rejects.toThrow(/private/);
  await expect(fetchPlaylist(youtube([{}], 429).impl, LIST)).rejects.toThrow(/wouldn't answer this phone/);
  await expect(fetchPlaylist(youtube([{}], 500).impl, LIST)).rejects.toBeInstanceOf(Refusal);
  await expect(fetchPlaylist(async () => { throw new Error('offline'); }, LIST)).rejects.toThrow(/Couldn't reach YouTube/);
});
