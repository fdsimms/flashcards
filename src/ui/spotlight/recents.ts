import { Paths } from 'expo-file-system';
import { addRecent, parseRecents } from '../../core/spotlight';
import { readJsonSafely, writeJsonSafely } from '../../media/safeJson';

/** The pull-down search's recent searches, in a file in the documents folder: this phone's own. */
const FILE = 'spotlight-recents.json';

export async function loadRecents(): Promise<string[]> {
  try {
    return parseRecents(await readJsonSafely(Paths.document, FILE));
  } catch {
    return [];
  }
}

function write(list: readonly string[]) {
  try {
    writeJsonSafely(Paths.document, FILE, list);
  } catch {
    // A convenience: not keeping it changes nothing else.
  }
}

export async function keepRecent(typed: string): Promise<void> {
  write(addRecent(await loadRecents(), typed));
}

export function clearRecents(): void {
  write([]);
}
