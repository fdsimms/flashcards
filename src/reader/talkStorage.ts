import { Directory, File, Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import type { Language } from './api';
import { filesOf, NO_TALKS, parseTalks, pruned, withTalk, type TalkDay, type TalkState } from './talk';

/**
 * One-minute talks (talk.ts), on this phone only: what each day came to in a file in the documents folder, and
 * the recordings still to be played in a folder beside it. Read once and held here, so Today's plan, the tool and
 * Your level show the same thing, and every change reaches them. The recordings are never sent anywhere.
 */
const FILE = 'talks.json';
const folder = () => new Directory(Paths.document, 'talks');

let state: TalkState = NO_TALKS;
let read: Promise<void> | undefined;
const listeners = new Set<() => void>();

/** What's been read so far: nothing, until `loadTalks` has. */
export const talks = (): TalkState => state;

export function loadTalks(): Promise<TalkState> {
  read ??= readJsonSafely(Paths.document, FILE).catch(() => null).then((saved) => { state = parseTalks(saved); });
  return read.then(() => state);
}

export function subscribeTalks(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

let queue: Promise<unknown> = Promise.resolve();

/** One change at a time, each given the state as it is when its turn comes. Rejects when it couldn't be saved, with nothing changed. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const done = queue.then(async () => { await loadTalks(); return work(); });
  queue = done.catch(() => undefined);
  return done;
}

function save(next: TalkState): void {
  if (next === state) return;
  writeJsonSafely(Paths.document, FILE, next);
  state = next;
  for (const l of listeners) l();
}

/** Changes what's kept. `today`: recordings nothing will play again by then are deleted (`pruned`). */
export function changeTalks(change: (s: TalkState) => TalkState, today: string): Promise<void> {
  return inTurn(async () => {
    save(pruned(change(state), today));
    const used = filesOf(state);
    const dir = folder();
    if (!dir.exists) return;
    for (const f of dir.list()) {
      if (!(f instanceof File) || used.has(f.name)) continue;
      try { f.delete(); } catch { /* tried again at the next change */ }
    }
  });
}

/** Keeps a talk just given, its recording first (null when there is none): one that can't be written leaves the talk's numbers. */
export function saveTalk(language: Language, talk: TalkDay, sound: Uint8Array | null): Promise<void> {
  return inTurn(async () => {
    const file = sound ? keepSound(`${language}-${talk.at}.wav`, sound) : undefined;
    save(withTalk(state, language, file ? { ...talk, file } : talk));
  });
}

function keepSound(name: string, sound: Uint8Array): string | undefined {
  try {
    const dir = folder();
    if (!dir.exists) dir.create({ intermediates: true });
    new File(dir, name).write(sound);
    return name;
  } catch {
    return undefined;
  }
}

/** Where a talk's recording is now: the documents folder moves with each install, so only its name is kept. */
export const talkSound = (file: string): File => new File(folder(), file);
