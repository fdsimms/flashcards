import { useCallback } from 'react';
import { Alert } from 'react-native';
import { DuplicateNote, saveNote } from '../anki/noteService';
import { keepLineClip } from '../anki/recordService';
import { runningCramTags } from '../core/cram';
import { failureText } from '../core/failure';
import { readerLanguageOf } from '../core/leechHint';
import type { Note } from '../core/types';
import type { QueuedNote } from '../reader/api';
import { hasClip, type Heard } from '../reader/heardLine';
import { noteQueueStore } from '../reader/noteQueueStore';
import { adoptionFor, approvalDraft, queuedFieldNames } from '../reader/noteQueue';
import { adoptionLine } from '../wanikani/handoff';
import { useApp } from './AppContext';
import { afterSave, useVoiceSettings } from './RecordAudio';
import { deckShortName } from './deckShortName';
import { cramsNow, loadCrams } from './useCrams';
import { usePairFollowUps } from './usePairFollowUps';
import { useRecorder } from './useRecorder';

/** How an approval went: the notes saved, the ones the deck refused (still queued, with why), and the ones saved but not taken off the queue. */
export type Approval = { saved: number; refused: { id: number; entry: string; reason: string }[]; stuck: string[]; stuckError?: unknown };

/**
 * "Approve all" on the queued notes: saves each ready note as the note editor would save it untouched
 * (`approvalDraft`), then takes it off the queue. The caller asks first, in an alert naming how many
 * notes will be added, and that tap is the approval (the way `usePairFollowUps` links an aspect pair).
 * `onProgress` hears after each note is dealt with, so the screen can show how far along it is.
 * A note the deck refuses as a duplicate is taken off the queue and said so on the screen, as the look
 * that finds one on arrival does (`checkAgainstDeck`); any other refusal stays queued with its reason.
 * The rest are still saved.
 * New notes are recorded afterward one at a time, in the background, with one alert if any fail, and a
 * word heard in a text then gets its line's clip the same way (src/reader/heardLine.ts). A word from
 * WaniKani the collection already has a note for updates that note (`adoptionFor`) instead.
 */
