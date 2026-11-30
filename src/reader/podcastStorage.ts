import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import type { PodcastFollow } from './api';
import { parseFollows, parseShows, type RememberedShow } from './podcasts';

/**
 * The podcasts used before (podcasts.ts), in a file in the documents folder, for the add screen.
 * Kept on this phone only; an unreadable file holds none.
 */
const FILE = 'podcast-shows.json';

export async function loadShows(): Promise<RememberedShow[]> {
  try {
    return parseShows(await readJsonSafely(Paths.document, FILE));
  } catch {
    return [];
  }
}

export function saveShows(list: readonly RememberedShow[]): void {
  try {
    writeJsonSafely(Paths.document, FILE, list);
  } catch {
    // A list of shows used before is a convenience: not being able to keep it changes nothing else.
  }
}

/**
 * The followed shows as the server last gave them, kept so the add screen can list them with no
 * connection. The server's list is the one that counts; this is replaced each time it is read.
 */
const FOLLOWS_FILE = 'podcast-follows.json';

export async function loadFollowsCopy(): Promise<PodcastFollow[]> {
  try {
    return parseFollows(await readJsonSafely(Paths.document, FOLLOWS_FILE));
  } catch {
    return [];
  }
}

export function saveFollowsCopy(list: readonly PodcastFollow[]): void {
  try {
    writeJsonSafely(Paths.document, FOLLOWS_FILE, list);
  } catch {
    // Only a copy for offline use: the server still has the list.
  }
}
