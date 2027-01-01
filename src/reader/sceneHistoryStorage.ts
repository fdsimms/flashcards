import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import { parseSceneHistory, withRight, withScene, type PastScene } from './sceneHistory';

/**
 * The Situations scenes done (sceneHistory.ts), in a file in the documents folder. Kept on this phone only;
 * a scene's last conversation goes to the server when it's done again. An unreadable file holds nothing; a
 * failed write throws, so a screen can say it wasn't saved.
 */
const FILE = 'situation-scenes.json';

export async function loadSceneHistory(): Promise<PastScene[]> {
  try {
    return parseSceneHistory(await readJsonSafely(Paths.document, FILE));
  } catch {
    return [];
  }
}

/** Puts a scene just done in the history. */
export async function saveSceneDone(past: PastScene): Promise<void> {
  writeJsonSafely(Paths.document, FILE, withScene(await loadSceneHistory(), past));
}

/** Counts the lines right in the scene done at `at` again, with one of them said to be no mistake. */
export async function saveSceneRight(at: number, feedback: Parameters<typeof withRight>[2]): Promise<void> {
  writeJsonSafely(Paths.document, FILE, withRight(await loadSceneHistory(), at, feedback));
}
