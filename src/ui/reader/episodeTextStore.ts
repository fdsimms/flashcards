import { Paths } from 'expo-file-system';
import { parseEpisodeTexts, playerText, type EpisodeTexts } from '../../reader/episodeTexts';
import { episodeKey, type QueuedEpisode } from '../../reader/audioQueue';
import { readJsonSafely, writeJsonSafely } from '../../media/safeJson';
import { connection } from '../connection';
import { downloads } from './readerDownloads';

// src/reader/episodeTexts.ts's map, kept in the documents folder.
const FILE = 'episode-texts.json';
let map: EpisodeTexts = {};
let loading: Promise<void> | null = null;

export function loadEpisodeTexts(): Promise<void> {
  loading ??= (async () => {
    try {
      // What was learned before the file was read is newer than it.
      map = { ...parseEpisodeTexts(await readJsonSafely(Paths.document, FILE)), ...map };
    } catch {
      // Unreadable: the server says it again.
    }
  })();
  return loading;
}

export function learnEpisodeTexts(change: (map: EpisodeTexts) => EpisodeTexts): void {
  void loadEpisodeTexts().then(() => {
    const next = change(map);
    if (next === map) return;
    map = next;
    try {
      writeJsonSafely(Paths.document, FILE, map);
    } catch {
      // Kept while the app runs.
    }
  });
}

/** The text an episode's player opens on now (`playerText`), or null. */
export const textFor = (episode: Pick<QueuedEpisode, 'feed' | 'guid'>): number | null =>
  playerText(map, episodeKey(episode.feed, episode.guid), {
    unreachable: connection.cantReachHome(),
    kept: (id) => downloads.get().texts.some((t) => t.id === id && t.complete),
  });

/** Whether a text is an episode's, before the text itself is read: what the player has under it depends on it. */
export const isEpisodeText = (textId: number): boolean => Object.values(map).includes(textId);
