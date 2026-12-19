// Videos (docs/read-and-listen/architecture.md, "Videos"): a YouTube video's subtitles, read by the
// phone. YouTube refuses a datacenter's address, so the server can't ask for them (it did, through
// youtube-transcript-api, until YouTube blocked it); the phone's own connection isn't refused, and
// sends what it read to the server with the link (`videoPreview`, `addVideo`).
//
// This is the route youtube-transcript-api used and YouTube's own apps use, not a documented API:
// YouTube can change it, so every failure is a `Refusal` saying so, never a crash. Pure over an
// injected `fetch` (the app's goes through the connection guard), so it's tested. Nothing here
// grades a card or touches the collection.

import { Refusal } from '../core/failure';

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** One cue as YouTube wrote it: seconds, and text with its entities and <i> marks still in it. */
export type VideoCue = { start: number; duration: number; text: string };

/** What the server is sent with a video's link (server/reader routes/videos.py `CaptionsIn`). */
export type VideoCaptions = { title: string; channel: string; generated: boolean; cues: VideoCue[]; description: string; /** The day it was published as YouTube gave it ("2026-03-14"), or '' when YouTube gave none. */ published: string };

const WATCH = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const PLAYER = (key: string) => `https://www.youtube.com/youtubei/v1/player?key=${key}`;
// The key every YouTube page carries and has carried for years: used when the page can't be read.
const FALLBACK_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';
// The Android app's identity, as youtube-transcript-api uses: its caption links need no extra token.
const CONTEXT = { client: { clientName: 'ANDROID', clientVersion: '20.10.38' } };
// YouTube's codes for each language, the first the most usual. Norwegian is "no" as often as "nb".
const CODES: Record<string, readonly string[]> = { nb: ['nb', 'no', 'nn'] };

const BLOCKED = "YouTube wouldn't give this phone the subtitles right now. Try again later, or on another connection.";
const FAILED = "Couldn't get this video's subtitles from YouTube. Try again, or try another video.";

type Track = { baseUrl?: string; languageCode?: string; kind?: string };

/** Whether YouTube's language code is the language's (es-419 is Spanish, pt-BR isn't Polish). */
export function trackMatches(code: string, language: string): boolean {
  return (CODES[language] ?? [language]).includes(code.split('-')[0].toLowerCase());
}

/**
 * The track to read: one the channel wrote before an automatic one, each in the language. Null when
 * the video has none in it.
 */
export function chooseTrack(tracks: readonly Track[], language: string): Track | null {
  const own = tracks.filter((t) => t.baseUrl && t.languageCode && trackMatches(t.languageCode, language));
  return own.find((t) => t.kind !== 'asr') ?? own[0] ?? null;
}

/** The cues in a track's XML (`<text start="1.2" dur="3.4">…</text>`), their text left as written. */
export function parseCues(xml: string): VideoCue[] {
  const cues: VideoCue[] = [];
  for (const m of xml.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
    const start = /\bstart="([\d.]+)"/.exec(m[1]);
    if (!start) continue;
    const dur = /\bdur="([\d.]+)"/.exec(m[1]);
    cues.push({ start: Number(start[1]), duration: dur ? Number(dur[1]) : 0, text: m[2] });
  }
  return cues;
}

/**
 * A refusal about the video itself (no subtitles in the language, subtitles off, an age limit, gone),
 * which asking again won't change; any other `Refusal` here is YouTube or the connection, and may.
 * Automatic preparing (autoPrepare.ts) leaves a video for the first and tries again after the second.
 */
export class VideoHasNoCaptions extends Refusal {}

/** What a player response's playability says is wrong, as a refusal; null when the video plays. */
export function playabilityRefusal(status: { status?: string; reason?: string } | undefined): Refusal | null {
  if (!status?.status || status.status === 'OK') return null;
  const reason = status.reason ?? '';
  if (status.status === 'LOGIN_REQUIRED') {
    if (reason.includes('not a bot')) return new Refusal(BLOCKED);
    if (reason.includes('inappropriate for some users')) return new VideoHasNoCaptions("YouTube won't give out the subtitles of a video with an age limit.");
  }
  if (status.status === 'ERROR' && reason.includes('unavailable')) return new VideoHasNoCaptions("YouTube says this video isn't available.");
  return new VideoHasNoCaptions(`YouTube won't play this video${reason ? ` (${reason})` : ''}. Try another video.`);
}

async function ask(fetchImpl: Fetch, url: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetchImpl(url, init);
  } catch {
    throw new Refusal("Couldn't reach YouTube. Check your connection and try again.");
  }
  if (response.status === 429) throw new Refusal(BLOCKED);
  if (!response.ok) throw new Refusal(FAILED);
  return response;
}

/**
 * A video's subtitles in `language` from YouTube, with its title and channel. Throws a `Refusal`
 * saying why when it can't: no subtitles in the language, subtitles turned off, a video that isn't
 * available, or YouTube turning the phone away.
 */
export async function fetchVideoCaptions(fetchImpl: Fetch, id: string, language: string, name: string): Promise<VideoCaptions> {
  let key = FALLBACK_KEY;
  try {
    const page = await (await ask(fetchImpl, WATCH(id), { headers: { 'Accept-Language': 'en-US' } })).text();
    key = /"INNERTUBE_API_KEY":\s*"([a-zA-Z0-9_-]+)"/.exec(page)?.[1] ?? key;
  } catch (e) {
    if (e instanceof Refusal && e.message === BLOCKED) throw e;
    // The page is only for its key: the fallback does as well.
  }
  const player = await (
    await ask(fetchImpl, PLAYER(key), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept-Language': 'en-US' },
      body: JSON.stringify({ context: CONTEXT, videoId: id }),
    })
  )
    .json()
    .catch(() => {
      throw new Refusal(FAILED);
    });
  const refused = playabilityRefusal(player?.playabilityStatus);
  if (refused) throw refused;
  const tracks: Track[] | undefined = player?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
  if (!tracks?.length) throw new VideoHasNoCaptions('This video has subtitles turned off.');
  const track = chooseTrack(tracks, language);
  if (!track?.baseUrl) throw new VideoHasNoCaptions(`This video has no ${name} subtitles, so there's nothing to read along with.`);
  // A link marked as needing a proof-of-origin token would be answered with nothing.
  if (track.baseUrl.includes('&exp=xpe')) throw new Refusal(BLOCKED);
  const xml = await (await ask(fetchImpl, track.baseUrl.replace('&fmt=srv3', ''))).text();
  const cues = parseCues(xml);
  if (!cues.length) throw new Refusal(FAILED);
  const details = player?.videoDetails ?? {};
  return {
    title: typeof details.title === 'string' ? details.title : '',
    channel: typeof details.author === 'string' ? details.author : '',
    generated: track.kind === 'asr',
    cues,
    // Told to the server's translation as context (who is talking, how names are spelled).
    description: typeof details.shortDescription === 'string' ? details.shortDescription : '',
    published: publishedDay(player?.microformat?.playerMicroformatRenderer),
  };
}

/** The day a video was published, "2026-03-14", from the player response's microformat; '' when it has none. */
export function publishedDay(microformat: unknown): string {
  const m = microformat as { publishDate?: unknown; uploadDate?: unknown } | null | undefined;
  for (const value of [m?.publishDate, m?.uploadDate]) {
    const day = typeof value === 'string' ? /^\d{4}-\d{2}-\d{2}/.exec(value.trim())?.[0] : undefined;
    if (day) return day;
  }
  return '';
}
