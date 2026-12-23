import type { Segment } from '../core/highlight';
import { decodeEntities, htmlToText } from '../core/html';
import { SKILL_TAG, SKILL_UNCHECKED_TAG } from '../core/skillTag';
import type { Note } from '../core/types';
import type { Language } from '../reader/api';
import { parseKeyForms } from '../core/wordGrammar';
import { headword } from '../core/forms';

/**
 * What your words take: a skill card per word whose KeyForms has a `takes` line (einfallen: a dative object), holding a
 * few sentences that use it. Each showing asks one of them in English, to be said in the language, and the one asked
 * longest ago comes next, so the pattern is practiced rather than one sentence learned by heart. The learner rates it.
 *
 * Claude writes the sentences through the MCP (server/mcp/franki_mcp/takes.py, which writes this same note), and the
 * card stays suspended and tagged `SKILL_UNCHECKED_TAG` until the learner has ticked them (TakesCheck.tsx). It isn't a
 * drill step: like a verb card it has no weekly cap, and is released a couple a day (verbCards.ts).
 */

/** A takes card's tag: which note's word it practices (`skill::takes::<note id>`), beside `skill` and its language. */
export const TAKES_CARD_TAG = `${SKILL_TAG}::takes::`;

export interface TakesSentence {
  english: string;
  /** The sentence, with the words that show what the word takes in `<b>`. */
  html: string;
}

/** The sentences on a takes card's Back, one list item each: the English, a line break, the sentence. */
export const takesSentences = (back: string): TakesSentence[] =>
  [...back.matchAll(/<li>([\s\S]*?)<br\s*\/?>([\s\S]*?)<\/li>/g)]
    .map((m) => ({ english: htmlToText(m[1]).trim(), html: m[2].trim() }))
    .filter((s) => s.english && htmlToText(s.html).trim());

/** The Back holding `sentences`, keeping anything after the list. */
export const takesBack = (back: string, sentences: readonly TakesSentence[]): string =>
  back.replace(/<ol>[\s\S]*<\/ol>/, `<ol>${sentences.map((s) => `<li>${escapeText(s.english)}<br>${s.html}</li>`).join('')}</ol>`);

const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A sentence cut into the parts in `<b>` and the rest. */
export function takesSegments(html: string): Segment[] {
  return html.split(/<\/?b>/).map((part, i) => ({ text: decodeEntities(part), marked: i % 2 === 1 })).filter((s) => s.text);
}

/** The word a skill note's tags make it a takes card for, with its language; undefined for any other note. */
export function takesCardOf(tags: readonly string[]): { wordNoteId: string; language: Language } | undefined {
  if (!tags.includes(SKILL_TAG)) return undefined;
  const wordNoteId = tags.find((t) => t.startsWith(TAKES_CARD_TAG))?.slice(TAKES_CARD_TAG.length);
  const language = tags.find((t) => t.startsWith(`${SKILL_TAG}::lang::`))?.slice(`${SKILL_TAG}::lang::`.length) as Language | undefined;
  return wordNoteId && language ? { wordNoteId, language } : undefined;
}

/** A word as a takes card shows it: its entry and what it takes, as the word's note has them now. */
export function takesWord(note: Note | undefined): { entry: string; takes: string } | undefined {
  const takes = note && parseKeyForms(note.fields.KeyForms).takes;
  return note && takes ? { entry: headword(note), takes: takes.value } : undefined;
}

export interface TakesQuestion extends TakesSentence {
  entry: string;
  takes: string;
}

/** The one sentence this showing asks: one not asked lately (`recent`, least recent first), else the one asked longest ago. */
export function takesQuestion(word: { entry: string; takes: string }, sentences: readonly TakesSentence[], recent: readonly string[], random: () => number = Math.random): TakesQuestion | undefined {
  const fresh = sentences.filter((s) => !recent.includes(takesKey(s)));
  const pick = fresh.length ? fresh[Math.floor(random() * fresh.length)]
    : [...sentences].sort((a, b) => recent.lastIndexOf(takesKey(a)) - recent.lastIndexOf(takesKey(b)))[0];
  return pick && { ...word, ...pick };
}

export const takesKey = (s: TakesSentence): string => `takes:${s.english}`;

/** How many words in a deck and the decks under it say what they take and have no takes card: the ones Claude can write sentences for. */
export function takesWordsWithoutCard(notes: readonly Note[], deck: string): number {
  const have = new Set(notes.flatMap((n) => takesCardOf(n.tags)?.wordNoteId ?? []));
  return notes.filter((n) => (n.deck === deck || n.deck.startsWith(`${deck}::`)) && !n.tags.includes(SKILL_TAG) && !have.has(n.id) && takesWord(n)).length;
}

/** The takes cards waiting to be checked in a deck and the decks under it, oldest first, with their sentences. */
export function uncheckedTakes(notes: Iterable<Note>, deck: string): { note: Note; sentences: TakesSentence[] }[] {
  return [...notes]
    .filter((n) => n.tags.includes(SKILL_UNCHECKED_TAG) && !!takesCardOf(n.tags) && (n.deck === deck || n.deck.startsWith(`${deck}::`)))
    .sort((a, b) => Number(a.id) - Number(b.id))
    .map((note) => ({ note, sentences: takesSentences(note.fields.Back ?? '') }));
}
