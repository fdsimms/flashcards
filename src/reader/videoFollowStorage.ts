import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import type { VideoFollow } from './api';
import { parseVideoFollows } from './videoFollows';

/**
 * The followed channels and playlists as the server last gave them, kept so A video and Listen can
 * list them with no connection. The server's list is the one that counts; this is replaced each time
 * it is read.
 */
const FILE = 'video-follows.json';

export async function loadVideoFollowsCopy(): Promise<VideoFollow[]> {
  try {
    return parseVideoFollows(await readJsonSafely(Paths.document, FILE));
  } catch {
    return [];
  }
}

export function saveVideoFollowsCopy(list: readonly VideoFollow[]): void {
  try {
    writeJsonSafely(Paths.document, FILE, list);
  } catch {
    // Only a copy for offline use: the server still has the list.
  }
}
