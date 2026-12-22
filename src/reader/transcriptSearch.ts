// Search the transcript (Watch): which lines hold what was typed, and where in them, so the screen can
// highlight it. A line matches in its words, in its English, or in how its words are romanized (Thai,
// Japanese, Russian and Greek): the note's or text's own romanization where a word has one, else, for
// Thai, one worked out from its IPA (most words outside the deck have only that). Pure, so it's tested.
import { toHiragana, toKana } from '../core/kana';
import type { Word } from './api';

export type SearchLine = { words: readonly (Pick<Word, 'text'> & Partial<Pick<Word, 'translit' | 'ipa'>>)[]; english?: string };

export interface LineMatch {
  /** The line's place in the whole text. */
  line: number;
  /** The words to highlight, by their place in the line. */
  words: ReadonlySet<number>;
  /** The stretches of the English to highlight, as [start, end) in `line.english`, in order. */
  english: [number, number][];
}

/** Folded text to search in, with where each of its characters came from. */
interface Haystack { text: string; from: number[]; starts: Set<number> }

const empty = (): Haystack => ({ text: '', from: [], starts: new Set() });

function add(into: Haystack, piece: string, from: number) {
  for (const ch of piece) {
    into.text += ch;
    for (let i = 0; i < ch.length; i += 1) into.from.push(from);
  }
}

const fold = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, '');

/** Every non-overlapping place `wanted` is found, as [first, last] places in the source. */
function find(hay: Haystack, wanted: string, atStartOnly = false): [number, number][] {
  const found: [number, number][] = [];
  if (!wanted) return found;
  for (let at = hay.text.indexOf(wanted); at >= 0;) {
    const ok = !atStartOnly || hay.starts.has(at);
    if (ok) found.push([hay.from[at]!, hay.from[at + wanted.length - 1]!]);
    at = hay.text.indexOf(wanted, at + (ok ? wanted.length : 1));
  }
  return found;
}

/**
 * One syllable of a romanization as it's compared: no tone marks, no vowel length (wing finds wîng,
 * ma finds mǎa), and the spellings people swap folded together (bp and p, dt and t, ə, oe and e).
 */
const romanSyllable = (s: string): string =>
  s.toLowerCase().replace(/ə/g, 'e').normalize('NFD').replace(/[^a-z]/g, '')
    .replace(/bp/g, 'p').replace(/dt/g, 't').replace(/oe/g, 'e').replace(/([aeiou])\1+/g, '$1');

const romanSyllables = (s: string): string[] => s.split(/[\s\-+.·]+/u).map(romanSyllable).filter(Boolean);

const IPA_ONSETS: Record<string, string> = { 'tɕʰ': 'ch', 'tɕ': 'j', 'pʰ': 'ph', 'tʰ': 'th', 'kʰ': 'kh', p: 'bp', t: 'dt', k: 'g', ŋ: 'ng', j: 'y', ʔ: '' };
const IPA_VOWELS: Record<string, string> = { ɛ: 'ae', ɔ: 'aw', ɯ: 'ue', ɤ: 'ə' };

/** Thai IPA (/ʔaː˧.haːn˩˩˦/) in the deck's romanization letters, without tones or vowel length, which a search ignores (a-han). */
export function thaiRomanFromIpa(ipa: string): string {
  // Tie bars, the unreleased and non-syllabic marks, tone letters and slashes all go.
  const plain = ipa.normalize('NFD').replace(/[\p{M}˥˦˧˨˩ː/[\]]/gu, '');
  return plain.split(/[.\s]+/u).filter(Boolean).map((syllable) => {
    const parts = /^([^aeiouɛɔɯɤə]*)([aeiouɛɔɯɤə]*)(.*)$/u.exec(syllable);
    if (!parts) return syllable;
    const [, onset = '', vowel = '', coda = ''] = parts;
    const start = onset.replace(/tɕʰ|tɕ|pʰ|tʰ|kʰ|[ptkŋjʔ]/gu, (c) => IPA_ONSETS[c] ?? c);
    const middle = Array.from(vowel, (c) => IPA_VOWELS[c] ?? c).join('');
    // A final ย is written i, and a final ว o after a and ae, u after i.
    const end = coda === 'j' ? 'i' : coda === 'w' ? (middle.startsWith('i') && !middle.startsWith('ia') ? 'u' : 'o') : coda === 'ʔ' ? '' : coda === 'ŋ' ? 'ng' : coda;
    return start + middle + end;
  }).join('-');
}

