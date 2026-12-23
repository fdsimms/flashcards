import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import { parsePastConversations, withConversation, type PastConversation } from './pastConversations';

/**
 * The finished conversations (pastConversations.ts), in a file in the documents folder, on this phone only. One
 * goes to the server only when a line of it is tried again or asked about. An unreadable file holds nothing; a
 * failed write throws, so a screen can say it wasn't saved.
 */
const FILE = 'past-conversations.json';

export async function loadPastConversations(): Promise<PastConversation[]> {
  try {
    return parsePastConversations(await readJsonSafely(Paths.document, FILE));
  } catch {
    return [];
  }
}

/** Puts a conversation just finished at the top. */
export async function savePastConversation(one: PastConversation): Promise<void> {
  writeJsonSafely(Paths.document, FILE, withConversation(await loadPastConversations(), one));
}
