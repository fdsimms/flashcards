import type { NoteQueue } from './api';
import { withoutRemoved, type HeldRemoval } from './heldNotes';
import { withPictures } from './sharedPictures';

/** A word taken off the queue because the deck already had it, and the deck that has it, as a screen names it. */
export type DroppedWord = { entry: string; deck: string };

/**
 * The queue as the server last said it, the last problem reaching it (null when the last ask worked), and
 * the words taken off it because the deck already had them, kept until the queue screen has shown them. `pictures` are the
 * ones its words take from cards already there (sharedPictures.ts), by id: each new answer of the server's is shown with them.
 * `removing` is the words the server still has to be told to take off (heldNotes.ts): no answer shows them.
 */
export type NoteQueueState = { queue: NoteQueue | null; error: string | null; dropped: DroppedWord[]; pictures: ReadonlyMap<number, string>; removing: readonly HeldRemoval[] };

/**
 * One copy of the queue for the deck list's card and the queue screens, so they agree and the server is
 * asked once for all of them (src/ui/useNoteQueue.ts does the asking).
 */
export function createNoteQueueStore() {
  const empty: NoteQueueState = { queue: null, error: null, dropped: [], pictures: new Map(), removing: [] };
  let value = empty;
  const listeners = new Set<() => void>();
  // What isn't given is kept: an answer from the server leaves `dropped` as it was.
  const set = (next: Partial<NoteQueueState>) => {
    const all = { ...value, ...next };
    const shown = all.queue && withoutRemoved(all.queue, all.removing);
    value = { ...all, queue: withPictures(shown, all.pictures) };
    listeners.forEach((l) => l());
  };
  return {
    get: (): NoteQueueState => value,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set,
    // What's still to be removed belongs to the phone, not to one sign-in's answers.
    clear: () => set({ ...empty, removing: value.removing }),
  };
}

export const noteQueueStore = createNoteQueueStore();