/** A line's words as romanized syllables; a word with none breaks the run, so nothing matches across it. */
function romanHaystack(line: SearchLine, language: string): Haystack {
  const hay = empty();
  line.words.forEach((w, i) => {
    const syllables = romanSyllables(w.translit || (language === 'th' && w.ipa ? thaiRomanFromIpa(w.ipa) : ''));
    for (const s of syllables) {
      hay.starts.add(hay.text.length);
      add(hay, s, i);
    }
    // Spaces and punctuation are passed over; a word nothing is known about is not.
    if (!syllables.length && /[\p{L}\p{N}]/u.test(w.text)) add(hay, '|', i);
  });
  return hay;
}

/** A line's readings in hiragana, for a search typed in romaji. */
function kanaHaystack(line: SearchLine): Haystack {
  const hay = empty();
  line.words.forEach((w, i) => add(hay, toHiragana(fold(w.translit || w.text)), i));
  return hay;
}

/** The languages whose romanization is searched as it's written; Japanese's is kana, so romaji is turned into it. */
export const ROMANIZED: readonly string[] = ['th', 'ru', 'el'];

/** What was typed, as a romanization to look for; '' when it isn't one. */
function romanQuery(query: string, language: string): string {
  const typed = query.trim();
  if (!/^[\p{Script=Latin}\p{M}ə\s'\-]+$/u.test(typed)) return '';
  if (ROMANIZED.includes(language)) return romanSyllables(typed).join('');
  if (language !== 'ja') return '';
  // A syllable still being typed ("tabem") is left off until it's whole.
  return toKana(typed.toLowerCase().replace(/\s+/g, ''), true).replace(/[a-z']+$/, '').replace(/[a-z]/g, '|');
}

function englishRanges(english: string, wanted: string): [number, number][] {
  const hay = empty();
  let at = 0;
  for (const ch of english) {
    add(hay, fold(ch), at);
    at += ch.length;
  }
  return find(hay, wanted).map(([a, b]) => [a, b + String.fromCodePoint(english.codePointAt(b)!).length]);
}

/**
 * The lines holding `query`, in order, with what to highlight in each. Case, accents' composition and
 * every space are ignored: Thai has no spaces between words, and a subtitle line's spaces fall where
 * the speaker paused, so a search typed without them must still find the line. A romanized match
 * starts at the start of a syllable. An empty query matches nothing, so the caller shows every line.
 */
export function searchTranscript(lines: readonly SearchLine[], query: string, language: string): LineMatch[] {
  const wanted = fold(query);
  if (!wanted) return [];
  const roman = romanQuery(query, language);
  const found: LineMatch[] = [];
  lines.forEach((l, line) => {
    const script = empty();
    l.words.forEach((w, i) => add(script, fold(w.text), i));
    const ranges = find(script, wanted);
    if (roman) ranges.push(...(language === 'ja' ? find(kanaHaystack(l), roman) : find(romanHaystack(l, language), roman, true)));
    const words = new Set<number>();
    for (const [from, to] of ranges) {
      for (let i = from; i <= to; i += 1) if (/[\p{L}\p{N}]/u.test(l.words[i]!.text)) words.add(i);
    }
    const english = l.english ? englishRanges(l.english, wanted) : [];
    if (ranges.length || english.length) found.push({ line, words, english });
  });
  return found;
}

/** `text` cut into pieces at `ranges`, each saying whether it's highlighted. */
export function markedPieces(text: string, ranges: readonly (readonly [number, number])[]): { text: string; found: boolean }[] {
  const pieces: { text: string; found: boolean }[] = [];
  let at = 0;
  for (const [from, to] of ranges) {
    if (from > at) pieces.push({ text: text.slice(at, from), found: false });
    pieces.push({ text: text.slice(from, to), found: true });
    at = to;
  }
  if (at < text.length) pieces.push({ text: text.slice(at), found: false });
  return pieces;
}
