// Heard in the wild (docs/read-and-listen/architecture.md, "Heard in the wild"): the words the learner
// started lately that come up in a video or an episode, found on the phone with no request. Pure, so
// it's tested. It reads notes, cards and the review log and writes nothing: hearing a word isn't
// answering it (tests/reader/noGrading.test.ts).
import { textKey } from '../core/cram';
import { lineWordIndex } from '../core/cramLines';
import { headword } from '../core/forms';
import type { Card, Note, ReviewLogEntry } from '../core/types';
import type { Language, TextLine } from './api';

/** A word started lately, as it comes up in the text. */
export interface HeardWord {
  noteId: string;
  /** The note's word, as the deck writes it. */
  text: string;
  /** Where it first comes up: that word's pronunciation and gloss in the text, when it has them. */
  translit: string | null;
  gloss: string | null;
  /** The lines it comes up in, first to last, each once. */
  lines: number[];
  /** When its first card was first answered (ISO). */
  startedAt: string;
}

export interface Heard {
  /** In the order they first come up. */
  words: HeardWord[];
  /** Each place one comes up, as `markKey(line, word)`, for the underline. */
  marked: ReadonlySet<string>;
  /** Each place's note id, by `markKey`, for the word's popup. */
  noteAt: ReadonlyMap<string, string>;
}

export const NO_HEARD: Heard = { words: [], marked: new Set(), noteAt: new Map() };

export const markKey = (line: number, word: number): string => `${line}:${word}`;

/**
 * The notes started lately, with when: each card's first answer (a review in state New) since the log
 * was read from, and only notes none of whose studied cards was started before that, so a reverse card
 * begun this week doesn't make a word learned last year new.
 */
export function startedNotes(cards: readonly Card[], reviews: readonly ReviewLogEntry[]): Map<string, string> {
  const firstAnswer = new Map<string, string>();
  for (const r of reviews) {
    if (r.state !== 0) continue;
    const was = firstAnswer.get(r.cardId);
    if (!was || r.reviewedAt < was) firstAnswer.set(r.cardId, r.reviewedAt);
  }
  const out = new Map<string, string>();
  const older = new Set<string>();
  for (const card of cards) {
    if (card.sched.state === 0) continue;
    const at = firstAnswer.get(card.id);
    if (!at) { older.add(card.noteId); continue; }
    const was = out.get(card.noteId);
    if (!was || at < was) out.set(card.noteId, at);
  }
  for (const id of older) out.delete(id);
  return out;
}

/**
 * The started notes (`startedNotes`) whose word a text's lines use: a word matches a note when the
 * word as written, or its dictionary form, is the note's word or one of the forms it lists, as a
 * lesson's jotted words are matched (cramLines.ts). Names, spaces and punctuation are skipped.
 */
export function heardWords(lines: readonly TextLine[], notes: readonly Note[], started: ReadonlyMap<string, string>, language: Language): Heard {
  const index = lineWordIndex(notes.filter((n) => started.has(n.id)), language);
  if (!index.length) return NO_HEARD;
  const bySpelling = new Map<string, Note>();
  // Longest first in the index; the first note for a spelling wins, as notesForWords' `find` does.
  for (const s of index) if (!bySpelling.has(s.text)) bySpelling.set(s.text, s.note);
  const words = new Map<string, HeardWord>();
  const marked = new Set<string>();
  const noteAt = new Map<string, string>();
  lines.forEach((line, i) => {
    line.words.forEach((word, j) => {
      if (!word.status || word.status === 'name') return;
      const note = bySpelling.get(textKey(word.text)) ?? (word.lemma ? bySpelling.get(textKey(word.lemma)) : undefined);
      if (!note) return;
      const key = markKey(i, j);
      marked.add(key);
      noteAt.set(key, note.id);
      const heard = words.get(note.id);
      if (heard) { if (heard.lines[heard.lines.length - 1] !== i) heard.lines.push(i); return; }
      words.set(note.id, { noteId: note.id, text: headword(note), translit: word.translit ?? null, gloss: word.gloss, lines: [i], startedAt: started.get(note.id) ?? '' });
    });
  });
  return { words: [...words.values()], marked, noteAt };
}

/** The card's heading in Watch: "5 of your new words are in this episode". */
export function heardTitle(count: number, video: boolean): string {
  const what = video ? 'video' : 'episode';
  return count === 1 ? `1 of your new words is in this ${what}` : `${count} of your new words are in this ${what}`;
}

/** The sheet's heading after Finished: "5 of your new words came up". */
export function cameUpTitle(count: number): string {
  return `${count} of your new words came up`;
}

/** The most places a word's popup or the Finished sheet lists ("Heard at 0:38, 0:42 and 9:15"); past it, the rest are counted. */
export const PLACES_SHOWN = 3;

/** The other lines a heard word comes up in than the one tapped, the first few, and how many more. */
export function otherPlaces(word: HeardWord, line: number): { lines: number[]; more: number } {
  const others = word.lines.filter((l) => l !== line);
  return { lines: others.slice(0, PLACES_SHOWN), more: Math.max(0, others.length - PLACES_SHOWN) };
}

/** The words between a popup's listed places: "6:40", "6:40 and 14:02", "6:40, 9:12 and 14:02", or ", " before the last with more to say. */
export function placeJoiner(index: number, shown: number, more: number): string {
  if (index === 0) return '';
  return index === shown - 1 && more === 0 ? ' and ' : ', ';
}

/** What follows the listed places when there are more: " and 2 more times". */
export const morePlaces = (more: number): string => (more ? ` and ${more} more ${more === 1 ? 'time' : 'times'}` : '');

/** A word's places as one line, each by `at` (its line's time): "0:38, 0:42 and 9:15", or "0:38, 0:42, 9:15 and 2 more times". */
export function placesText(lines: readonly number[], at: (line: number) => string): string {
  const shown = lines.slice(0, PLACES_SHOWN);
  const more = lines.length - shown.length;
  return shown.map((l, i) => `${placeJoiner(i, shown.length, more)}${at(l)}`).join('') + morePlaces(more);
}
