// One picture for a thing in every language: a word whose picture had to be drawn takes the one already on a card with the
// same meaning, so a hoodie looks the same on the Spanish card and the Polish one, and it's one the owner has already said is
// right. A word that came with an emoji takes a drawing in color, which is what cards have instead of emoji. Pure, so it's
// tested; it only reads.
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

const kindOf = (icon: string | undefined): 'emoji' | 'lines' | 'color' | undefined => { const p = parsePicture(icon ?? ''); return !p ? undefined : 'emoji' in p ? 'emoji' : 'paths' in p ? 'lines' : 'color'; };

/**
 * The picture each of `queued` takes from `notes` (the collection's, still there), by its id. An emoji is changed only for a
 * drawing in color, since it's the same in every language already. A word left with no picture isn't changed: it may share
 * its meaning with a thing and not be one ("orange", the color).
 */
export function sharedPictures(queued: readonly QueuedNote[], notes: Iterable<Note>): Map<number, string> {
  const pictured = queued.filter((q) => kindOf(q.fields.Icon));
  const out = new Map<number, string>();
  if (!pictured.length) return out;
  const pictures = new Map<string, string>();
  for (const n of notes) {
    const kind = kindOf(n.fields.Icon);
    if (!kind) continue;
    const thing = thingOf(languageOfDeck(n.deck)?.language, headword(n), n.fields.Meaning ?? '');
    // The first added, so the picture a thing has doesn't change as more cards share it, but a drawing in color before any other.
    if (thing && (!pictures.has(thing) || (kind === 'color' && kindOf(pictures.get(thing)) !== 'color'))) pictures.set(thing, n.fields.Icon!);
  }
  for (const q of pictured) {
    const picture = pictures.get(thingOf(q.language, q.spelling || q.entry, q.fields.Meaning ?? q.meaning));
    if (picture && (kindOf(q.fields.Icon) !== 'emoji' || kindOf(picture) === 'color')) out.set(q.id, picture);
  }
  return out;
}

/** The queue with those pictures on it; an item with none is the same object. */
export function withPictures(queue: NoteQueue | null, pictures: ReadonlyMap<number, string>): NoteQueue | null {
  if (!queue || !queue.items.some((n) => pictures.has(n.id))) return queue;
  return { ...queue, items: queue.items.map((n) => { const Icon = pictures.get(n.id); return Icon && n.fields.Icon !== Icon ? { ...n, fields: { ...n.fields, Icon } } : n; }) };
}
