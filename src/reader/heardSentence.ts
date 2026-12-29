// A listening card that plays a sentence: once its word is well known by ear, the card plays one of the
// note's own example sentences instead of the word alone, since a word is easier to catch by itself than
// inside what somebody says. A card whose word sounds like another (core/soundAlikes.ts) plays a sentence
// from the start, since the word alone can't say which is meant: its word plays first, so the learner knows
// which one is asked about, and the sentence after it says which of the two it is. Which card does, which sentence, and how the card then looks are decided
// here; ui/useHeardSentence.ts asks for each card and records the sentences. Pure, so it's tested.
// It only chooses what is played: the learner rates the word, and only their tap reaches the scheduler.
import { inheritedSetting } from '../core/deckTree';
import { examplesOf, fieldLines } from '../core/examples';
import { fieldSegments, type Segment } from '../core/highlight';
import { htmlToText } from '../core/html';
import { sentenceVoice } from '../core/recording';
import type { Card, DeckSettings, Note, RenderedCard } from '../core/types';
import type { Word } from './api';

/** How far out a listening card's next review is before it plays a sentence: Anki's own line for a mature card. */
export const SENTENCE_FROM_DAYS = 21;

/** Whether a deck's listening cards may play a sentence: its own setting, else the deck above's, else yes. */
export function sentencesOn(deck: string, all: Map<string, DeckSettings>): boolean {
  return inheritedSetting(deck, all, 'sentenceListening') ?? true;
}

/**
 * Whether the card's word is known well enough by ear. The card's own interval says so, never the
 * written card's: a word can be read long before it's caught. A miss puts the card back in
 * relearning at a short interval, so it plays the word again until it is this far out once more.
 */
export function readyForSentence(card: Pick<Card, 'kind' | 'sched'>): boolean {
  return card.kind === 'audio' && card.sched.state === 2 && card.sched.scheduledDays >= SENTENCE_FROM_DAYS;
}

/** Whether the card may play a sentence: known well enough by ear, or a word that can't be told from another by itself. */
export function mayPlaySentence(card: Pick<Card, 'kind' | 'sched'>, soundsLikeAnother: boolean): boolean {
  return readyForSentence(card) || (soundsLikeAnother && card.kind === 'audio');
}

/** A sentence a listening card can play, as plain text. */
export interface HeardSentence {
  text: string;
  segments: Segment[];
  romanized: string;
  translation: string;
  /** The whole of an example, so its box further down the answer would only repeat it. */
  whole: boolean;
  /** Played after the word, not in its place: the card asks about the word as ever. */
  wordFirst?: true;
}

/** `words` cut at its line breaks: a field can hold a sentence per line (one for each of the word's senses). */
function wordLines(words: Word[]): Word[][] {
  const lines: Word[][] = [[]];
  for (const w of words) {
    if (w.status === null && w.text.includes('\n')) lines.push([]);
    else if (w.text.trim() || lines[lines.length - 1].length) lines[lines.length - 1].push(w);
  }
  return lines;
}

const joined = (words: Word[]) => words.map((w) => w.text).join('').trim();

/**
 * Whether `words` is a sentence the learner can be asked to follow: it has words besides the card's
 * own, and every one of them is known (a name, a space and punctuation don't count). One unknown word
 * would make the card a test of that word instead.
 */
function followable(words: Word[], segments: Segment[]): boolean {
  const marks: [number, number][] = [];
  let at = 0;
  for (const s of segments) {
    if (s.marked) marks.push([at, at + s.text.length]);
    at += s.text.length;
  }
  if (!marks.length) return false;
  let others = 0;
  at = 0;
  for (const w of words) {
    const from = at;
    at += w.text.length;
    if (w.status === null || w.status === 'name') continue;
    if (marks.some(([s, e]) => from < e && at > s)) continue;
    if (w.status !== 'known') return false;
    others++;
  }
  return others > 0;
}

/**
 * The note's sentences a listening card can play, in the note's order. `wordsOf` gives an example's
 * words as Read & Listen's server split them (by the example's plain text), or undefined where it
 * hasn't: without them there is no telling whether the rest of the sentence is known. A sentence with
 * no translation is left out, since the answer has to say what it meant. `afterWord` is for a sentence
 * that follows its word: any sentence with the word in it does, whatever else the learner knows.
 */
