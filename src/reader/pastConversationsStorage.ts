import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import { withWanted } from './missingWord';
import { parsePastConversations, withConversation, withFeedback, type PastConversation } from './pastConversations';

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

/** Puts a conversation just finished at the top, in place of how it was partway (`instead`). */
export async function savePastConversation(one: PastConversation, instead?: number): Promise<void> {
  writeJsonSafely(Paths.document, FILE, withConversation(await loadPastConversations(), one, instead));
}

/** Saves the feedback of the one from `at` again, with a line of it said to be no mistake. One that's gone stays gone. */
export async function savePastFeedback(at: number, feedback: PastConversation['feedback']): Promise<void> {
  writeJsonSafely(Paths.document, FILE, withFeedback(await loadPastConversations(), at, feedback));
}

/** Keeps a word the learner was missing with the conversation from `at`, for the next one (missingWord.ts). */
export async function savePastWanted(at: number, word: { word: string; english: string }): Promise<void> {
  writeJsonSafely(Paths.document, FILE, withWanted(await loadPastConversations(), at, word));
}
