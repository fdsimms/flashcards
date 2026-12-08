import { expect, test } from 'vitest';
import { Refusal } from '../../src/core/failure';
import { fetchPlaylist, MAX_VIDEOS, parsePage, playlistIdOf } from '../../src/reader/youtubePlaylist';

const LIST = 'PLabcdefghijklmnop';

const video = (n: number, extra: Record<string, unknown> = {}) => ({
  playlistVideoRenderer: { videoId: `vid${String(n).padStart(8, '0')}`, title: { runs: [{ text: `Lesson ${n}` }] }, shortBylineText: { runs: [{ text: 'Easy Polish' }] }, lengthSeconds: String(300 + n), ...extra },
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
