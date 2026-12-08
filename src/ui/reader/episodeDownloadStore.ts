import { Directory, File, Paths } from 'expo-file-system';
import { useEffect, useSyncExternalStore } from 'react';
import {
  DEFAULT_DOWNLOAD_SETTINGS, EMPTY_EPISODE_DOWNLOADS, parseDownloadSettings, parseEpisodeDownloads, savedKey, savedOf, withAuto,
  type AutoShow, type EpisodeDownloadSettings, type EpisodeDownloads, type SavedEpisodeDraft,
} from '../../reader/episodeDownloads';
import { episodeKey } from '../../reader/audioQueue';
import { readJsonSafely, writeJsonSafely } from '../../media/safeJson';
import { OfflineError } from '../../core/connection';
import { connection } from '../connection';

/**
 * The podcast episodes kept on this phone (src/reader/episodeDownloads.ts has the rules): their
 * files in the documents folder (not the caches folder, which iOS empties), an index beside them,
 * and the Downloads screen's settings. One store for the app and the background task
 * (episodeBackgroundTask.ts), which reads the same files with the phone locked, so nothing here is
 * in the Keychain.
 */

const INDEX = 'episode-downloads.json';
const SETTINGS = 'episode-download-settings.json';
const folder = () => new Directory(Paths.document, 'podcast-episodes');
/** A download that receives nothing for this long is given up: the network went dead. */
const STALLED_MS = 20_000;

let index: EpisodeDownloads = EMPTY_EPISODE_DOWNLOADS;
let settings: EpisodeDownloadSettings = DEFAULT_DOWNLOAD_SETTINGS;
let loaded: Promise<void> | null = null;
/** The downloads under way, by episode key, with how far each has got (0 to 1, or null with no length given). */
let progress: ReadonlyMap<string, number | null> = new Map();
const aborts = new Map<string, AbortController>();
/** Downloads stopped by Stop Downloading rather than by a dead network, which say nothing when they end. */
const stopped = new Set<string>();

/** Thrown by a download stopped on purpose (Stop Downloading, Remove all), which isn't a failure to report. */
export class DownloadStopped extends Error {}
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

function write(next: EpisodeDownloads) {
  index = next;
  changed();
  try {
    writeJsonSafely(Paths.document, INDEX, next);
  } catch {
    // Kept for as long as the app runs; the next change tries again.
  }
}

function setProgress(key: string, value: number | null | undefined) {
  const next = new Map(progress);
  if (value === undefined) next.delete(key);
  else next.set(key, value);
  progress = next;
  changed();
}

function fileOf(name: string): File {
  return new File(folder(), name);
}

function removeFile(name: string) {
  try {
    const f = fileOf(name);
    if (f.exists) f.delete();
  } catch {
    // Left behind: Remove all clears the folder.
  }
}

