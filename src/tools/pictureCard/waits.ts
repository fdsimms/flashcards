import type { Card, Note } from '../../core/types';
import type { Language } from '../../reader/api';
import { drillOfTags, languageOfDeck } from '../skills';
import { pictureMissing, pictureWords, type PictureWords } from './words';

/** The words of `language` a picture can use, in the decks of that language. */
export const pictureWordsIn = (language: Language, notes: Iterable<Note>, cards: Iterable<Card>): PictureWords | undefined =>
  pictureWords(language, notes, cards, (n) => languageOfDeck(n.deck)?.language === language);

/** What each Picture card still waits for, by card id: words with a drawing, and the ones its sentences are said with. Nothing for one that has them. */
export function pictureWaits(cards: readonly Card[], notes: ReadonlyMap<string, Note>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const words = new Map<Language, PictureWords | undefined>();
  for (const card of cards) {
    const note = notes.get(card.noteId), drill = note && drillOfTags(note.tags);
    if (drill?.step.group !== 'picture') continue;
    if (!words.has(drill.language)) words.set(drill.language, pictureWordsIn(drill.language, notes.values(), cards));
    const missing = pictureMissing(drill.language, words.get(drill.language), card.suspended === false);
    if (missing.length) out.set(card.id, missing);
  }
  return out;
}
