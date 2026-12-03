import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import { parseMemory, type Memory } from './justTalk';

/**
 * What Just talk's friends remember (justTalk.ts), in a file in the documents folder. Kept on this
 * phone only, sent with each turn of a call. An unreadable file holds nothing; a failed write
 * throws, so a screen can say the change wasn't saved.
 */
const FILE = 'just-talk-memory.json';

export async function loadMemory(): Promise<Memory> {
  try {
    return parseMemory(await readJsonSafely(Paths.document, FILE));
  } catch {
    return parseMemory(null);
  }
}

export function saveMemory(memory: Memory): void {
  writeJsonSafely(Paths.document, FILE, memory);
}
