import { saidBy, type Speaker } from '../core/speaker';
import type { Language } from '../reader/api';
import { FRENCH_CONTRASTS } from './french/contrasts';
import { GERMAN_CONTRASTS } from './german/contrasts';
import { GREEK_CONTRASTS } from './greek/contrasts';
import { JAPANESE_CONTRASTS } from './japanese/contrasts';
import { POLISH_CONTRASTS } from './polish/contrasts';
import { RUSSIAN_CONTRASTS } from './russian/contrasts';
import { SPANISH_CONTRASTS } from './spanish/contrasts';
import { THAI_CONTRASTS } from './thai/contrasts';
import { knownAmong } from './knownWords';

/**
 * Which word fits: sets of words easily mixed up (จน and จนกว่า, รู้ and รู้จัก), each with
 * hand-written sentences that only one of them fits. A sentence is shown with a gap, the set's words
 * are the choices, and the answer shows the sentence filled in with the rule for the word that fits.
 * Asked in two places: a skill card per set in Review (src/tools/skills.ts, the `contrast` drill
 * group), which waits until the deck knows the set's words, and the Practice tab's Similar words, in
 * its In a sentence mode (src/ui/tools/SentenceMode.tsx), which offers a set once its words are studied. Both also have the set's
 * meanings to sort (contrastSort.ts). Like every tool it
 * never grades a card: in Review the learner's tap on a rating does. Pure.
 *
 * The sets are written by hand per language (thai/contrasts.ts), so a sentence can be checked by a
 * person before it ships; tests/tools/contrasts.test.ts holds the rules each sentence must keep.
 *
 * Writing a sentence (a test can't check this part): the gap alone must decide the answer, and the English line
 * is never what rules the other choices out, because the learner is asked before it shows. For each sentence, put
 * every other choice in the gap and read it as a native speaker would. If that also makes a sentence, with a
 * different meaning (por or para el parque, for Madrid or through it, for a person or on their behalf), rewrite
 * the sentence until it doesn't. A passive "by X" and a "for a person" are the usual offenders: pick a verb or a
 * noun that rules the second reading out, and keep the answers of a set spread across its words.
 */

/** The gap in a sentence's tokens. */
export const GAP = '_';
/** Whether a token is the gap, punctuation after it included. */
export const isGap = (token: string): boolean => token.startsWith(GAP);

/** A space as the language writes it between clauses (Thai has no spaces between words, only between phrases). */
export const SPACE = '/';
/** What the gap shows as on the card. */
export const GAP_SHOWN = '＿＿＿';

export interface ContrastWord {
  /** As the deck writes it (its Entry). */
  word: string;
  /** Romanized, for a language not written in Latin letters. */
  roman?: string;
  /** When this word is the one: a line in plain English, shown once a sentence it fits is answered. */
  rule: string;
  /** An English name for a choice rather than a word of the language ("preterite", "perfective"): read out in English, and never waited for in the deck. */
  label?: true;
}

export interface ContrastSentence {
  /**
   * The sentence's words in order, `GAP` where the answer goes (punctuation right after it stays on the
   * token: `_,`) and `SPACE` where the language puts a space.
   */
  tokens: readonly string[];
  /** Which of the set's words fits the gap. */
  answer: number;
  /** The answer as this sentence writes it, where that isn't the word itself (gefragt for fragen, zum for zu). */
  form?: string;
  english: string;
  /** The whole sentence romanized, the answer in place, for a language not written in Latin letters. */
  roman?: string;
  /**
   * Who says it, where the learner says it about themselves and its words change with the speaker (Polish
   * zrobiłem or zrobiłam): asked only of a learner who chose these forms (Speaking about yourself,
   * src/core/speaker.ts), and of nobody until they choose. The other speaker's version is its own sentence,
   * after the set's others, so a kept question's index still names the same sentence.
   */
  speaker?: Speaker;
}

