import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import { NO_COPIES, parseCopies, type Copies } from './conversationCopies';

/** Which conversations the server has a copy of (conversationCopies.ts), in a file in the documents folder. An unreadable file holds none, so they're sent again. */
const FILE = 'conversation-copies.json';

// One at a time: each reads the file before it writes it.
let saving: Promise<void> = Promise.resolve();

const read = async (): Promise<Copies> => parseCopies(await readJsonSafely(Paths.document, FILE).catch(() => NO_COPIES));

/** As they are once anything being saved has been. */
export const loadCopies = (): Promise<Copies> => saving.then(read);

/** A failed write throws, so what was asked to be deleted isn't said to be. */
export function changeCopies(to: (copies: Copies) => Copies): Promise<void> {
  const mine = saving.then(async () => { writeJsonSafely(Paths.document, FILE, to(await read())); });
  saving = mine.catch(() => undefined);
  return mine;
}
