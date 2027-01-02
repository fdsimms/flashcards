import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import { readDrillMarks, withDrill, type DrillMark } from '../tools/drillSubjects';
import type { Drill } from './picture/drill';
import type { Chat } from './situations';

/**
 * What was drilled with the tutor and how each use of it went last (tools/drillSubjects.ts), in a file in the documents folder,
 * on this phone only: what the next one offers first, and which uses it starts with. It never reaches a card. An unreadable file holds
 * nothing; a failed write throws.
 */
const FILE = 'drills.json';

/** One being saved, which a read right after it waits for. */
let saving: Promise<void> = Promise.resolve();

const read = async (): Promise<DrillMark[]> => readDrillMarks(await readJsonSafely(Paths.document, FILE));

export async function loadDrillMarks(): Promise<DrillMark[]> {
  await saving.catch(() => undefined);
  return read().catch(() => []);
}

/** Keeps how a finished drill went. */
export function saveDrill(chat: Chat, drill: Drill): Promise<void> {
  saving = saving.catch(() => undefined).then(async () => { writeJsonSafely(Paths.document, FILE, withDrill(await read().catch(() => []), chat, drill, Date.now())); });
  return saving;
}
