import { useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import type { WordChoice } from '../core/quickAdd';
import type { Note } from '../core/types';
import type { RecordedChange } from '../anki/changeUndo';

/** What the note editor hands back when it closes; none when it was closed without saving. */
/** `change`: what Undo takes back, for an edit or a delete (already on the app's Undo, useUndo). */
/** `cardsChanged`: the note wasn't saved, but a card was unsuspended, unburied or unflagged in it. */
/** `chose` and `dropped` answer a queued word's `choice`: another word was meant, or none of them. */
export type NoteEditorResult = { saved: Note; change?: RecordedChange } | { deleted: string; change?: RecordedChange } | { cardsChanged: true } | { chose: { entry: string; meaning: string } } | { dropped: true };
/**
 * A note to edit, or a new one in `deck`, with `model` and `fields` filled in when given (Read & Listen's
 * marked words). `choice`: a queued word that could be more than one word, for the editor to ask which.
 */
export type NoteEditorTarget = { noteId: string } | { deck: string | null; model?: string; fields?: Record<string, string>; fieldNotes?: Record<string, string>; tags?: string[]; choice?: WordChoice };

/**
 * Opening the note editor (the `note-editor` route, a modal) from any screen, and handing what
 * happened in it back to the screen that opened it.
 */
export function useNoteEditor() {
  const router = useRouter();
  const editorClose = useRef<((result?: NoteEditorResult) => void) | null>(null);
  const openNoteEditor = useCallback((target: NoteEditorTarget, onClose: (result?: NoteEditorResult) => void) => {
    // One editor at a time: a second tap before the first one is up (it clears this as it closes)
    // is answered as closed without a change, rather than pushing another over it.
    if (editorClose.current) { onClose(undefined); return; }
    editorClose.current = onClose;
    const params: Record<string, string> = 'noteId' in target ? { noteId: target.noteId } : target.deck ? { deck: target.deck } : {};
    if (!('noteId' in target)) {
      if (target.model) params.model = target.model;
      if (target.fields) params.fields = JSON.stringify(target.fields);
      if (target.fieldNotes) params.fieldNotes = JSON.stringify(target.fieldNotes);
      if (target.tags?.length) params.tags = JSON.stringify(target.tags);
      if (target.choice) params.choice = JSON.stringify(target.choice);
    }
    router.push({ pathname: '/note-editor', params });
  }, [router]);
  const finishNoteEditor = useCallback((result?: NoteEditorResult) => {
    const close = editorClose.current;
    editorClose.current = null;
    close?.(result);
  }, []);
  return { openNoteEditor, finishNoteEditor };
}
