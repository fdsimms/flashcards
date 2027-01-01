import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import { loadPastConversations } from './pastConversationsStorage';
import { fromPast, parseRegulars, withRegular, type Regular } from './picture/regulars';

/**
 * The people met at the bar who come back (picture/regulars.ts), in a file in the documents folder, on this phone only. What
 * they understood of the learner is sent with each line of a conversation with them, and nothing of it before. An unreadable
 * file holds nobody; a failed write throws. Before anybody is kept there, it's who the last conversations were with.
 */
const FILE = 'people-met.json';

/** One being saved, which a read right after it waits for. */
let saving: Promise<void> = Promise.resolve();

async function read(): Promise<Regular[]> {
  const kept = await readJsonSafely(Paths.document, FILE);
  return kept === null ? fromPast(await loadPastConversations()) : parseRegulars(kept);
}

export async function loadRegulars(): Promise<Regular[]> {
  await saving.catch(() => undefined);
  return read().catch(() => []);
}

/** Keeps somebody just talked with. */
export function saveRegular(one: Regular): Promise<void> {
  saving = saving.catch(() => undefined).then(async () => { writeJsonSafely(Paths.document, FILE, withRegular(await read().catch(() => []), one)); });
  return saving;
}
