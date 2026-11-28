import { cardHomeDeck, isInDeck } from './deckTree';
import { isBuried } from './queue';
import type { Card, Note } from './types';

/**
 * A deck's overview (DeckOverview.tsx, and the wide window's deck panel): its description, and the
 * cards Unbury would bring back, as Anki's overview shows them before studying.
 */

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' };

/**
 * A deck's description as plain text. Anki keeps it as HTML (or Markdown, which reads fine as it is):
 * line breaks and block ends become new lines, other tags go, and the common entities are read.
 */
export function deckDescriptionText(description: string | undefined): string {
  if (!description) return '';
  return description
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#?\w+);/g, (m, name: string) => ENTITIES[name.toLowerCase()] ?? (name.startsWith('#') ? String.fromCodePoint(Number(name.slice(1))) || m : m))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * The cards of `deck` and its subdecks that are buried today, which Anki's Unbury on the overview
 * brings back (`unbury_deck`, every buried card the deck search finds): at home in the deck or studied
 * in it (a filtered deck of it). A suspended card stays out of study either way, so it isn't counted.
 */
export function buriedInDeck(deck: string, notes: Note[], cards: Card[], now: Date, dayStartsAtHour: number): Card[] {
  const deckOf = new Map(notes.map((n) => [n.id, n.deck]));
  return cards.filter((c) => !c.retired && !c.suspended && isBuried(c, now, dayStartsAtHour)
    && (isInDeck(cardHomeDeck(c, deckOf.get(c.noteId) ?? ''), deck) || (c.filteredDeck !== undefined && isInDeck(c.filteredDeck, deck))));
}
