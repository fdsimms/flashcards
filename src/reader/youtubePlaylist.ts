// Videos (docs/read-and-listen/architecture.md, "Playlists"): a YouTube playlist's videos, listed by
// the phone for the same reason it reads a video's subtitles (youtubeCaptions.ts): YouTube turns a
// server's address away. It is the browse route YouTube's own web page uses, not a documented API,
// so every failure is a `Refusal` saying so, never a crash, and the response is searched for the
// pieces it needs rather than followed down a fixed path, which YouTube moves around. Pure over an
// injected `fetch`, so it's tested. Nothing here grades a card or touches the collection.

import { Refusal } from '../core/failure';

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** One video of a playlist, as the list shows it. `seconds` is null for a live stream or when YouTube gave no length. */
export type PlaylistVideo = { id: string; title: string; channel: string; seconds: number | null };

export type Playlist = { id: string; title: string; videos: PlaylistVideo[]; /** More than `MAX_VIDEOS`: the rest weren't read. */ truncated: boolean };

/** The most videos read from one playlist: enough for a course, and a bound on the requests it takes. */
export const MAX_VIDEOS = 300;
const MAX_PAGES = 10;

const BROWSE = (key: string) => `https://www.youtube.com/youtubei/v1/browse?key=${key}`;
// The key every YouTube page carries and has carried for years (as in youtubeCaptions.ts).
const KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';
const CONTEXT = { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en' } };

const FAILED = "Couldn't read this playlist from YouTube. Try again, or try another playlist.";
const BLOCKED = "YouTube wouldn't answer this phone right now. Try again later, or on another connection.";

const LIST = /^(?:https?:\/\/)?(?:www\.|m\.|music\.)?youtube\.com\/playlist\?(?:[^#]*&)?list=([A-Za-z0-9_-]{13,64})(?:[&#]|$)/;

/**
 * The playlist's id from a link to a playlist's own page, or null. A watch link that happens to name
 * a playlist is still a video's link (`videoIdOf`), and YouTube's automatic mixes (RD…) can't be listed.
 */
export function playlistIdOf(link: string): string | null {
  const id = LIST.exec(link.trim())?.[1];
  return id && !id.startsWith('RD') ? id : null;
}

export type Json = unknown;
export const isObject = (x: Json): x is Record<string, Json> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Every object under `root` that has the key `key`, in document order. */
export function findAll(root: Json, key: string, into: Record<string, Json>[] = []): Record<string, Json>[] {
  if (Array.isArray(root)) for (const x of root) findAll(x, key, into);
  else if (isObject(root)) {
    if (key in root && isObject(root[key])) into.push(root[key] as Record<string, Json>);
    for (const v of Object.values(root)) findAll(v, key, into);
  }
  return into;
}

/** The text of a YouTube text object (`{ simpleText }` or `{ runs: [{ text }] }`). */
export function textOf(x: Json): string {
  if (!isObject(x)) return '';
  if (typeof x.simpleText === 'string') return x.simpleText;
  if (Array.isArray(x.runs)) return x.runs.map((r) => (isObject(r) && typeof r.text === 'string' ? r.text : '')).join('');
  return '';
}

/** "21:54" or "1:02:03" as seconds, or null for anything else ("LIVE", "Now playing"). */
export function clockSeconds(text: string): number | null {
  if (!/^\d{1,2}(?::\d{2}){1,2}$/.test(text.trim())) return null;
  const seconds = text.trim().split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  return seconds > 0 ? seconds : null;
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const UNPLAYABLE_TITLE = /^\[(?:private|deleted) video\]$/i;

/**
 * A video as YouTube's newer playlist page lists it (`lockupViewModel`, which replaced
 * `playlistVideoRenderer`): the length is a badge on the thumbnail and the channel is the label of
 * its avatar ("Go to channel Easy Polish").
 */
function lockupVideo(lockup: Record<string, Json>): PlaylistVideo | null {
  const id = lockup.contentId;
  if (lockup.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO' || typeof id !== 'string' || !VIDEO_ID.test(id)) return null;
  const meta = isObject(lockup.metadata) && isObject(lockup.metadata.lockupMetadataViewModel) ? lockup.metadata.lockupMetadataViewModel : {};
  const title = isObject(meta.title) && typeof meta.title.content === 'string' ? meta.title.content : '';
  if (UNPLAYABLE_TITLE.test(title.trim())) return null;
  const label = findAll(meta, 'decoratedAvatarViewModel')[0]?.a11yLabel;
  const channel = typeof label === 'string' ? label.replace(/^Go to channel\s+/i, '') : '';
  const seconds = findAll(lockup.contentImage, 'thumbnailBadgeViewModel').map((b) => (typeof b.text === 'string' ? clockSeconds(b.text) : null)).find((s) => s !== null) ?? null;
  return { id, title, channel, seconds };
}

/** The videos in one page of a browse response that can be played, and the token for the next page (null on the last). */
export function parsePage(response: Json): { videos: PlaylistVideo[]; next: string | null; title: string } {
  const videos: PlaylistVideo[] = [];
  for (const v of findAll(response, 'playlistVideoRenderer')) {
    const id = v.videoId;
    // A deleted or private video is listed by YouTube with no way to play it.
    if (typeof id !== 'string' || !VIDEO_ID.test(id) || v.isPlayable === false) continue;
    const length = Number(v.lengthSeconds);
    videos.push({ id, title: textOf(v.title), channel: textOf(v.shortBylineText), seconds: Number.isFinite(length) && length > 0 ? length : null });
  }
  for (const lockup of findAll(response, 'lockupViewModel')) {
    const video = lockupVideo(lockup);
    if (video) videos.push(video);
  }
  const token = findAll(response, 'continuationCommand').find((c) => typeof c.token === 'string')?.token;
  const header = findAll(response, 'playlistHeaderRenderer')[0];
  return { videos, next: typeof token === 'string' ? token : null, title: header ? textOf(header.title) : '' };
}

/**
 * One request to YouTube's own web API (`browse`, or another `path` such as `navigation/resolve_url`).
 * `failed` is what a refusal says when YouTube answers with an error.
 */
export async function browse(fetchImpl: Fetch, body: Record<string, unknown>, failed = FAILED, path = 'browse'): Promise<Json> {
  let response: Response;
  try {
    response = await fetchImpl(BROWSE(KEY).replace('/browse?', `/${path}?`), { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept-Language': 'en-US' }, body: JSON.stringify({ context: CONTEXT, ...body }) });
  } catch {
    throw new Refusal("Couldn't reach YouTube. Check your connection and try again.");
  }
  if (response.status === 429) throw new Refusal(BLOCKED);
  if (!response.ok) throw new Refusal(failed);
  return response.json().catch(() => {
    throw new Refusal(failed);
  });
}

/**
 * A playlist's playable videos in order, up to `MAX_VIDEOS`. Throws a `Refusal` saying why when it
 * can't: a playlist that is private or gone, or YouTube turning the phone away.
 */
export async function fetchPlaylist(fetchImpl: Fetch, id: string): Promise<Playlist> {
  let page = parsePage(await browse(fetchImpl, { browseId: `VL${id}` }));
  const title = page.title;
  const videos = [...page.videos];
  for (let n = 1; page.next && videos.length < MAX_VIDEOS && n < MAX_PAGES; n++) {
    page = parsePage(await browse(fetchImpl, { continuation: page.next }));
    videos.push(...page.videos);
  }
  if (!videos.length) throw new Refusal("This playlist has no videos that can be played, or it's private.");
  return { id, title: title || 'Playlist', videos: videos.slice(0, MAX_VIDEOS), truncated: videos.length > MAX_VIDEOS || !!page.next };
}