export const episodeDownloads = {
  get: (): EpisodeDownloads => index,
  settings: (): EpisodeDownloadSettings => settings,
  progress: (): ReadonlyMap<string, number | null> => progress,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  load(): Promise<void> {
    loaded ??= (async () => {
      try {
        index = parseEpisodeDownloads(await readJsonSafely(Paths.document, INDEX));
      } catch {
        // Nothing kept that can be read: the files are downloaded again.
      }
      try {
        settings = parseDownloadSettings(await readJsonSafely(Paths.document, SETTINGS));
      } catch {
        // The defaults.
      }
      changed();
    })();
    return loaded;
  },

  setSettings(change: Partial<EpisodeDownloadSettings>) {
    settings = { ...settings, ...change };
    changed();
    try {
      writeJsonSafely(Paths.document, SETTINGS, settings);
    } catch {
      // Holds until the app closes.
    }
  },

  /** A kept episode's file address, or null when it isn't kept (or its file has gone). */
  localUri(feed: string, guid: string): string | null {
    const saved = savedOf(index, feed, guid);
    if (!saved) return null;
    try {
      const f = fileOf(saved.file);
      return f.exists ? f.uri : null;
    } catch {
      return null;
    }
  },

  /** Turns a show's Download new episodes on or off; turning it off keeps what's already downloaded. */
  setAuto(show: AutoShow, on: boolean) {
    write(withAuto(index, show, on));
  },

  /**
   * Downloads one episode from its show's site, giving up when nothing arrives for STALLED_MS. A
   * second call for one under way waits for nothing and returns; a cancelled one throws.
   */
  async download(draft: SavedEpisodeDraft): Promise<void> {
    const key = savedKey(draft);
    if (progress.has(key) || savedOf(index, draft.feed, draft.guid)) return;
    if (connection.get().path === 'none') throw new OfflineError();
    const abort = new AbortController();
    aborts.set(key, abort);
    setProgress(key, 0);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const idle = () => { clearTimeout(timer); timer = setTimeout(() => abort.abort(), STALLED_MS); };
    let shown = 0;
    idle();
    try {
      const dir = folder();
      if (!dir.exists) dir.create({ intermediates: true });
      const target = fileOf(draft.file);
      const file = await File.downloadFileAsync(draft.audio, target, {
        idempotent: true,
        signal: abort.signal,
        onProgress: ({ bytesWritten, totalBytes }) => {
          idle();
          const share = totalBytes > 0 ? bytesWritten / totalBytes : null;
          // A change of a percent or more, so a long download doesn't redraw the screen on every packet.
          if (share === null ? shown !== -1 : Math.abs(share - shown) >= 0.01) {
            shown = share ?? -1;
            setProgress(key, share);
          }
        },
      });
      write({ ...index, episodes: [...index.episodes.filter((e) => savedKey(e) !== key), { ...draft, bytes: file.size ?? 0, savedAt: Date.now() }] });
    } catch (e) {
      removeFile(draft.file);
      throw stopped.has(key) ? new DownloadStopped() : e;
    } finally {
      clearTimeout(timer);
      stopped.delete(key);
      aborts.delete(key);
      setProgress(key, undefined);
    }
  },

  /** Stops a download under way; what came so far is deleted. */
  cancel(feed: string, guid: string) {
    const key = episodeKey(feed, guid);
    const abort = aborts.get(key);
    if (!abort) return;
    stopped.add(key);
    abort.abort();
  },

  /** Deletes kept episodes by key (`savedKey`). */
  remove(keys: readonly string[]) {
    if (!keys.length) return;
    const gone = index.episodes.filter((e) => keys.includes(savedKey(e)));
    if (!gone.length) return;
    for (const e of gone) removeFile(e.file);
    write({ ...index, episodes: index.episodes.filter((e) => !keys.includes(savedKey(e))) });
  },

  /** Deletes every kept episode; the shows set to download new episodes stay set. */
  removeAll() {
    for (const [key, a] of aborts) { stopped.add(key); a.abort(); }
    try {
      const dir = folder();
      if (dir.exists) dir.delete();
    } catch {
      // Whatever is left is written over.
    }
    write({ ...index, episodes: [] });
  },
};

/** What's kept and which shows download by themselves, for a screen. */
export function useEpisodeDownloads(): EpisodeDownloads {
  useEffect(() => { void episodeDownloads.load(); }, []);
  return useSyncExternalStore(episodeDownloads.subscribe, episodeDownloads.get);
}

/** The downloads under way, by episode key, with how far each has got. */
export function useEpisodeDownloading(): ReadonlyMap<string, number | null> {
  return useSyncExternalStore(episodeDownloads.subscribe, episodeDownloads.progress);
}

export function useEpisodeDownloadSettings(): EpisodeDownloadSettings {
  useEffect(() => { void episodeDownloads.load(); }, []);
  return useSyncExternalStore(episodeDownloads.subscribe, episodeDownloads.settings);
}
