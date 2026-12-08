/**
 * Podcast episodes kept on the phone (docs/read-and-listen/architecture.md, "Downloading episodes"):
 * which are kept, which shows download their new ones by themselves, and what a run downloads and
 * deletes. Pure, so it's tested; src/ui/reader/episodeDownloadStore.ts keeps the files, and both the
 * app and the background task (episodeBackgroundTask.ts) run the plan from here.
 */
import { episodeKey, type QueuedEpisode } from './audioQueue';
import type { GlossLanguage } from './api';
import type { NetworkPath } from '../core/connection';
import { placeOf, type EpisodePlace } from './episodePlaces';

/** An episode kept on the phone: what the queue needs to play it, and its file's size. */
export type SavedEpisode = Omit<QueuedEpisode, 'kind' | 'resume'> & {
  /** Its file in the downloads folder (`episodeFile`). */
  file: string;
  bytes: number;
  /** When the download finished, as epoch milliseconds. */
  savedAt: number;
  /** Downloaded by its show's Download new episodes rather than a tap, so a newer one can replace it. */
  auto: boolean;
};

/** A show whose new episodes download by themselves, and the language its episodes are read in. */
export type AutoShow = { feed: string; title: string; artwork: string; language: GlossLanguage };

export type EpisodeDownloads = { version: 1; episodes: SavedEpisode[]; auto: AutoShow[] };

export const EMPTY_EPISODE_DOWNLOADS: EpisodeDownloads = { version: 1, episodes: [], auto: [] };

/** How many of an automatic show's newest episodes are kept. */
export const KEEP_NEWEST = 3;

/** Remove after playing deletes a download this long after the episode was finished. */
export const REMOVE_PLAYED_AFTER_MS = 24 * 60 * 60 * 1000;

/** The choices for Most space to use, in bytes, and the one before any is chosen. */
export const SPACE_CHOICES = [500_000_000, 1_000_000_000, 2_000_000_000, 5_000_000_000] as const;
export type EpisodeSpace = (typeof SPACE_CHOICES)[number];
export const DEFAULT_SPACE: EpisodeSpace = 1_000_000_000;

/** What a run may do, from Settings (Downloads), kept beside the index so the background task can read it with the phone locked. */
export type EpisodeDownloadSettings = { wifiOnly: boolean; removePlayed: boolean; space: EpisodeSpace };
export const DEFAULT_DOWNLOAD_SETTINGS: EpisodeDownloadSettings = { wifiOnly: true, removePlayed: true, space: DEFAULT_SPACE };

/** An episode in a show's list, as much of it as a plan needs. */
export type ListedForDownload = { guid: string; title: string; audio: string; seconds: number | null; published?: string | null };

export const savedKey = (e: Pick<SavedEpisode, 'feed' | 'guid'>): string => episodeKey(e.feed, e.guid);

export function savedOf(index: Pick<EpisodeDownloads, 'episodes'>, feed: string, guid: string): SavedEpisode | undefined {
  return index.episodes.find((e) => e.feed === feed && e.guid === guid);
}

export const isAuto = (index: Pick<EpisodeDownloads, 'auto'>, feed: string): boolean => index.auto.some((s) => s.feed === feed);

/** Turns a show's Download new episodes on (with what a run needs to list it) or off. */
export function withAuto(index: EpisodeDownloads, show: AutoShow, on: boolean): EpisodeDownloads {
  const rest = index.auto.filter((s) => s.feed !== show.feed);
  return { ...index, auto: on ? [...rest, show] : rest };
}

export const totalBytes = (index: Pick<EpisodeDownloads, 'episodes'>): number => index.episodes.reduce((n, e) => n + e.bytes, 0);

/**
 * A file name for an episode, the same on every run: a hash of its feed and guid (either can hold any
 * character), and the extension of its address, which iOS's player goes by to read a file.
 */
