// Following channels and playlists (docs/read-and-listen/architecture.md, "Following channels and
// playlists"): a YouTube channel's newest videos and its playlists, read by the phone for the reason
// youtubePlaylist.ts gives (YouTube turns a server's address away), through the same unofficial browse
// route, so every failure is a `Refusal` saying so. What's new since a channel was last opened is
// counted from its public feed (`/feeds/videos.xml`), which YouTube publishes for this and which needs
// one plain request. Pure over an injected `fetch`, so it's tested. Nothing here grades a card.

import { Refusal } from '../core/failure';
import { browse, fetchPlaylist, findAll, isObject, type Json, type PlaylistVideo } from './youtubePlaylist';

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** One of a channel's videos, as its Videos list shows it: `published` is YouTube's own words ("3 days ago"). */
export type ChannelVideo = PlaylistVideo & { published: string };

/** One of a channel's playlists: `count` is YouTube's own words ("67 videos"), '' when it gave none. */
export type ChannelPlaylist = { id: string; title: string; count: string; thumbnail: string };

export type Channel = { id: string; title: string; thumbnail: string; videos: ChannelVideo[] };

const FAILED = "Couldn't read this channel from YouTube. Try again, or try another channel.";
const NOT_FOUND = "Couldn't find that channel on YouTube. Check the link and try again.";

// The tab a browse request opens, as YouTube's own page asks for it.
const VIDEOS_TAB = 'EgZ2aWRlb3PyBgQKAjoA';
const PLAYLISTS_TAB = 'EglwbGF5bGlzdHPyBgQKAkIA';

