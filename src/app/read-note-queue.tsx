import { Redirect } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { dropWord } from '../reader/heldNotes';
import { adoptionFor } from '../reader/noteQueue';
import { noteQueueStore } from '../reader/noteQueueStore';
import { adoptionLine } from '../wanikani/handoff';
import { deckShortName } from '../ui/deckShortName';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { ReadNoteQueue } from '../ui/reader/ReadNoteQueue';
import { heldWords, useHeldWords } from '../ui/held';
import { useAdoptQueued, useApproveQueued } from '../ui/useApproveQueued';
import { useNoteQueue } from '../ui/useNoteQueue';
import { useReviewQueued } from '../ui/useReviewQueued';

/** The queued notes, opened from the deck list's card: review what Claude filled in, one note at a time. */
export default function ReadNoteQueueRoute() {
  const { reader, repo, wanikani } = useApp();
  const { queue, error, dropped, clearDropped, refresh, retry, acceptDraft, remove, add } = useNoteQueue(reader.api);
  const review = useReviewQueued(add);
  const adopt = useAdoptQueued(remove);
  // A WaniKani word the collection already has a note for is confirmed by an alert that updates that note; any other opens in the editor.
  const onReview = async (note: Parameters<typeof review>[0]) => (await adopt(note)) ?? review(note);
  // What saving each such word changes in the note it adopts, for its row.
  const [adopting, setAdopting] = useState<Record<number, string>>({});
  useEffect(() => {
    const wk = (queue?.items ?? []).filter((n) => n.wanikani_id && n.state === 'ready');
    if (!wk.length) { setAdopting({}); return; }
    let gone = false;
    Promise.all([repo.listNotes(), repo.listNoteTypes()]).then(([notes, types]) => {
      if (gone) return;
      const lines: Record<number, string> = {};
      for (const n of wk) {
        const a = adoptionFor(n, notes, types);
        if (a) lines[n.id] = adoptionLine(n.entry, deckShortName(a.existing.deck), a.adoption.changes);
      }
      setAdopting(lines);
    }, () => undefined);
    return () => { gone = true; };
  }, [queue, repo]);
  const held = useHeldWords();
  const approveAll = useApproveQueued(remove);
  // The words taken off as duplicates are said once, on this screen, and forgotten when it's left.
  useEffect(() => clearDropped, [clearDropped]);
  if (!reader.api) return <Redirect href="/read-settings" />;
  return (
    <OnTable><ReadNoteQueue
      queue={queue}
      error={error}
      dropped={dropped}
      held={held}
      adopting={adopting}
      onRemoveHeld={(deck, entry) => { void heldWords.update((list) => dropWord(list, deck, entry)); }}
      getItems={() => noteQueueStore.get().queue?.items ?? []}
      onReview={onReview}
      onApproveAll={approveAll}
      onRetry={retry}
      onAcceptDraft={acceptDraft}
      onRemove={remove}
      onStopReviewing={async (note) => {
        if (note.wanikani_id) wanikani.skipQueued(note.wanikani_id, note.entry, note.fields.Meaning ?? note.meaning);
        await remove(note.id);
      }}
      onRefresh={refresh}
    /></OnTable>
  );
}
