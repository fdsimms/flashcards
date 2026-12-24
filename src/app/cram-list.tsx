import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { CramWordList } from '../ui/cram/CramWordList';
import { OnTable } from '../ui/look';
import { useNoteQueue } from '../ui/useNoteQueue';
import { useReviewQueued } from '../ui/useReviewQueued';

/** The words and phrases of the cram `id` (its page's Your plan), with the cards being written for it. */
export default function CramListRoute() {
  const { repo, reader, openNoteEditor, undo } = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queue = useNoteQueue(reader.api);
  const review = useReviewQueued(queue.add);
  return (
    <OnTable>
      <CramWordList
        repo={repo}
        undo={undo}
        id={id}
        readerApi={reader.api}
        queued={queue.queue?.items}
        // Saving in the note editor is the approval, and the note leaves the queue once it's saved.
        approve={reader.api ? async (note) => {
          if (!(await review(note))) return false;
          await queue.remove(note.id);
          return true;
        } : undefined}
        retry={reader.api ? queue.retry : undefined}
        acceptDraft={reader.api ? queue.acceptDraft : undefined}
        onEditNote={(noteId, onClose) => openNoteEditor({ noteId }, () => onClose())}
      />
    </OnTable>
  );
}
