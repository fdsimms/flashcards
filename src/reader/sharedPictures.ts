// One picture for a thing in every language: a word whose picture had to be drawn takes the one already on a card with the
// same meaning, so a hoodie looks the same on the Spanish card and the Polish one, and it's one the owner has already said is
// right. Pure, so it's tested; it only reads.
import { headword } from '../core/forms';
import { htmlToText } from '../core/html';
import { parsePicture } from '../core/noteIcon';
import { withoutNumber } from '../core/senseMarks';
import type { Note } from '../core/types';
import { languageOfDeck } from '../tools/skills';
import type { NoteQueue, QueuedNote } from './api';
import { asName } from './picture/things';

/**
 * What a card stands for, to find another for the same thing: the first meaning it lists, with its bracket, so "glass
 * (material)" isn't the glass on a table. An English deck's word is the name itself.
 */
function thingOf(language: string | undefined, entry: string, meaning: string): string {
  const said = htmlToText(language === 'en' ? entry : meaning).toLocaleLowerCase();
  const first = said.split(/[;,\n](?![^(]*\))/).map((s) => withoutNumber(s.replace(/\s+/g, ' '))).find(Boolean) ?? '';
  return asName(first);
}

const isDrawing = (icon: string | undefined): boolean => { const p = parsePicture(icon ?? ''); return !!p && 'paths' in p; };

/**
 * The picture each of `queued` takes from `notes` (the collection's, still there), by its id. Only one that was drawn is
 * changed: an emoji is the same in every language already, and a word left with no picture may share its meaning with a
 * thing and not be one ("orange", the color).
 */
export function sharedPictures(queued: readonly QueuedNote[], notes: Iterable<Note>): Map<number, string> {
  const drawn = queued.filter((q) => isDrawing(q.fields.Icon));
  const out = new Map<number, string>();
  if (!drawn.length) return out;
  const pictures = new Map<string, string>();
  for (const n of notes) {
    if (!n.fields.Icon || !parsePicture(n.fields.Icon)) continue;
    const thing = thingOf(languageOfDeck(n.deck)?.language, headword(n), n.fields.Meaning ?? '');
    // The first added, so the picture a thing has doesn't change as more cards share it.
    if (thing && !pictures.has(thing)) pictures.set(thing, n.fields.Icon);
  }
  for (const q of drawn) {
    const picture = pictures.get(thingOf(q.language, q.spelling || q.entry, q.fields.Meaning ?? q.meaning));
    if (picture) out.set(q.id, picture);
  }
  return out;
}

/** The queue with those pictures on it; an item with none is the same object. */
export function withPictures(queue: NoteQueue | null, pictures: ReadonlyMap<number, string>): NoteQueue | null {
  if (!queue || !queue.items.some((n) => pictures.has(n.id))) return queue;
  return { ...queue, items: queue.items.map((n) => { const Icon = pictures.get(n.id); return Icon && n.fields.Icon !== Icon ? { ...n, fields: { ...n.fields, Icon } } : n; }) };
}
