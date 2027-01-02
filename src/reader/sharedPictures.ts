// One picture for a thing in every language: a word takes the picture already on a card with the same meaning, so a hoodie
// looks the same on the Spanish card and the Polish one, and it's one the owner has already said is right. Pure, so it's
// tested; it only reads. The servers look for one the same way before they draw (server/speech/franki_speech/shared_pictures.py).
import { headword } from '../core/forms';
import { htmlToText } from '../core/html';
import { parsePictures, PICTURE_BREAK } from '../core/noteIcon';
import { isAdjective } from '../core/nounAnswer';
import { numberedSenses, withoutNumber } from '../core/senseMarks';
import type { Note } from '../core/types';
import { languageOfDeck } from '../tools/skills';
import type { NoteQueue, QueuedNote } from './api';
import { asName } from './picture/things';

/**
 * What a card stands for, to find another for the same thing: the first meaning it lists, with its bracket, so "glass
 * (material)" isn't the glass on a table. An English deck's word is the name itself. An adjective is kept apart, or orange
 * the color would get the fruit's picture. The servers' `thing_of` has to say the same: both are checked against
 * server/speech/tests/same_thing.json.
 */
export function thingOf(language: string | undefined, entry: string, meaning: string, adjective: boolean): string {
  const said = htmlToText(language === 'en' ? entry : meaning).toLocaleLowerCase();
  const first = said.split(/[;,\n](?![^(]*\))/).map((s) => withoutNumber(s.replace(/\s+/g, ' '))).find(Boolean) ?? '';
  const thing = asName(first);
  return thing && adjective ? `adjective: ${thing}` : thing;
}

const picturesOn = (n: { fields: Record<string, string> }) => parsePictures(n.fields.Icon ?? '').length;

/**
 * The picture each of `queued` takes from `notes` (the collection's, still there), by its id. A word left with no picture
 * isn't changed: it may share its meaning with a thing and not be one ("orange", the color).
 */
export function sharedPictures(queued: readonly QueuedNote[], notes: Iterable<Note>): Map<number, string> {
  // Only a word with one picture takes another: one drawn for each meaning stays as it is.
  const pictured = queued.filter((q) => picturesOn(q) === 1);
  const out = new Map<number, string>();
  if (!pictured.length) return out;
  const pictures = new Map<string, string>();
  for (const n of notes) {
    const count = picturesOn(n);
    if (!count) continue;
    const language = languageOfDeck(n.deck)?.language, meaning = n.fields.Meaning ?? '';
    // With a picture for each numbered meaning, each is the picture of its own meaning's thing.
    const senses = numberedSenses(htmlToText(meaning));
    const meanings = count > 1 && language !== 'en' && senses.length === count ? senses : [meaning];
    const drawings = n.fields.Icon!.split(PICTURE_BREAK);
    meanings.forEach((sense, k) => {
      const thing = thingOf(language, headword(n), sense, isAdjective(n));
      // The first added, so the picture a thing has doesn't change as more cards share it.
      if (thing && !pictures.has(thing)) pictures.set(thing, drawings[k]!.trim());
    });
  }
  for (const q of pictured) {
    const picture = pictures.get(thingOf(q.language, q.spelling || q.entry, q.fields.Meaning ?? q.meaning, isAdjective({ fields: q.fields, tags: [] })));
    if (picture) out.set(q.id, picture);
  }
  return out;
}

/** The queue with those pictures on it; an item with none is the same object. */
export function withPictures(queue: NoteQueue | null, pictures: ReadonlyMap<number, string>): NoteQueue | null {
  if (!queue || !queue.items.some((n) => pictures.has(n.id))) return queue;
  return { ...queue, items: queue.items.map((n) => { const Icon = pictures.get(n.id); return Icon && n.fields.Icon !== Icon ? { ...n, fields: { ...n.fields, Icon } } : n; }) };
}