export interface ContrastSet {
  /** Stable across versions: it's written into the skill card's tags (`skill::drill::contrast-<id>`). Starts with the language code. */
  id: string;
  words: readonly ContrastWord[];
  sentences: readonly ContrastSentence[];
  /**
   * The deck's words the set waits for, where they aren't its words: none for a set of particles or endings, which a
   * deck rarely has a note for and every learner meets in their first sentences. Its words when left out.
   */
  needs?: readonly string[];
  /**
   * The grammar point whose lesson explains the choice (`el.aspect` for one action or ongoing), where one does: the set's card
   * waits until that lesson has been answered (`lessonBefore`, skills.ts) and comes right after it (`drillRank`).
   */
  lesson?: string;
  /** The words are verbs in their dictionary form (ser, fragen) and the gap takes the sentence's own form of one (es, fragt): the card says so above the choices. */
  verbs?: true;
}

/** How a set's skill step id starts (`contrast-th-jon`), in src/tools/skills.ts. */
export const CONTRAST_STEP_PREFIX = 'contrast-';

/** Each language's sets. A language with none has no Which word fits cards, and Similar words' In a sentence and Sort meanings are off in it. */
export const CONTRAST_SETS: Partial<Record<Language, readonly ContrastSet[]>> = {
  th: THAI_CONTRASTS, de: GERMAN_CONTRASTS, fr: FRENCH_CONTRASTS, el: GREEK_CONTRASTS, pl: POLISH_CONTRASTS, ru: RUSSIAN_CONTRASTS, es: SPANISH_CONTRASTS, ja: JAPANESE_CONTRASTS,
};

export const contrastSetsFor = (language: Language): readonly ContrastSet[] => CONTRAST_SETS[language] ?? [];

/** Every set by its id: looked up for each question drawn, checked and shown. */
const SET_BY_ID = new Map((Object.entries(CONTRAST_SETS) as [Language, readonly ContrastSet[]][])
  .flatMap(([language, sets]) => sets.map((set) => [set.id, { set, language }] as const)));

/** A set by its id, and its language. */
export const contrastSet = (id: string): { set: ContrastSet; language: Language } | undefined => SET_BY_ID.get(id);

/** A set's name: its words, "จน / จนกว่า". */
export const contrastTitle = (set: ContrastSet): string => set.words.map((w) => w.word).join(' / ');

/**
 * What the chip over a set's question says. A set of real words is "Which word fits"; a set whose choices are English names
 * (preterite or imperfect) isn't choosing a word, so the chip names the choice instead.
 */
export function contrastChip(setId: string): string {
  const found = contrastSet(setId);
  if (!found || !found.set.words.some((w) => w.label)) return 'Which word fits';
  const names = found.set.words.map((w) => w.word);
  return `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`.replace(/^./, (ch) => ch.toUpperCase());
}

/** Languages written without spaces between words, whose tokens are joined with nothing. */
const UNSPACED: readonly Language[] = ['th', 'ja'];

/** A sentence as it is shown: the text either side of the gap, the whole of it filled in, and its romanization and English. */
export interface ShownSentence {
  before: string;
  after: string;
  /** The word that fits. */
  answer: ContrastWord;
  /** It as the sentence writes it in the gap. */
  fill: string;
  /** The sentence with the answer in the gap. */
  filled: string;
  roman?: string;
  english: string;
}

export function showSentence(set: ContrastSet, index: number, language: Language): ShownSentence | undefined {
  const s = set.sentences[index];
  if (!s) return undefined;
  const glue = UNSPACED.includes(language) ? '' : ' ';
  const join = (tokens: readonly string[]) => tokens.reduce((out, t) => (t === SPACE ? `${out} ` : out && !out.endsWith(' ') ? `${out}${glue}${t}` : `${out}${t}`), '');
  const at = s.tokens.findIndex(isGap);
  const answer = set.words[s.answer];
  const fill = s.form ?? answer.word;
  // Punctuation written onto the gap (`_,`) follows the answer directly.
  const stuck = s.tokens[at].slice(GAP.length);
  const before = join(s.tokens.slice(0, at));
  const rest = join(s.tokens.slice(at + 1));
  // The gap joins its neighbours as a word would: with the language's glue, or the space a SPACE token gave.
  const filled = join(s.tokens.map((t, i) => (i === at ? fill + stuck : t)));
  const sep = (side: string, end: 'start' | 'end') => (!side ? '' : end === 'end' ? (side.endsWith(' ') ? '' : glue) : (side.startsWith(' ') ? '' : glue));
  return { before: before + sep(before, 'end'), after: stuck + sep(rest, 'start') + rest, answer, fill, filled, roman: s.roman, english: s.english };
}

