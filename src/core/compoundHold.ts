import { isOmnilanguage } from './cards';
import { inheritedSetting, isInDeck } from './deckTree';
import { noteLanguage } from './lookalikes';
import { isSettled } from './progress';
import type { Card, DeckSettings, Note } from './types';

/** The tag that marks a note as a compound of other words in its deck (toki pona's "jan pali": jan and pali). */
export const COMPOUND_TAG = 'compound';

const isCompound = (n: Note): boolean => n.tags.some((t) => t.toLowerCase() === COMPOUND_TAG);

/** A word as its parts are looked up: no markup, lowercase, single spaces. */
const wordKey = (text: string): string => text.replace(/<[^>]*>/g, ' ').toLocaleLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim();

const key = (n: Note, text: string): string => `${noteLanguage(n)}\u0000${wordKey(text)}`;

/**
 * Whether a deck has a compound a hold could apply to: a note tagged `compound` with an entry of
 * two or more words. Deck options shows the setting only then.
 */
export function hasCompounds(deck: string, notes: Iterable<Note>): boolean {
  for (const n of notes) {
    if (isOmnilanguage(n) && isCompound(n) && isInDeck(n.deck, deck) && wordKey(n.fields.Entry ?? '').includes(' ')) return true;
  }
  return false;
}

/**
 * A compound word's new cards wait until its parts are known, for a deck that turned this on
 * (`DeckSettings.holdCompounds`). A note tagged `compound` is split at the spaces in its Entry
 * ("jan pali" is jan and pali), and each part is the note in the same language whose Entry is that
 * word. A part is known once its forward card is settled (`isSettled`: a review scheduled a week or
 * more out, the progress gate's own measure), and the compound waits for every part.
 *
 * Like the reverse card hold (reverseHold.ts) it only leaves cards out of the queue, through
 * `queueInput`'s `held`, for the deck list and Review alike: nothing is written and Anki on another
 * device still offers the cards. A part with no note, a part with no forward card to wait for
 * (SuppressFrontCard) and a part whose forward card is suspended never block, so a compound can't
 * wait forever for a word that isn't coming. A compound with a card already started keeps its schedule.
 */
const waitsForParts = (n: Note, settings: Map<string, DeckSettings>): boolean =>
  isOmnilanguage(n) && isCompound(n) && inheritedSetting(n.deck, settings, 'holdCompounds') === true;

/** Whether any note is a compound in a deck holding compounds, so `heldCompoundCards` can hold anything at all. */
export function holdsCompounds(notes: Iterable<Note>, settings: Map<string, DeckSettings>): boolean {
  for (const n of notes) if (waitsForParts(n, settings)) return true;
  return false;
}

export function heldCompoundCards(cards: readonly Card[], notes: readonly Note[], settings: Map<string, DeckSettings>): Set<string> {
  const held = new Set<string>();
  const candidates = notes.filter((n) => waitsForParts(n, settings));
  if (!candidates.length) return held;

  const cardsOf = new Map<string, Card[]>();
  for (const c of cards) (cardsOf.get(c.noteId) ?? cardsOf.set(c.noteId, []).get(c.noteId)!).push(c);

  // Each word's notes, for the parts' lookup.
  const byEntry = new Map<string, Note[]>();
  for (const n of notes) {
    if (!isOmnilanguage(n)) continue;
    const k = key(n, n.fields.Entry ?? '');
    (byEntry.get(k) ?? byEntry.set(k, []).get(k)!).push(n);
  }
  // A word's note is still being learned when it has a forward card to wait for, and it isn't settled.
  const unsettled = (n: Note): boolean | undefined => {
    const forward = (cardsOf.get(n.id) ?? []).find((c) => c.kind === 'forward' && !c.suspended && !c.retired);
    return forward ? !isSettled(forward) : undefined;
  };

  for (const n of candidates) {
    const own = cardsOf.get(n.id) ?? [];
    if (own.some((c) => c.sched.state !== 0)) continue;
    const parts = wordKey(n.fields.Entry ?? '').split(' ');
    if (parts.length < 2) continue;
    const waiting = parts.some((part) => {
      const states = (byEntry.get(key(n, part)) ?? []).filter((p) => p.id !== n.id).map(unsettled).filter((s): s is boolean => s !== undefined);
      return states.length > 0 && states.every(Boolean);
    });
    if (waiting) for (const c of own) if (c.sched.state === 0) held.add(c.id);
  }
  return held;
}

/**
 * How many of a deck's new cards (with its subdecks) wait for a compound's parts (`heldCompoundCards`),
 * and on how many notes: Deck counts says so, since the deck list's new count leaves them out and
 * Anki on another device still offers them.
 */
export function waitingForParts(deck: string, cards: readonly Card[], notes: readonly Note[], settings: Map<string, DeckSettings>): { notes: number; cards: number } {
  const held = heldCompoundCards(cards, notes, settings);
  const deckOf = new Map(notes.map((n) => [n.id, n.deck]));
  const waiting = cards.filter((c) => held.has(c.id) && !c.suspended && isInDeck(deckOf.get(c.noteId) ?? '', deck));
  return { notes: new Set(waiting.map((c) => c.noteId)).size, cards: waiting.length };
}
