import { Paths } from 'expo-file-system';
import { readJsonSafely } from '../media/safeJson';
import { parseKept, type KeptCorrection } from './corrections';

/**
 * The corrections kept on this phone before the server kept them (corrections.ts), in a file in the
 * documents folder. Only read: nothing adds to it any more. An unreadable file holds nothing.
 */
const FILE = 'kept-corrections.json';

export async function loadKept(): Promise<KeptCorrection[]> {
  try {
    return parseKept(await readJsonSafely(Paths.document, FILE));
  } catch {
    return [];
  }
}