/** A sentence of a set, as a Practice question or a drill's. */
export interface ContrastQuestion {
  setId: string;
  index: number;
  /** A set made for this question alone (aspectExamples.ts: a sentence of the learner's own), which `contrastSet` can't find by id. */
  set?: ContrastSet;
}

/** A question's set and its language: its own set where it carries one, else the hand-written set it names. */
export function contrastOf(q: ContrastQuestion): { set: ContrastSet; language: Language } | undefined {
  return q.set ? { set: q.set, language: q.set.id.split('-')[0] as Language } : contrastSet(q.setId);
}

/** A question's key, so the same one isn't asked twice in a row (and for drillSeen's recent list). */
export const contrastKey = (q: ContrastQuestion): string => `${q.setId}:${q.index}`;

/** The deck's words a set waits for (`ContrastSet.needs`), the skill card and Practice alike. */
export const waitsFor = (set: ContrastSet): readonly string[] => set.needs ?? set.words.map((w) => w.word);

/** The words of `set` that `headwords` lack. */
export function missingWords(set: ContrastSet, headwords: Iterable<string>): string[] {
  // Matched as the skill card's words are (`knownAmong`), so Practice offers the set the card already drills ("fragen nach" has "fragen").
  const words = waitsFor(set);
  const known = knownAmong(words, [...headwords]);
  return words.filter((_, i) => !known[i]);
}

/** The sets whose every word is among `headwords` (the words studied): the only ones worth asking, since telling apart a word not yet learned tests nothing. */
export function setsKnown(sets: readonly ContrastSet[], headwords: Iterable<string>): ContrastSet[] {
  const have = [...headwords];
  return sets.filter((s) => missingWords(s, have).length === 0);
}

/**
 * Whether a set is among those `only` picks: all of them when it's undefined, else the set of that id, or every set made
 * under it (`ru-aspect-own` picks each sentence of the learner's own, `ru-aspect-own:<note id>:<line>`, aspectExamples.ts).
 */
export const inScope = (id: string, only: string | undefined): boolean => !only || id === only || id.startsWith(`${only}:`);

/**
 * The next question from `sets` (only the one with id `only`, or those under it, when given): a sentence not among the
 * `recent` keys while the sets have others, never the last one asked. Undefined when there are no sentences.
 */
export function nextContrast(sets: readonly ContrastSet[], only: string | undefined, recent: readonly string[], speaker: Speaker | null, random: () => number = Math.random): ContrastQuestion | undefined {
  const all = sets.filter((s) => inScope(s.id, only)).flatMap((s) => s.sentences.flatMap((sentence, index) => (saidBy(sentence, speaker) ? [{ setId: s.id, index }] : [])));
  if (!all.length) return undefined;
  const last = recent[recent.length - 1];
  // The recent ones held back, keeping at least one question to ask; the very last is held back whenever there's another.
  const window = new Set(recent.slice(-Math.max(0, all.length - 1)));
  const fresh = all.filter((q) => !window.has(contrastKey(q)));
  const pool = fresh.length ? fresh : all.filter((q) => all.length === 1 || contrastKey(q) !== last);
  return pool[Math.floor(random() * pool.length)];
}

/** A random sentence of `set` that `speaker` says (`ContrastSentence.speaker`), other than `previous` (an index) where it has another. */
export function drawSentence(set: ContrastSet, previous: number | undefined, speaker: Speaker | null, random: () => number = Math.random): number {
  const said = set.sentences.flatMap((s, i) => (saidBy(s, speaker) ? [i] : []));
  const pool = said.length > 1 ? said.filter((i) => i !== previous) : said;
  return pool.length ? pool[Math.floor(random() * pool.length)] : 0;
}
