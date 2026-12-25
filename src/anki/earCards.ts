import type { AnkiLink } from '../db/ankiLink';
import { EAR_DECK, earDraft, earLater, earStepOf, earStepsIn, earToAdd, type EarStarts } from '../tools/earTraining/cards';
import { SKILL_NOTE_TYPE } from '../tools/skills';
import { ensureDeck } from './deckService';
import { saveNote, setCardStates, type NoteStore } from './noteService';
import { emptyFields, skillNoteType } from './skillCards';

/**
 * Adding ear training's cards (src/tools/earTraining/cards.ts): one Basic note for each step, in a deck of their own,
 * made with the first ones, or wherever the ones added before have been moved to. Every step after the first of its
 * ladder is suspended, and Review releases it once the step before has settled. Run only from the button that says how
 * many it adds.
 */
export async function addEarCards(
  store: NoteStore & Pick<AnkiLink, 'setAnkiCardStates'>,
  { starts, dayStartsAtHour, refresh, onProgress, now = new Date() }: {
    starts: EarStarts;
    dayStartsAtHour: number;
    /** Reads Franki's decks from the kept collection again, after a deck is made there. */
    refresh: () => Promise<void>;
    onProgress?: (done: number, total: number) => void;
    now?: Date;
  },
): Promise<{ deck: string; added: number }> {
  const type = await skillNoteType(store);
  const notes = [...await store.listNotes()];
  const steps = earToAdd(starts, notes);
  const deck = notes.find((n) => earStepOf(n.tags))?.deck ?? await ensureDeck(store, EAR_DECK, refresh, now);
  const settings = (await store.listDeckSettings()).get(deck) ?? {};
  // No language, so nothing on it is read aloud or counted as a word.
  if (settings.noteLanguage === undefined) await store.saveDeckSettings(deck, { ...settings, noteLanguage: '' });
  const wait = earLater(new Set([...earStepsIn(notes), ...steps.map((s) => s.id)]));
  const suspend = new Set<string>();
  let added = 0;
  try {
    for (const step of steps) {
      onProgress?.(added, steps.length);
      const { fields, tags } = earDraft(step);
      // A note of the learner's own can open with the same words: the step is told by its tag, so it's added all the same.
      const note = await saveNote(store, { deck, model: SKILL_NOTE_TYPE, fields: { ...emptyFields(type.fields), ...fields }, tags, allowDuplicate: true }, now);
      if (wait.has(step.id)) suspend.add(note.id);
      added++;
    }
  } finally {
    // The ones already in the deck too when a later one failed, or they'd all come up at once.
    if (suspend.size) await setCardStates(store, (await store.listCards()).filter((c) => suspend.has(c.noteId)), (s) => ({ ...s, suspended: true }), now, dayStartsAtHour);
  }
  return { deck, added };
}
