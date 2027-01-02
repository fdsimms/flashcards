// Word meanings on a card's example sentence: the sentence split and glossed by Read & Listen's
// server as a text's lines are, so each word can be tapped for the reader's popover. Asked for once
// when a study session starts, for every example sentence in it (one call per language), and kept
// for as long as the app runs. Only reads: nothing here grades or writes a card. Pure, so it's tested;
// ui/useCardGlosses.ts asks the server and ui/CardSentence.tsx draws the words.
import { cardHomeDeck } from '../core/deckTree';
import { examplesOf } from '../core/examples';
import type { Segment } from '../core/highlight';
import { htmlToText } from '../core/html';
import { hasThai } from '../core/script';
import type { Card, Note } from '../core/types';
import type { GlossLanguage, Language, Word } from './api';
import { languageOfDeck } from './practice';

/** At most this many sentences are asked about in one call (the server's MAX_GLOSS_SENTENCES). */
export const MAX_SENTENCES = 1000;

/** A sentence to split and gloss, or (`parts`) a card's headword to split into the words it is made of. */
export type GlossSentence = { text: string; english: string; parts?: true };
export type GlossRequest = { language: GlossLanguage; sentences: GlossSentence[] };

/** How a sentence's words are kept: its language and its text as the card shows it. */
export function glossKey(language: GlossLanguage, text: string): string {
  return `${language}\u0000${text}`;
}

/**
 * How a headword's parts are kept: apart from a sentence of the same text, which is segmented
 * differently (a compound stays whole there, because it is a word).
 */
export function partsKey(language: GlossLanguage, text: string): string {
  return glossKey(language, `\u0001${text}`);
}

/** The languages whose compounds the server splits into parts (`Lexicon.parts`): Thai, written without gaps. */
const PARTS_LANGUAGES: ReadonlySet<GlossLanguage> = new Set<GlossLanguage>(['th']);

/**
 * The headword to ask the parts of, or null: one Thai word long enough to be a compound (the
 * server's `Lexicon.parts` takes four letters or more), never a phrase.
 */
export function partsHeadword(language: GlossLanguage, note: Note): string | null {
  if (!PARTS_LANGUAGES.has(language)) return null;
  const text = htmlToText(note.fields.Entry ?? '');
  return text.length >= 4 && hasThai(text) && !/\s/.test(text) ? text : null;
}

/**
 * The language a card's example sentence is in: the language whose deck holds the card's own deck
 * (its home deck, so a card pulled into a filtered deck still counts), or null. Given the text
 * languages' decks it is a Read & Listen language; given `glossDecks` (Toki Pona's too) it is one
 * a sentence can be glossed in.
 */
export function cardLanguage<L extends string = Language>(card: Card, note: Note, decks: Partial<Record<L, string>>): L | null {
  return languageOfDeck(cardHomeDeck(card, note.deck), decks);
}

/**
 * The example sentences of `cards` to ask about, by language, as the card shows them (the Context
 * field as plain text) with their English (ContextTranslation), once each and in the order the
 * cards come up. `asked` holds the keys already asked about, which are left out.
 */
export function glossRequests(
  cards: Card[], notes: Map<string, Note>, decks: Partial<Record<GlossLanguage, string>>, asked: ReadonlySet<string> = new Set(),
): GlossRequest[] {
  const out = new Map<GlossLanguage, GlossRequest>();
  const seen = new Set(asked);
  for (const card of cards) {
    const note = notes.get(card.noteId);
    if (!note) continue;
    const language = cardLanguage(card, note, decks);
    if (!language) continue;
    // The headword is asked for apart, to be split into its parts; its Meaning tells which sense each part has.
    const headword = partsHeadword(language, note);
    if (headword && !seen.has(partsKey(language, headword))) {
      seen.add(partsKey(language, headword));
      const request = out.get(language) ?? { language, sentences: [] };
      out.set(language, request);
      if (request.sentences.length < MAX_SENTENCES) request.sentences.push({ text: headword, english: htmlToText(note.fields.Meaning ?? ''), parts: true });
    }
    // Each of a note's examples (examples.ts) is a sentence of its own, as its box on the card shows it.
    for (const example of examplesOf(note)) {
      const text = htmlToText(example.context);
      if (!text || seen.has(glossKey(language, text))) continue;
      seen.add(glossKey(language, text));
      const request = out.get(language) ?? { language, sentences: [] };
      out.set(language, request);
      if (request.sentences.length < MAX_SENTENCES) request.sentences.push({ text, english: htmlToText(example.translation) });
    }
  }
  return [...out.values()];
}