export function episodeFile(feed: string, guid: string, audio: string): string {
  let hash = 0x811c9dc5;
  for (const ch of episodeKey(feed, guid)) {
    hash ^= ch.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const path = audio.split(/[?#]/)[0];
  const ext = /\.(mp3|m4a|m4b|aac|mp4|wav)$/i.exec(path)?.[1]?.toLowerCase() ?? 'mp3';
  return `episode-${hash.toString(16).padStart(8, '0')}-${guid.length}.${ext}`;
}

/** The newest `KEEP_NEWEST` episodes with audio, by date where the feed gives one, else in the feed's order. */
export function newestEpisodes(listed: readonly ListedForDownload[], count = KEEP_NEWEST): ListedForDownload[] {
  const time = (e: ListedForDownload) => (e.published ? Date.parse(e.published) : NaN);
  return listed
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => e.audio)
    .sort((a, b) => {
      const ta = time(a.e);
      const tb = time(b.e);
      if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) return tb - ta;
      return a.i - b.i;
    })
    .slice(0, count)
    .map(({ e }) => e);
}

/**
 * What one automatic show's run downloads and deletes. It wants the newest few not already played;
 * it deletes an automatic download that has dropped out of them, unless it's started and not finished
 * (a listener halfway through keeps it until the end). A download made by a tap is never deleted here.
 */
export function planShow(
  index: Pick<EpisodeDownloads, 'episodes'>,
  show: AutoShow,
  listed: readonly ListedForDownload[],
  places: readonly EpisodePlace[],
): { fetch: SavedEpisodeDraft[]; drop: string[] } {
  const wanted = newestEpisodes(listed).filter((e) => !placeOf(places, show.feed, e.guid)?.finished);
  const wantedGuids = new Set(wanted.map((e) => e.guid));
  const fetch = wanted
    .filter((e) => !savedOf(index, show.feed, e.guid))
    .map((e) => draftOf(show, e, show.language, true));
  const drop = index.episodes
    .filter((e) => e.feed === show.feed && e.auto && !wantedGuids.has(e.guid))
    .filter((e) => {
      const place = placeOf(places, e.feed, e.guid);
      return !place || place.finished;
    })
    .map(savedKey);
  return { fetch, drop };
}

/** What a download needs before its file exists. */
export type SavedEpisodeDraft = Omit<SavedEpisode, 'bytes' | 'savedAt'>;

export function draftOf(
  show: { feed: string; title: string; artwork: string },
  e: Pick<ListedForDownload, 'guid' | 'title' | 'audio' | 'seconds'>,
  language: GlossLanguage,
  auto: boolean,
): SavedEpisodeDraft {
  return { feed: show.feed, guid: e.guid, title: e.title, show: show.title, artwork: show.artwork, audio: e.audio, language, seconds: e.seconds, file: episodeFile(show.feed, e.guid, e.audio), auto };
}

/** A queued episode's draft, for a download asked for from its menu. */
export const draftOfQueued = (e: QueuedEpisode): SavedEpisodeDraft => ({
  feed: e.feed, guid: e.guid, title: e.title, show: e.show, artwork: e.artwork, audio: e.audio, language: e.language, seconds: e.seconds,
  file: episodeFile(e.feed, e.guid, e.audio), auto: false,
});

/** Remove after playing: the downloads of episodes finished at least a day ago. */
export function playedToRemove(index: Pick<EpisodeDownloads, 'episodes'>, places: readonly EpisodePlace[], now: number): string[] {
  return index.episodes
    .filter((e) => {
      const place = placeOf(places, e.feed, e.guid);
      return !!place?.finished && now - place.updatedAt >= REMOVE_PLAYED_AFTER_MS;
    })
    .map(savedKey);
}

/** Whether another download fits in Most space to use. One is let past the line only when nothing at all is kept, so a long episode can still be kept. */
export const hasRoom = (index: Pick<EpisodeDownloads, 'episodes'>, space: number): boolean =>
  index.episodes.length === 0 || totalBytes(index) < space;

/** Megabytes under a gigabyte, gigabytes from there: "412 MB", "1.2 GB". */
export function sizeLabel(bytes: number): string {
  if (bytes >= 1_000_000_000) return `${Number((bytes / 1_000_000_000).toFixed(1))} GB`;
  return `${Math.max(1, Math.round(bytes / 1_000_000))} MB`;
}

/** The Downloads screen's line: "412 MB of 1 GB used". */
export const usageLabel = (index: Pick<EpisodeDownloads, 'episodes'>, space: number): string =>
  index.episodes.length ? `${sizeLabel(totalBytes(index))} of ${sizeLabel(space)} used` : 'Nothing downloaded yet';

/** The episodes kept, newest download first, for the Downloads screen. */
export const keptNewestFirst = (index: Pick<EpisodeDownloads, 'episodes'>): SavedEpisode[] =>
  [...index.episodes].sort((a, b) => b.savedAt - a.savedAt);

/** The kept episode as Up Next plays it. */
export const queuedOf = (e: SavedEpisode): QueuedEpisode => ({
  kind: 'episode', feed: e.feed, guid: e.guid, title: e.title, show: e.show, artwork: e.artwork, audio: e.audio, language: e.language, seconds: e.seconds,
});

function validSaved(raw: unknown): raw is SavedEpisode {
  const e = raw as Partial<SavedEpisode> | null;
  return !!e && typeof e === 'object'
    && typeof e.feed === 'string' && typeof e.guid === 'string' && typeof e.title === 'string'
    && typeof e.show === 'string' && typeof e.artwork === 'string' && typeof e.audio === 'string'
    && typeof e.file === 'string' && typeof e.bytes === 'number' && typeof e.savedAt === 'number'
    && typeof e.auto === 'boolean' && typeof e.language === 'string'
    && (e.seconds === null || typeof e.seconds === 'number');
}

function validAuto(raw: unknown): raw is AutoShow {
  const s = raw as Partial<AutoShow> | null;
  return !!s && typeof s === 'object' && typeof s.feed === 'string' && typeof s.title === 'string' && typeof s.artwork === 'string' && typeof s.language === 'string';
}

/** The index as kept; anything unreadable is left out, and a file that isn't one is empty. */
export function parseEpisodeDownloads(raw: unknown): EpisodeDownloads {
  const r = raw as Partial<EpisodeDownloads> | null;
  if (!r || typeof r !== 'object' || r.version !== 1) return EMPTY_EPISODE_DOWNLOADS;
  return {
    version: 1,
    episodes: Array.isArray(r.episodes) ? r.episodes.filter(validSaved) : [],
    auto: Array.isArray(r.auto) ? r.auto.filter(validAuto) : [],
  };
}

export function parseDownloadSettings(raw: unknown): EpisodeDownloadSettings {
  const r = raw as Partial<EpisodeDownloadSettings> | null;
  if (!r || typeof r !== 'object') return DEFAULT_DOWNLOAD_SETTINGS;
  return {
    wifiOnly: typeof r.wifiOnly === 'boolean' ? r.wifiOnly : DEFAULT_DOWNLOAD_SETTINGS.wifiOnly,
    removePlayed: typeof r.removePlayed === 'boolean' ? r.removePlayed : DEFAULT_DOWNLOAD_SETTINGS.removePlayed,
    space: SPACE_CHOICES.find((s) => s === r.space) ?? DEFAULT_DOWNLOAD_SETTINGS.space,
  };
}

/** Whether a download may start on this connection: an automatic one waits for Wi-Fi under Only on Wi-Fi; one asked for by a tap goes on any. */
export const mayDownloadEpisode = (settings: Pick<EpisodeDownloadSettings, 'wifiOnly'>, path: NetworkPath, asked: boolean): boolean =>
  path !== 'none' && (asked || !settings.wifiOnly || path === 'wifi');

/** About how big an episode's file is, at 128 kbit/s, for the cellular question; null with no length. */
export const approxBytes = (seconds: number | null): number | null => (seconds ? seconds * 16_000 : null);

/**
 * The tag on an episode's row in its show's list: its download, with where it stopped when that's
 * known ("Played", "18 min left"), or just where it stopped. The symbol says it's on this iPhone
 * (filled) or on its way (outlined), and `spoken` says both for VoiceOver.
 */
export function downloadMark(where: string | null, saved: boolean, progress: number | null | undefined): { text: string; spoken: string; icon?: 'arrow.down.circle.fill' | 'arrow.down.circle'; quiet: boolean } | null {
  if (progress !== undefined) {
    const text = progress === null ? 'Downloading' : `Downloading ${Math.round(progress * 100)}%`;
    return { text, spoken: text, icon: 'arrow.down.circle', quiet: false };
  }
  if (saved) return { text: where ?? 'Downloaded', spoken: where ? `Downloaded. ${where}` : 'Downloaded', icon: 'arrow.down.circle.fill', quiet: !where || where === 'Played' };
  return where ? { text: where, spoken: where, quiet: where === 'Played' } : null;
}
