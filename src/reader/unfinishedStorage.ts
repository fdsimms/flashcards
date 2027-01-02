import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import { parseUnfinished, withoutUnfinished, withUnfinished, type Unfinished } from './unfinished';

/** The conversations left partway (unfinished.ts), in a file in the documents folder, on this phone only. An unreadable file holds nothing. */
const FILE = 'unfinished-conversations.json';

// One at a time: each reads the file before it writes it, and a conversation is kept again with every line.
let saving: Promise<void> = Promise.resolve();
const change = (to: (list: Unfinished[]) => Unfinished[]): Promise<void> => {
  saving = saving.then(async () => {
    const list = await read();
    const next = to(list);
    if (next.length || list.length) writeJsonSafely(Paths.document, FILE, next);
  }).catch(() => undefined); // Nobody asked for this save, and the next line makes another.
  return saving;
};

async function read(): Promise<Unfinished[]> {
  try {
    return parseUnfinished(await readJsonSafely(Paths.document, FILE));
  } catch {
    return [];
  }
}

/** As they are once anything being kept has been. */
export const loadUnfinished = (): Promise<Unfinished[]> => saving.then(read);

/** Keeps one as it is now. */
export const keepUnfinished = (one: Unfinished): Promise<void> => change((list) => withUnfinished(list, one));

/** Takes out the one that began then. */
export const dropUnfinished = (started: number): Promise<void> => change((list) => withoutUnfinished(list, started));
