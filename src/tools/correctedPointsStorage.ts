import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';

/** The phone's copy of what the server last listed (correctedPoints.ts), so a review opened with no connection still starts the right lesson. */
const FILE = 'corrected-points.json';

export async function loadCorrectedPointsCopy(): Promise<unknown> {
  try {
    return await readJsonSafely(Paths.document, FILE);
  } catch {
    return null;
  }
}

export function saveCorrectedPointsCopy(raw: unknown[]): void {
  try {
    writeJsonSafely(Paths.document, FILE, raw);
  } catch {
    // Read from the server again next launch.
  }
}
