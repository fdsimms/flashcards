import { isOmnilanguage } from './cards';
import { inheritedSetting, isInDeck } from './deckTree';
import { GURU_INTERVAL_DAYS } from './progress';
import type { Card, DeckSettings, Note } from './types';

/**
 * A word's meaning-to-word card waits until the word is recognized, and so does its listening card.
 * Producing a word, or knowing it by ear, is harder than recognizing it written and builds on that,
 * so a new reverse or audio card met the same week as its forward card is mostly failed, and they
 * interfere. A reverse or audio card that is still new is left out of the queue
 * until the note's forward card is a review scheduled `waitDays` or more out, and comes in once it is.
 * Each deck sets that wait for reverse cards and for listening cards on its own (`waitSettings`), and
 * 0 turns the wait off for that kind.
 *
 * Like the lookalike hold (lookalikes.ts) it only leaves cards out of the queue, through
 * `queueInput`'s `held`, for the deck list and Review alike: nothing is written, nothing is
 * rescheduled, and Anki on another device still offers the card. A note with no forward card to
 * wait for (SuppressFrontCard, a WaniKani production note), or whose forward card is suspended, is
 * never held. A card already started keeps its schedule.
 */

/** The waits a deck offers, in days the forward card's next review must be away (0: don't wait). */
export const WAIT_DAY_CHOICES = [0, 1, 3, 7, 14] as const;

/** A reverse card waits for the forward card to be a week out, the progress gate's own line. */
export const DEFAULT_REVERSE_WAIT_DAYS = GURU_INTERVAL_DAYS;

/**
 * A listening card comes in sooner: hearing a word is recognition, which the written word already
 * built, so it needs less behind it than producing the word does.
 */
export const DEFAULT_AUDIO_WAIT_DAYS = 3;

/** The days a deck makes a new reverse card and a new listening card wait, from its own settings or the deck above's. */
export function waitSettings(deck: string, all: Map<string, DeckSettings>): { reverse: number; audio: number } {
  return {
    reverse: inheritedSetting(deck, all, 'reverseWaitDays') ?? DEFAULT_REVERSE_WAIT_DAYS,
    audio: inheritedSetting(deck, all, 'audioWaitDays') ?? DEFAULT_AUDIO_WAIT_DAYS,
  };
}

/** A forward card that has reached `days`: a review (not relearning) scheduled that many days out or more. */
const reached = (card: Card, days: number) => card.sched.state === 2 && card.sched.scheduledDays >= days;

export function heldReverseCards(cards: readonly Card[], notes: Iterable<Note>, settings: Map<string, DeckSettings>): Set<string> {
  const omni = new Map<string, Note>();
  for (const n of notes) if (isOmnilanguage(n)) omni.set(n.id, n);
  const forward = new Map<string, Card[]>();
  for (const c of cards) {
    if (c.kind !== 'forward' || !omni.has(c.noteId) || c.suspended || c.retired) continue;
    (forward.get(c.noteId) ?? forward.set(c.noteId, []).get(c.noteId)!).push(c);
  }
  const held = new Set<string>();
  // Each deck's waits read once: walking a deck's lineage for every card took most of a queue build's time here.
  const waits = new Map<string, { reverse: number; audio: number }>();
  for (const c of cards) {
    if ((c.kind !== 'reverse' && c.kind !== 'audio') || c.sched.state !== 0) continue;
    const note = omni.get(c.noteId);
    const front = forward.get(c.noteId);
    if (!note || !front) continue;
    const wait = waits.get(note.deck) ?? waits.set(note.deck, waitSettings(note.deck, settings)).get(note.deck)!;
    const days = c.kind === 'reverse' ? wait.reverse : wait.audio;
    if (days > 0 && front.some((f) => !reached(f, days))) held.add(c.id);
  }
  return held;
}

/**
 * How many of a deck's new cards (with its subdecks) wait for their word (`heldReverseCards`), and on
 * how many notes: Deck counts says so, since the deck list's new count leaves them out and Anki on
 * another device still offers them.
 */
export function waitingForWord(deck: string, cards: readonly Card[], notes: readonly Note[], settings: Map<string, DeckSettings>): { notes: number; cards: number } {
  const held = heldReverseCards(cards, notes, settings);
  const deckOf = new Map(notes.map((n) => [n.id, n.deck]));
  const waiting = cards.filter((c) => held.has(c.id) && !c.suspended && isInDeck(deckOf.get(c.noteId) ?? '', deck));
  return { notes: new Set(waiting.map((c) => c.noteId)).size, cards: waiting.length };
}
