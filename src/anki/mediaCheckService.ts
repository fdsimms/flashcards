import { checkMedia, type MediaCheck } from './mediaCheck';
import type { NoteStore } from './noteService';
import { PENDING_DELETION, type MediaState } from './sync/mediaSync';

/**
 * Check Media on the phone (mediaCheck.ts): the media folder against every note. Deleting the unused files
 * takes them off the phone and, for a file the server has, sends its deletion at the next media sync
 * (`PENDING_DELETION`), so Anki's other devices lose it too, as Anki's own Check Media then sync does. A file
 * never sent is just taken off the list waiting to go.
 */
export async function runMediaCheck(store: NoteStore, files: { name: string; size: number }[]): Promise<MediaCheck> {
  return checkMedia(files, await store.listNotes());
}

export async function deleteUnusedMedia(names: string[], folder: { remove(name: string): void }, state: MediaState): Promise<number> {
  const pending = await state.pending();
  let n = 0;
  for (const name of names) {
    folder.remove(name);
    if (await state.recorded(name)) await state.setPending(name, PENDING_DELETION);
    else if (pending.has(name)) await state.setPending(name, null);
    n++;
  }
  return n;
}
