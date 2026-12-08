import { LANGUAGES } from '../reader/languages';
import type { Language } from '../reader/api';
import { WORD_SETS } from '../tools/skillWords';
import { isOmnilanguage, speechLangFor } from './cards';
import { isInDeck } from './deckTree';
import { htmlToText } from './html';
import type { Card, Note } from './types';

/**
 * A word in a series waits for the one before it. Months, the days of the week, the numbers and the
 * ordinals are learned in their own order, so "eighty" doesn't come before "seventy" and "eight
 * hundred" doesn't come before either. Frequency tiers and a deck's own positions put a series in the
 * order of how common each word is, which is no order a person counts in.
 *
 * The series are the ones the skills already list (`WORD_SETS`, src/tools/skillWords.ts), in the
 * order each table gives them, so there is one list of what comes after what. A note matches by its
 * Entry, in its own language.
 *
 * Like the reverse card hold (reverseHold.ts) it only leaves cards out of the queue, through
 * `queueInput`'s `held`, for the deck list and Review alike: nothing is written, nothing is
 * rescheduled, and Anki on another device still offers the cards. Only a word with no card started
 * is held, and only by an earlier word of the same series that is still unstarted in the same
 * top-level deck. A word that isn't in the deck, whose forward card is suspended or retired, or that
 * has no forward card to start (SuppressFrontCard) never blocks, so a series can't wait for a word
 * that isn't coming. Skipping one means suspending it.
 */

/** The set labels each series is read from, in the order its words come. A word keeps its first place. */
const SERIES_LABELS: Record<string, readonly string[]> = {
  months: ['month names'],
  weekdays: ['weekday names'],
  numbers: ['number words', 'eleven and twelve', 'numbers 11 to 19', 'tens', 'eighty', 'hundred', 'hundreds', 'thousand'],
  ordinals: ['day ordinals', 'hour ordinals', 'ordinals of the year', 'tens of the year'],
};

/** The tables list Sunday first (`weekdayOf`); a week is learned from Monday. */
const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];

/** An entry as it's looked up: no markup, no bracketed note, lowercase, single spaces. */
const entryKey = (html: string): string =>
  htmlToText(html).replace(/\s*[(\[].*?[)\]]/g, '').toLocaleLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim();

interface Place { series: string; index: number }

const places = new Map<Language, Map<string, Place>>();

/** Where each word of `language`'s series sits, by entry. Memoized: the tables never change. */
function placesFor(language: Language): Map<string, Place> {
  const known = places.get(language);
  if (known) return known;
  const out = new Map<string, Place>();
  for (const [series, labels] of Object.entries(SERIES_LABELS)) {
    let words = labels.flatMap((label) => WORD_SETS.filter((s) => s.label === label).flatMap((s) => s.words[language] ?? []).map((w) => w.entry));
    if (series === 'weekdays' && words.length === MONDAY_FIRST.length) words = MONDAY_FIRST.map((i) => words[i]);
    let index = 0;
    for (const entry of words) {
      const key = entryKey(entry);
      if (!out.has(key)) out.set(key, { series, index: index++ });
    }
  }
  places.set(language, out);
  return out;
}

/** The language a note's words are in, by the code the series tables use. */
function seriesLanguage(note: Note): Language | undefined {
  const speech = speechLangFor(note);
  return speech ? (Object.keys(LANGUAGES) as Language[]).find((l) => LANGUAGES[l].speech === speech) : undefined;
}

/** A note's place in a series, or undefined when its word is in none. */
function placeOf(note: Note): Place | undefined {
  // Memoized by the note object, never changed in place: every build of the queue asks it of every note.
  if (placeOfNote.has(note)) return placeOfNote.get(note);
  const place = readPlace(note);
  placeOfNote.set(note, place);
  return place;
}
const placeOfNote = new WeakMap<Note, Place | undefined>();

function readPlace(note: Note): Place | undefined {
  if (!isOmnilanguage(note)) return undefined;
  const language = seriesLanguage(note);
  return language ? placesFor(language).get(entryKey(note.fields.Entry ?? '')) : undefined;
}

export function heldSeriesCards(cards: readonly Card[], notes: Iterable<Note>): Set<string> {
  const cardsOf = new Map<string, Card[]>();
  for (const c of cards) (cardsOf.get(c.noteId) ?? cardsOf.set(c.noteId, []).get(c.noteId)!).push(c);

  // A word is waiting its turn when it has a forward card to start and nothing of it has been.
  const waiting = (n: Note): boolean => {
    const own = cardsOf.get(n.id) ?? [];
    return own.some((c) => c.kind === 'forward' && !c.suspended && !c.retired) && own.every((c) => c.sched.state === 0);
  };

  // Each series' unstarted words in one top-level deck and language, with the lowest place among them.
  const groups = new Map<string, { note: Note; index: number }[]>();
  for (const n of notes) {
    const place = placeOf(n);
    if (!place || !waiting(n)) continue;
    const group = `${seriesLanguage(n)}\u0000${n.deck.split('::')[0]}\u0000${place.series}`;
    (groups.get(group) ?? groups.set(group, []).get(group)!).push({ note: n, index: place.index });
  }

  const held = new Set<string>();
  for (const list of groups.values()) {
    const next = Math.min(...list.map((w) => w.index));
    for (const { note, index } of list) {
      if (index === next) continue;
      for (const c of cardsOf.get(note.id) ?? []) if (c.sched.state === 0) held.add(c.id);
    }
  }
  return held;
}

/**
 * How many of a deck's new cards (with its subdecks) wait for an earlier word of their series
 * (`heldSeriesCards`), and on how many notes: Deck counts says so, since the deck list's new count
 * leaves them out and Anki on another device still offers them.
 */
export function waitingForSeries(deck: string, cards: readonly Card[], notes: readonly Note[]): { notes: number; cards: number } {
  const held = heldSeriesCards(cards, notes);
  const deckOf = new Map(notes.map((n) => [n.id, n.deck]));
  const waiting = cards.filter((c) => held.has(c.id) && !c.suspended && isInDeck(deckOf.get(c.noteId) ?? '', deck));
  return { notes: new Set(waiting.map((c) => c.noteId)).size, cards: waiting.length };
}