const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;
const CHANNEL_LINK = /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/(channel\/(UC[A-Za-z0-9_-]{22})|@[^/?#\s]+|c\/[^/?#\s]+|user\/[^/?#\s]+)(?:[/?#]\S*)?$/i;

/**
 * A channel's id when the link names it, the address to look it up from when the link is a name
 * (`youtube.com/@EasyGerman`, `/c/...`, `/user/...`, or a bare `@EasyGerman`), or null when it isn't
 * a link to a channel. A video's or a playlist's link is never a channel's.
 */
export function channelLinkOf(link: string): { id: string } | { url: string } | null {
  const text = link.trim();
  if (/^@[A-Za-z0-9._-]{3,30}$/.test(text)) return { url: `https://www.youtube.com/${text}` };
  const m = CHANNEL_LINK.exec(text);
  if (!m) return null;
  return m[2] ? { id: m[2] } : { url: `https://www.youtube.com/${m[1]}` };
}

/** The channel a link names, looked up when it names it by its handle. */
export async function resolveChannel(fetchImpl: Fetch, link: string): Promise<string> {
  const ref = channelLinkOf(link);
  if (!ref) throw new Refusal("That isn't a link to a YouTube channel.");
  if ('id' in ref) return ref.id;
  let found: Json;
  try {
    found = await browse(fetchImpl, { url: ref.url }, NOT_FOUND, 'navigation/resolve_url');
  } catch (e) {
    throw e instanceof Refusal ? e : new Refusal(NOT_FOUND);
  }
  const id = findAll(found, 'browseEndpoint').map((b) => b.browseId).find((x): x is string => typeof x === 'string' && CHANNEL_ID.test(x));
  if (!id) throw new Refusal(NOT_FOUND);
  return id;
}

const contentText = (x: Json): string => (isObject(x) && typeof x.content === 'string' ? x.content : '');

/** A lockup's title, the words in its metadata rows, the text of its badges and its first image. */
function lockupParts(lockup: Record<string, Json>) {
  const meta = findAll(lockup, 'lockupMetadataViewModel')[0];
  const parts = findAll(lockup, 'contentMetadataViewModel').flatMap((m) => (Array.isArray(m.metadataRows) ? m.metadataRows : []))
    .flatMap((r) => (isObject(r) && Array.isArray(r.metadataParts) ? r.metadataParts : []))
    .map((p) => (isObject(p) ? contentText(p.text) : ''))
    .filter(Boolean);
  const badges = findAll(lockup, 'thumbnailBadgeViewModel').map((b) => (typeof b.text === 'string' ? b.text : '')).filter(Boolean);
  const image = findAll(lockup, 'image').flatMap((i) => (Array.isArray(i.sources) ? i.sources : []))
    .map((s) => (isObject(s) && typeof s.url === 'string' ? s.url : '')).find((u) => u.startsWith('https://')) ?? '';
  return { title: meta ? contentText(meta.title) : '', parts, badges, image };
}

/** "14:32" or "1:02:03" as seconds, or null when it isn't a length (a live stream's "LIVE"). */
function seconds(length: string): number | null {
  if (!/^\d+(:\d{2}){1,2}$/.test(length)) return null;
  return length.split(':').reduce((total, n) => total * 60 + Number(n), 0);
}

/** A channel's name, picture and videos from its Videos tab. Live streams and premieres yet to air are left out, having no subtitles to read. */
export function parseChannel(response: Json): Omit<Channel, 'id'> {
  const meta = findAll(response, 'channelMetadataRenderer')[0];
  const avatar = meta && isObject(meta.avatar) && Array.isArray(meta.avatar.thumbnails) ? meta.avatar.thumbnails[0] : null;
  const videos: ChannelVideo[] = [];
  for (const lockup of findAll(response, 'lockupViewModel')) {
    const id = lockup.contentId;
    if (lockup.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO' || typeof id !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(id)) continue;
    const { title, parts, badges } = lockupParts(lockup);
    const length = badges.map(seconds).find((s) => s !== null);
    if (length == null) continue;
    videos.push({ id, title, channel: '', seconds: length, published: parts.find((p) => /\bago$/.test(p)) ?? '' });
  }
  const title = meta && typeof meta.title === 'string' ? meta.title : '';
  return { title, thumbnail: isObject(avatar) && typeof avatar.url === 'string' ? avatar.url : '', videos: videos.map((v) => ({ ...v, channel: title })) };
}

/** A channel's playlists from its Playlists tab. */
export function parseChannelPlaylists(response: Json): ChannelPlaylist[] {
  const out: ChannelPlaylist[] = [];
  for (const lockup of findAll(response, 'lockupViewModel')) {
    const id = lockup.contentId;
    if (lockup.contentType !== 'LOCKUP_CONTENT_TYPE_PLAYLIST' || typeof id !== 'string' || id.startsWith('RD')) continue;
    const { title, badges, image } = lockupParts(lockup);
    out.push({ id, title, count: badges.find((b) => /\bvideos?$/.test(b)) ?? '', thumbnail: image });
  }
  return out;
}

/** A channel's name, picture and newest videos (about 30). */
export async function fetchChannel(fetchImpl: Fetch, id: string): Promise<Channel> {
  const found = parseChannel(await browse(fetchImpl, { browseId: id, params: VIDEOS_TAB }, FAILED));
  if (!found.title) throw new Refusal(NOT_FOUND);
  return { id, ...found };
}

export async function fetchChannelPlaylists(fetchImpl: Fetch, id: string): Promise<ChannelPlaylist[]> {
  return parseChannelPlaylists(await browse(fetchImpl, { browseId: id, params: PLAYLISTS_TAB }, FAILED));
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescape = (s: string) => s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_, e: string) => {
  if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? '';
  const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
});

/** A channel's feed as YouTube publishes it: its newest videos (15), newest first, with Shorts left out. */
export function parseFeed(xml: string): { id: string; title: string; published: string }[] {
  const out: { id: string; title: string; published: string }[] = [];
  for (const [, entry] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const id = /<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/.exec(entry)?.[1];
    if (!id || /<link[^>]*href="[^"]*\/shorts\//.test(entry)) continue;
    out.push({ id, title: unescape(/<title>([\s\S]*?)<\/title>/.exec(entry)?.[1] ?? ''), published: /<published>([^<]+)<\/published>/.exec(entry)?.[1] ?? '' });
  }
  return out;
}

/**
 * The videos listed now for a followed channel (its feed) or playlist (the playlist itself, since its
 * feed lists only its first videos and a course adds new ones at the end), to count what's new from.
 */
export async function listedNow(fetchImpl: Fetch, kind: 'channel' | 'playlist', source: string): Promise<string[]> {
  return (await listedVideos(fetchImpl, kind, source)).map((v) => v.id);
}

/** `listedNow`'s videos with their titles, for a follow's touch and hold on Listen. */
export async function listedVideos(fetchImpl: Fetch, kind: 'channel' | 'playlist', source: string): Promise<ListedVideo[]> {
  if (kind === 'playlist') return (await fetchPlaylist(fetchImpl, source)).videos.map((v) => ({ id: v.id, title: v.title }));
  let response: Response;
  try {
    response = await fetchImpl(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(source)}`);
  } catch {
    throw new Refusal("Couldn't reach YouTube. Check your connection and try again.");
  }
  if (!response.ok) throw new Refusal(FAILED);
  return parseFeed(await response.text()).map((v) => ({ id: v.id, title: v.title }));
}

export type ListedVideo = { id: string; title: string };

/** How many of a followed channel's or show's newest its touch and hold lists. */
export const NEWEST_IN_MENU = 4;

/**
 * The videos a follow's touch and hold lists, newest first: a channel's feed already runs that way. A
 * playlist runs the other way, since a course adds its new videos at the end.
 */
export function newestListed(kind: 'channel' | 'playlist', listed: readonly ListedVideo[]): ListedVideo[] {
  return kind === 'channel' ? listed.slice(0, NEWEST_IN_MENU) : listed.slice(-NEWEST_IN_MENU).reverse();
}

/** The videos listed now that weren't listed when it was last opened, in the order listed. */
export function newVideoIds(listed: readonly string[], seen: readonly string[]): string[] {
  const old = new Set(seen);
  return listed.filter((id) => !old.has(id));
}

/** A followed channel's or playlist's line about its new videos, or null when there are none. */
export function newVideosLabel(count: number): string | null {
  if (count <= 0) return null;
  return count === 1 ? '1 new video' : `${count} new videos`;
}

/** What the phone tells the server it saw: the ids, newest listed first, at most as many as the server keeps. */
export const MAX_SEEN = 500;
export const seenOf = (ids: readonly string[]): string[] => [...new Set(ids)].slice(0, MAX_SEEN);