export function heardSentences(note: Note, wordsOf: (text: string) => Word[] | undefined, afterWord = false): HeardSentence[] {
  const entry = htmlToText(note.fields.Entry ?? '');
  return examplesOf(note).flatMap((ex): HeardSentence[] => {
    const words = afterWord ? [] : wordsOf(htmlToText(ex.context));
    if (!words) return [];
    const lines = fieldLines(ex.context).filter((l) => htmlToText(l));
    const split = wordLines(words).filter((l) => joined(l));
    const translations = fieldLines(ex.translation).filter((l) => htmlToText(l));
    // Lines that don't pair up with their translations can't be told apart, so none is played.
    if ((!afterWord && lines.length !== split.length) || lines.length !== translations.length) return [];
    const romanized = fieldLines(ex.romanized).filter((l) => htmlToText(l));
    return lines.flatMap((line, i): HeardSentence[] => {
      const segments = fieldSegments(line, entry);
      const text = segments.map((s) => s.text).join('');
      // The words have to spell the line exactly, or the word marked in it would be another one.
      const usable = afterWord
        ? segments.some((s) => s.marked) && segments.some((s) => !s.marked && /\p{L}/u.test(s.text))
        : joined(split[i]) === text && followable(split[i], segments);
      if (!usable) return [];
      return [{
        text, segments, romanized: romanized.length === lines.length ? htmlToText(romanized[i]) : '',
        translation: htmlToText(translations[i]), whole: lines.length === 1,
        ...(afterWord ? { wordFirst: true as const } : {}),
      }];
    });
  });
}

/**
 * The sentence `card` plays now, or null to play its word as before. A note with several takes them
 * in turn, one a review, so one sentence isn't learned by heart in place of the word.
 */
export function sentenceFor(card: Card, note: Note, settings: Map<string, DeckSettings>, wordsOf: (text: string) => Word[] | undefined, soundsLikeAnother: boolean): HeardSentence | null {
  if (!mayPlaySentence(card, soundsLikeAnother) || !sentenceVoice(note) || !sentencesOn(note.deck, settings)) return null;
  const all = heardSentences(note, wordsOf, soundsLikeAnother);
  return all.length ? all[card.sched.reps % all.length] : null;
}

/** What the front of a card that plays a sentence asks. */
export const SENTENCE_PROMPT = 'What does the sentence mean?';
/** Under it: the word being reviewed isn't named until the answer, since its name would give it away. */
export const SENTENCE_PROMPT_NOTE = "You'll rate one word in it. The answer shows which.";

/** The answer's line saying what the rating is about: the card is still the word's. */
export function rateLine(entry: string): string {
  return `Rate how well you caught ${entry}.`;
}

/**
 * A listening card drawn to play `heard`. The front asks for the sentence's meaning and never shows
 * its text. The answer opens with the sentence, its word marked, and what it means, then the card's
 * own answer with the line saying what to rate after the word's meaning. The example's own box goes
 * when it would only say the same sentence again. A sentence that follows its word leaves the front as it
 * was and needs no line about what to rate.
 */
export function withHeardSentence(card: RenderedCard, heard: HeardSentence, entry: string): RenderedCard {
  type Blocks = RenderedCard['back']['blocks'];
  const tones = !!card.speechLang?.startsWith('th');
  const opening: Blocks = [
    { text: heard.text, role: 'heard', segments: heard.segments },
    { text: heard.translation, role: 'heardMeaning' },
    ...(heard.romanized ? [{ text: heard.romanized, role: 'heardRomanized' as const, tapLabel: 'Show romanization', tones }] : []),
  ];
  const blocks = heard.whole ? withoutExample(card.back.blocks, heard.text) : card.back.blocks;
  // After the meaning, and the Sense line that belongs to it.
  const meaning = blocks.findIndex((b) => b.role === 'gloss');
  const after = meaning < 0 ? 1 : blocks[meaning + 1]?.role === 'sense' ? meaning + 2 : meaning + 1;
  return {
    ...card,
    sentence: heard.text,
    ...(heard.wordFirst ? { wordFirst: true as const } : {}),
    front: heard.wordFirst ? card.front : { ...card.front, blocks: [...card.front.blocks, { text: SENTENCE_PROMPT, role: 'ask', askOnly: true }, { text: SENTENCE_PROMPT_NOTE, role: 'rate', askOnly: true }] },
    back: { ...card.back, blocks: [...opening, ...blocks.slice(0, after), ...(heard.wordFirst ? [] : [{ text: rateLine(entry), role: 'rate' as const }]), ...blocks.slice(after)] },
  };
}

/** `blocks` without the example whose sentence is `text`: its line and the hidden lines that go with it. */
function withoutExample(blocks: RenderedCard['back']['blocks'], text: string): RenderedCard['back']['blocks'] {
  const at = blocks.findIndex((b) => b.role === 'example' && b.source === undefined && b.text === text);
  if (at < 0) return blocks;
  let end = at + 1;
  while (blocks[end]?.role === 'exampleRomanized' || blocks[end]?.role === 'exampleTranslation') end++;
  // The word-for-word reading is only in the example's box, so a note that has one keeps the box.
  if (blocks.slice(at, end).some((b) => b.literal)) return blocks;
  return [...blocks.slice(0, at), ...blocks.slice(end)];
}
