import { SKILL_UNCHECKED_TAG } from '../core/skillTag';
import type { Note } from '../core/types';
import { takesBack, type TakesSentence } from '../tools/takesCards';
import { deleteNotesRecorded } from './changeUndo';
import { saveNote, type NoteStore } from './noteService';

/**
 * Saves the learner's check of takes cards (src/tools/takesCards.ts): each keeps the ticked sentences and loses its
 * unchecked tag, staying suspended for Review to release a couple a day. A card with none ticked is deleted, so Claude
 * can write that word new ones. The tap that runs this is the approval.
 */
export async function saveTakesCheck(store: NoteStore, checked: readonly { note: Note; keep: readonly TakesSentence[] }[], now: Date = new Date()): Promise<{ added: number; removed: number }> {
  const dropped = checked.filter((c) => !c.keep.length);
  let added = 0;
  for (const { note, keep } of checked) {
    if (!keep.length) continue;
    await saveNote(store, { id: note.id, deck: note.deck, model: note.model, fields: { ...note.fields, Back: takesBack(note.fields.Back ?? '', keep) }, tags: note.tags.filter((t) => t !== SKILL_UNCHECKED_TAG) }, now);
    added++;
  }
  if (dropped.length) {
    const r = await deleteNotesRecorded(store, dropped.map((c) => c.note.id), now);
    if (r.result.failed.length) throw r.result.error;
  }
  return { added, removed: dropped.length };
}