/**
 * The server's answer for `request`, by `glossKey`. A sentence whose words don't join back to it
 * exactly is left out, so the card shows it as it was rather than words that don't match it.
 */
export function glossesOf(request: GlossRequest, answer: Word[][]): Map<string, Word[]> {
  const out = new Map<string, Word[]>();
  request.sentences.forEach((s, i) => {
    const words = answer[i];
    if (words?.length && words.map((w) => w.text).join('') === s.text) out.set(s.parts ? partsKey(request.language, s.text) : glossKey(request.language, s.text), words);
  });
  return out;
}

/** The words of a sentence that no deck note has, leaving out names, spaces and punctuation: the ones Add to deck is offered on. */
export function wordsNotInDeck(words: Word[]): string[] {
  return words.filter((w) => w.status !== null && w.status !== 'name' && !w.deck).map((w) => w.text);
}

/** A word to tap, a space or a piece of punctuation, with the parts of it the card highlights. */
export type SentencePiece = { word: Word; parts: Segment[]; tappable: boolean; marked: boolean };

/**
 * `words` with the card's highlight (`segments`, the card's word in bold or found in the
 * sentence) cut into them, so a word holding the highlight draws it as the card does today. With
 * segments that don't spell the same text, nothing is highlighted.
 */
export function sentencePieces(words: Word[], segments: Segment[] | undefined): SentencePiece[] {
  const text = words.map((w) => w.text).join('');
  const marks: [number, number, boolean][] = [];
  if (segments && segments.map((s) => s.text).join('') === text) {
    let at = 0;
    for (const s of segments) {
      if (s.marked) marks.push([at, at + s.text.length, !!s.guess]);
      at += s.text.length;
    }
  }
  let at = 0;
  return words.map((word) => {
    const start = at;
    const end = at + word.text.length;
    at = end;
    const cuts = new Set([start, end]);
    for (const [s, e] of marks) for (const x of [s, e]) if (x > start && x < end) cuts.add(x);
    const edges = [...cuts].sort((a, b) => a - b);
    const parts: Segment[] = [];
    for (let i = 0; i < edges.length - 1; i++) {
      const [s, e] = [edges[i], edges[i + 1]];
      const mark = marks.find(([ms, me]) => s >= ms && e <= me);
      parts.push({ text: word.text.slice(s - start, e - start), marked: !!mark, ...(mark?.[2] ? { guess: true } : {}) });
    }
    return { word, parts, tappable: word.status !== null, marked: parts.some((p) => p.marked) };
  });
}

/**
 * Whether a tick is drawn after each piece: where one word ends and the next begins with nothing
 * between them (Thai and Japanese, written without spaces), so the split shows. The screen leaves
 * out the one at the end of a line.
 */
export function wordBreaks(pieces: SentencePiece[]): boolean[] {
  return pieces.map((p, i) => p.tappable && !!pieces[i + 1]?.tappable);
}

/** The size of a dot, and the room left under the glyphs for a row of them, so they clear Thai's below-the-line vowels. */
export const UNDERLINE_DOT = 2;
export const UNDERLINE_SPACE = 5;

/** The dots of a word's dotted underline: `size` wide, about `pitch` apart, the first at 0 and the last ending at `width`. */
export function dotOffsets(width: number, size = UNDERLINE_DOT, pitch = 5): number[] {
  if (width < size) return [];
  const n = Math.max(1, Math.round((width - size) / pitch) + 1);
  if (n === 1) return [(width - size) / 2];
  const step = (width - size) / (n - 1);
  return Array.from({ length: n }, (_, i) => i * step);
}

/** The most sentences' glosses kept on the phone between launches (useCardGlosses), newest kept. */
export const KEPT_SENTENCES = 3000;

/**
 * The glosses as they're written to the phone: the newest `max` of them (a Map keeps the order
 * they were added), so the file can't grow without end.
 */
export function keptForDisk(kept: ReadonlyMap<string, Word[]>, max = KEPT_SENTENCES): [string, Word[]][] {
  const all = [...kept];
  return all.slice(Math.max(0, all.length - max));
}

/** The file read back, leaving out anything that isn't a sentence's words. */
export function parseKept(raw: unknown): [string, Word[]][] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((e): e is [string, Word[]] => Array.isArray(e) && typeof e[0] === 'string' && Array.isArray(e[1]));
}