export function useApproveQueued(remove: (id: number) => Promise<void>): (notes: QueuedNote[], onProgress?: (done: number, id: number, saved: boolean) => void) => Promise<Approval> {
  const { repo, reader } = useApp();
  const api = reader.api;
  const recorder = useRecorder();
  const settings = useVoiceSettings(repo);
  const followUps = usePairFollowUps();

  return useCallback(async (notes, onProgress) => {
    const noteTypes = await repo.listNoteTypes();
    const { dayStartsAtHour } = await repo.collectionSettings();
    const allCrams = await loadCrams(repo).catch(() => cramsNow());
    // Only crams in each note's own language take it (runningCramTags): a batch is often several languages.
    // Read always: a WaniKani word may already have a note to adopt.
    const allNotes = await repo.listNotes();
    const result: Approval = { saved: 0, refused: [], stuck: [] };
    const savedNotes: Note[] = [];
    const heardNotes: { saved: Note; heard: Heard & { text_id: number; line: number } }[] = [];
    let done = 0;
    for (const note of notes) {
      const names = queuedFieldNames(note, noteTypes);
      try {
        const adopt = adoptionFor(note, allNotes, noteTypes);
        if (adopt) {
          await saveNote(repo, { id: adopt.existing.id, deck: adopt.existing.deck, model: adopt.existing.model, fields: adopt.adoption.fields, tags: adopt.adoption.tags });
          result.saved++;
          try { await remove(note.id); } catch (e) { result.stuck.push(note.entry); result.stuckError = e; }
          onProgress?.(++done, note.id, true);
          continue;
        }
        const draft = approvalDraft(note, names, []);
        const crams = runningCramTags(allCrams, allNotes, readerLanguageOf({ id: '', ...draft }), new Date(), dayStartsAtHour);
        const saved = await saveNote(repo, approvalDraft(note, names, crams));
        savedNotes.push(saved);
        if (hasClip(note.heard)) heardNotes.push({ saved, heard: note.heard });
        result.saved++;
      } catch (e) {
        if (e instanceof DuplicateNote) {
          try {
            await remove(note.id);
            noteQueueStore.set({ dropped: [...noteQueueStore.get().dropped, { entry: approvalDraft(note, names, []).fields.Entry || note.entry, deck: deckShortName(e.deck) }] });
            onProgress?.(++done, note.id, false);
            continue;
          } catch {
            // Couldn't take it off the queue: it stays, marked with the reason, as any refusal does.
          }
        }
        result.refused.push({ id: note.id, entry: note.entry, reason: failureText(e, { next: 'Open it from the list to try again.' }) });
        onProgress?.(++done, note.id, false);
        continue;
      }
      try {
        await remove(note.id);
      } catch (e) {
        result.stuck.push(note.entry);
        result.stuckError = e;
      }
      onProgress?.(++done, note.id, true);
    }
    // Each saved verb's aspect pair: the partner to queue, or to link back (Russian and Polish).
    void followUps(savedNotes);
    // Recording is slow and not part of approving: one at a time, so a long list isn't 50 requests at once.
    void (async () => {
      let failed = 0;
      for (const saved of savedNotes) await afterSave(recorder, saved, { added: true, settings, onFailure: () => { failed++; } });
      if (failed) {
        Alert.alert(
          failed === 1 ? 'Saved 1 note without a recording' : `Saved ${failed} notes without a recording`,
          "Record them later with Record audio in the note editor, or from the deck's options.",
        );
      }
      if (!api || !recorder) return;
      let noClip = 0;
      for (const { saved, heard } of heardNotes) {
        try {
          await keepLineClip(recorder, saved.id, await api.lineClip(heard.text_id, heard.line));
        } catch {
          noClip++;
        }
      }
      if (noClip) {
        Alert.alert(
          noClip === 1 ? "Saved 1 note without its line's clip" : `Saved ${noClip} notes without their line's clip`,
          "Couldn't fetch the clips from your server. The lines are still in the notes.",
        );
      }
    })();
    return result;
  }, [repo, recorder, settings, remove, api, followUps]);
}

/**
 * Opening a queued WaniKani word that the collection already has a note for: an alert saying what saving
 * changes in that note (`adoptionLine`), and its button is the approval, as Approve all's is. Resolves
 * true once the note is updated and the word is off the queue. The note editor can't open an existing
 * note with changes waiting in it, so the alert stands in for it; the note can still be edited after.
 */
export function useAdoptQueued(remove: (id: number) => Promise<void>): (note: QueuedNote) => Promise<boolean | undefined> {
  const { repo } = useApp();
  return useCallback(async (note) => {
    const [notes, noteTypes] = await Promise.all([repo.listNotes(), repo.listNoteTypes()]);
    const adopt = adoptionFor(note, notes, noteTypes);
    // Not a word to adopt (or its note is gone): the caller opens it in the note editor as usual.
    if (!adopt) return undefined;
    const entry = note.entry;
    return new Promise<boolean>((resolve) => Alert.alert(
      `Update your note for ${entry}?`,
      adoptionLine(entry, deckShortName(adopt.existing.deck), adopt.adoption.changes),
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        {
          text: 'Update',
          onPress: async () => {
            try {
              await saveNote(repo, { id: adopt.existing.id, deck: adopt.existing.deck, model: adopt.existing.model, fields: adopt.adoption.fields, tags: adopt.adoption.tags });
            } catch (e) {
              Alert.alert(`Couldn't update ${entry}`, failureText(e, { next: 'Try again.' }));
              resolve(false);
              return;
            }
            try { await remove(note.id); } catch { /* Updated; the row leaves at the next look, or the owner removes it. */ }
            resolve(true);
          },
        },
      ],
    ));
  }, [repo, remove]);
}
