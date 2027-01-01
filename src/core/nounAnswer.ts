import { formsOf } from './forms';
import { genderArticle, genderOf, leadingArticle, withArticle, type Gender } from './gender';
import { htmlToText } from './html';
import { compareTyped, compareTypedAnswer } from './typedCompare';
import { isNoForm, parseKeyForms } from './wordGrammar';
import type { Note } from './types';

/**
 * What a noun's meaning → word card asks beyond the word: the one fact about a noun that can't be
 * worked out and is learned noun by noun, given with the word the way a dictionary lists it
 * (der Tisch, die Tische; ten dom, domu, domów; un arbre; หมา, ตัว). A line on the front says what to
 * give (`cue`), the answer shows it on the word's own line (`extras`), and Type it checks each part
 * on its own (`checkNounTyped`), so a word recalled with a missed plural outlines Hard, not Again.
 *
 * Fixed per language, so the learner never has to know the answer to know what's asked:
 * - German: the article and the plural. Spanish, Greek: the article. French: un or une, which never
 *   elide, so a vowel doesn't hide the gender (des for a noun with only a plural).
 * - Norwegian: the article, the definite form and the plural (en bil, bilen, biler). A feminine's
 *   definite is taken in either spelling (boka, boken), as its article is (ei, en).
 * - Polish: the genitive and the genitive plural, always. Russian: the genitive. Their ten/ta/to and
 *   этот stay as the card already shows them, never asked (the owner's choice, 2 December 2026).
 * - Thai: the classifier, counted with two (โต๊ะสองตัว), so the answer rehearses noun + number + classifier.
 *   Two, never one: one flips the order (โต๊ะตัวหนึ่ง) and has its own forms (เอ็ด).
 *
 * Read from the note as it is (Gender, Plural, KeyForms, Forms, Classifier); a part the note has no
 * value for is left out, never guessed. Display and practice only: the tap still rates.
 */

export interface NounExtra {
  /** What it is, for the typed check's rows: "plural", "genitive". */
  label: string;
  /** Every spelling taken as right; the first is the one shown. */
  answers: string[];
}

/** One line of the reverse card's prompt: what to give, as a label and a blank to fill ("Definite", "the ___"). */
export interface NounAsk {
  label: string;
  blank: string;
}

export interface NounAnswer {
  /** The blanks under the meaning on the front, one per form to give: Indefinite "a ___", Definite "the ___", Plural "___s". Never empty. */
  asks: NounAsk[];
  /** The article the answer must start with, where the language asks one (der, un, el). */
  article?: string;
  /** Other articles taken as right: Norwegian's feminine nouns take en as well as ei (en bok, ei bok). */
  otherArticles?: string[];
  /** The word without its article. */
  word: string;
  extras: NounExtra[];
  /**
   * Thai: the noun is its own classifier (คน, วัน, ครั้ง). The count is สองคน, not คนสองคน, so the number goes before
   * the word and there is no classifier to ask apart from it (`countedExample` leaves the noun off the same way).
   */
  selfCounted?: boolean;
}

/** The languages whose article is part of the answer (French's own is handled apart, as un or une). */
const ARTICLE_LANGUAGES = new Set(['de', 'es', 'el', 'nb']);

/** French asks the indefinite article, which never drops its vowel (un arbre, une école). */
const FRENCH_INDEFINITE: Partial<Record<Gender, string>> = { m: 'un', f: 'une' };

/** The Gender field's values for a noun that has only a plural (pl, mpl, m pl, f pl, n pl). */
const isPluralOnly = (gender: string) => /\bm?pl\b/i.test(gender.trim());

/** The number Thai's answer counts with: the answer shows it before the classifier, and Type it accepts it. */
export const THAI_COUNT_NUMBER = 'สอง';

const plain = (note: Pick<Note, 'fields'>, field: string) => htmlToText(note.fields[field] ?? '').trim();

/** A form's spellings, split where a field lists more than one ("domu / domów" is two forms, not here: only alternatives of one). */
const spellings = (value: string): string[] => value.split(/\s*[/|]\s*/).map((s) => s.trim()).filter((s) => s && !isNoForm(s));

/** One case form, from KeyForms' labeled line first (written by hand) and else the Forms table. */
function caseForm(note: Note, keyFormLabels: string[], formsKey: string): string[] {
  const lines = parseKeyForms(note.fields.KeyForms).lines;
  for (const label of keyFormLabels) {
    const line = lines.find((l) => l.label === label);
    if (line && !isNoForm(line.value)) return spellings(line.value);
  }
  return formsOf(note).forms.find((f) => f.key === formsKey)?.answers ?? [];
}

/** Whether the note is a noun: its PartOfSpeech says so, or it has none and has a Gender. */
export function isNoun(note: Note): boolean {
  const pos = plain(note, 'PartOfSpeech').toLowerCase();
  return pos === 'noun' || (!pos && !!plain(note, 'Gender'));
}

/** Whether the note is an adjective: its PartOfSpeech says so, or it has none and is tagged as one (as the MCP's forms fill reads it). */
export function isAdjective(note: Pick<Note, 'fields' | 'tags'>): boolean {
  const pos = plain(note, 'PartOfSpeech').toLowerCase();
  return pos === 'adjective' || (!pos && note.tags.some((t) => t.toLowerCase() === 'adjective'));
}

/** Bokmål writes a feminine noun's definite two ways (boka, boken): the Forms field has one, and either is right. */
export const feminineDefinites = (d: string): string[] =>
  [...new Set([d, d.endsWith('en') ? `${d.slice(0, -2)}a` : d.endsWith('a') ? `${d.slice(0, -1)}en` : d])];

/** What the meaning → word card asks of this noun, or undefined: not a noun, or a language that asks nothing more. `lang` is the two-letter code. */
export function nounAnswer(note: Note, lang: string): NounAnswer | undefined {
  if (!isNoun(note)) return undefined;
  const entry = plain(note, 'Entry');
  if (!entry) return undefined;
  const genderField = plain(note, 'Gender');
  const gender = genderOf(genderField);
  const pluralOnly = isPluralOnly(genderField);
  const extras: NounExtra[] = [];
  let article: string | undefined;
  let word = entry;
  let selfCounted = false;

  if (lang === 'fr') {
    const split = leadingArticle(entry);
    const bare = split ? split.rest.trim() : entry;
    const indefinite = pluralOnly ? 'des' : gender ? FRENCH_INDEFINITE[gender] : undefined;
    if (indefinite) { article = indefinite; word = bare; }
  } else if (ARTICLE_LANGUAGES.has(lang) && !pluralOnly) {
    const shown = genderArticle(lang, gender, entry);
    const split = leadingArticle(entry);
    // An Entry written with its own article (el agua, en bok) keeps it: that is how an exception is written.
    if (shown) article = shown;
    else if (split) { article = split.article; word = split.rest.trim(); }
  }

  if (lang === 'de' && !pluralOnly) {
    // Shown with its die; typed without it, it's still the plural.
    const bare = spellings(plain(note, 'Plural')).map((p) => leadingArticle(p)?.rest.trim() ?? p);
    const plural = [...bare.map((p) => withArticle('die', p)), ...bare];
    if (plural.length) extras.push({ label: 'plural', answers: plural });
  } else if (lang === 'pl' || lang === 'ru') {
    const genitive = pluralOnly
      ? caseForm(note, ['genitive', 'genitive plural'], 'genitive · plural')
      : caseForm(note, ['genitive'], 'genitive · singular');
    if (genitive.length) extras.push({ label: 'genitive', answers: genitive });
    if (lang === 'pl' && !pluralOnly) {
      const genitivePlural = caseForm(note, ['genitive plural'], 'genitive · plural');
      if (genitivePlural.length) extras.push({ label: 'genitive plural', answers: genitivePlural });
    }
  } else if (lang === 'nb' && !pluralOnly) {
    const definite = caseForm(note, ['definite', 'definite singular'], 'definite · singular');
    const both = gender === 'f' ? definite.flatMap(feminineDefinites) : definite;
    if (definite.length) extras.push({ label: 'definite', answers: [...new Set(both)] });
    const written = spellings(plain(note, 'Plural'));
    const plural = written.length ? written : caseForm(note, ['plural', 'indefinite plural'], 'indefinite · plural');
    if (plural.length) extras.push({ label: 'plural', answers: plural });
  } else if (lang === 'th') {
    const classifiers = plain(note, 'Classifier').split(/[,;、/\n]+/).map((w) => w.trim()).filter((w) => w && !isNoForm(w));
    if (classifiers.length && classifiers.includes(word)) selfCounted = true;
    else if (classifiers.length) extras.push({ label: 'classifier', answers: classifiers });
  }

  const asks = asksFor(lang, article, extras, selfCounted);
  const otherArticles = lang === 'nb' && article === 'ei' ? ['en'] : [];
  return asks.length ? { asks, ...(article ? { article } : {}), ...(otherArticles.length ? { otherArticles } : {}), word, extras, ...(selfCounted ? { selfCounted } : {}) } : undefined;
}

/**
 * The prompt as blanks, one per form, in the order the answer gives them. The blanks are English stand-ins that name
 * the form without giving the answer ("a ___", "the ___", "___s"), so which article or ending is the learner's to recall.
 * Norwegian's article is its indefinite, since it also asks the definite.
 */
function asksFor(lang: string, article: string | undefined, extras: NounExtra[], selfCounted: boolean): NounAsk[] {
  const has = (label: string) => extras.some((e) => e.label === label);
  if (lang === 'th') {
    if (selfCounted) return [{ label: 'Counted with two', blank: '2 ___' }];
    return extras.length ? [{ label: 'Counted with two', blank: '___ 2 ___' }] : [];
  }
  if (lang === 'pl' || lang === 'ru') {
    return extras.map((e) => ({ label: e.label.charAt(0).toUpperCase() + e.label.slice(1), blank: e.label === 'genitive plural' ? 'of ___s' : 'of ___' }));
  }
  if (!article) return [];
  return [
    { label: has('definite') ? 'Indefinite' : 'Article', blank: 'a ___' },
    ...(has('definite') ? [{ label: 'Definite', blank: 'the ___' }] : []),
    ...(has('plural') ? [{ label: 'Plural', blank: '___s' }] : []),
  ];
}

/** The answer as one line: "der Tisch, die Tische". */
export function nounAnswerText(a: NounAnswer): string {
  return `${nounPrefixText(a)}${a.article ? withArticle(a.article, a.word) : a.word}${nounExtrasText(a)}`;
}

/** Whether the answer is a count (Thai's two and classifier), written with no spaces and drawn in its own shade. */
export const extrasAreCounted = (a: NounAnswer): boolean => !!a.selfCounted || a.extras.some((e) => e.label === 'classifier');

/** What the answer shows before the word: Thai's two, for a noun that is its own classifier (สองคน). */
export function nounPrefixText(a: NounAnswer): string {
  return a.selfCounted ? THAI_COUNT_NUMBER : '';
}

/** What the answer shows after the word on its own line: ", die Tische". Empty with no extras. */
export function nounExtrasText(a: NounAnswer): string {
  if (a.selfCounted) return '';
  if (extrasAreCounted(a)) return `${THAI_COUNT_NUMBER}${a.extras[0].answers[0]}`;
  return a.extras.map((e) => `, ${e.answers[0]}`).join('');
}

/** The forms a noun's answer lists after the word, in order: ["boken", "bøker"]. Empty for a count (Thai's classifier), which stays on the word's line. */
export const nounForms = (a: NounAnswer): string[] => (extrasAreCounted(a) ? [] : a.extras.map((e) => e.answers[0]));

/**
 * A form split for the answer's forms line: what it shares with the word (dimmed), then what changes
 * (bold). "tilbakemeldingen" of "tilbakemelding" is stem "tilbakemelding", ending "en"; a leading
 * article ("die" in "die Tische") is kept apart as `lead`. A form that shares less than two letters
 * with the word (bok, bøker), or nothing past it, has no stem: it is shown whole, undimmed.
 */
export function splitForm(word: string, form: string): { lead: string; stem: string; ending: string } {
  const lead = TYPED_ARTICLES.exec(form)?.[0] ?? '';
  const tail = form.slice(lead.length);
  let n = 0;
  while (n < tail.length && n < word.length && tail[n].toLowerCase() === word[n].toLowerCase()) n++;
  if (n < 2 || n === tail.length) return { lead, stem: '', ending: tail };
  return { lead, stem: tail.slice(0, n), ending: tail.slice(n) };
}

export type PartVerdict = 'right' | 'almost' | 'wrong' | 'missing';

export interface PartCheck {
  label: string;
  expected: string;
  given: string;
  verdict: PartVerdict;
}

export interface NounCheck {
  /** The word itself was right (an accent slip counts, as it does for any typed word). */
  wordRight: boolean;
  /** The article, where one is asked, then each extra, in order. */
  parts: PartCheck[];
}

/** Every article a learner might type before a noun, so the word is compared without it. */
const TYPED_ARTICLES = /^(der|die|das|den|dem|des|ein|eine|el|la|lo|los|las|le|les|un|une|des|ο|η|το|οι|τα|en|ei|et|ten|ta|to|te|ci|этот|эта|это|эти)\s+|^l['’]/iu;

/** A typed Thai word without the number it was counted with: โต๊ะสอง → โต๊ะ (never the whole word, if that is all there is). */
const withoutCount = (word: string): string => (word.length > THAI_COUNT_NUMBER.length && word.endsWith(THAI_COUNT_NUMBER) ? word.slice(0, -THAI_COUNT_NUMBER.length) : word);

/**
 * The labels of the boxes Type it gives a noun with forms to type, the word's first and then one for each form
 * ("Genitive (of ___)"). Empty for a noun with none: one box, as any word has. A box each, since one box didn't say a
 * second word was wanted (the owner's choice from a mock, 28 December 2026, over asking them one at a time).
 */
export function nounBoxes(a: NounAnswer): string[] {
  if (!a.extras.length) return [];
  return [a.article ? 'Word, with its article' : 'Word', ...a.extras.map((e) => {
    const name = e.label.charAt(0).toUpperCase() + e.label.slice(1);
    const blank = a.asks.find((ask) => ask.label === name)?.blank;
    return blank ? `${name} (${blank})` : name;
  })];
}

/** Between one box and the next in what was typed: a line break, which no box can hold. */
const BOX_BREAK = '\n';

/** What the boxes hold, as the one string Review keeps of what was typed. Empty when every box is. */
export const joinBoxes = (values: readonly string[]): string => (values.some((v) => v) ? values.join(BOX_BREAK) : '');

/** What each of `count` boxes holds. What was spoken has no breaks, so it is all in the first. */
export function boxValues(typed: string, count: number): string[] {
  const values = typed.split(BOX_BREAK);
  return Array.from({ length: count }, (_, i) => values[i] ?? '');
}

/** The word and its extras as typed: a box each, or one line split apart (`typedParts`). */
function splitTyped(typed: string, a: NounAnswer): string[] {
  // An empty box keeps its place, so the line is never trimmed or split at its spaces.
  return typed.includes(BOX_BREAK) ? typed.split(BOX_BREAK).map((p) => p.trim()) : typedParts(uncounted(typed.trim(), a), a);
}

/**
 * Splits what was typed into the word and its extras: at commas, and with none, at spaces ("dom domu domów",
 * "der Tisch die Tische": an extra's own space is kept by matching the extras from the end). Thai has no spaces,
 * so there a classifier can be written straight after the word (หมาตัว).
 */
function typedParts(typed: string, a: NounAnswer): string[] {
  const parts = typed.split(/\s*[,;、]\s*/).map((p) => p.trim());
  if (parts.length > 1 || !a.extras.length) return parts;
  if (a.extras.some((e) => e.label === 'classifier')) {
    const t = typed.replace(/\s+/g, '');
    for (const extra of a.extras) {
      const tail = extra.answers.find((c) => t.endsWith(c) && t.length > c.length);
      if (tail) return [withoutCount(t.slice(0, -tail.length)), tail];
    }
    return parts;
  }
  // Each extra from the last, taking as many of the last words as its answer has (die Tische is two).
  const words = typed.split(/\s+/).filter(Boolean);
  const tail: string[] = [];
  for (const extra of [...a.extras].reverse()) {
    const size = Math.max(...extra.answers.map((x) => x.split(/\s+/).length));
    // A German plural typed without its die is one word.
    const take = size > 1 && !(words.length > size && leadingArticle(words.slice(-size).join(' '))) ? size - 1 : size;
    // What's left must still hold the word, not only its article ("der Tisch" alone is the word and nothing more).
    const head = words.slice(0, -take).join(' ');
    if (!head || TYPED_ARTICLES.exec(`${head} `)?.[0].trim() === head) break;
    tail.unshift(words.splice(-take).join(' '));
  }
  return tail.length ? [words.join(' '), ...tail] : parts;
}

/** The word as typed, without what follows it: what Type it's letter-by-letter comparison is drawn for. */
export function typedWordOf(a: NounAnswer, typed: string): string {
  return splitTyped(typed, a)[0] ?? '';
}

/** A self-counted Thai noun typed as its count (สองคน, or คนสองคน): just the word, which is also its classifier. */
function uncounted(typed: string, a: NounAnswer): string {
  if (!a.selfCounted) return typed;
  const t = typed.replace(/\s+/g, '');
  return t === `${a.word}${THAI_COUNT_NUMBER}${a.word}` || t === `${THAI_COUNT_NUMBER}${a.word}` ? a.word : typed;
}

function verdict(expected: string[], given: string): PartVerdict {
  if (!given.trim()) return 'missing';
  const best = compareTypedAnswer(expected, given);
  return best.sameWords ? 'right' : best.sameLetters ? 'almost' : 'wrong';
}

/**
 * Each part of what was typed against the answer. `wordAnswers` are the spellings taken for the word
 * itself (its romanization, a kana reading), as Type it already takes them. Display and the outline only.
 */
export function checkNounTyped(a: NounAnswer, typed: string, wordAnswers: readonly string[] = []): NounCheck {
  const [first = '', ...rest] = splitTyped(typed, a);
  const m = TYPED_ARTICLES.exec(first);
  const typedArticle = m ? m[0].trim().replace(/['’]$/, '') : '';
  const typedWord = m ? first.slice(m[0].length).trim() : first;
  const wordRight = !!typedWord && compareTypedAnswer([a.word, ...wordAnswers], typedWord).sameLetters;
  const parts: PartCheck[] = [];
  if (a.article) {
    const wanted = [a.article, ...(a.otherArticles ?? [])].map((w) => w.replace(/['’]$/, ''));
    const right = wanted.some((w) => compareTyped(w, typedArticle).sameWords);
    parts.push({ label: 'article', expected: a.article, given: typedArticle, verdict: !typedArticle ? 'missing' : right ? 'right' : 'wrong' });
  }
  a.extras.forEach((e, i) => {
    // "โต๊ะ, สองตัว": the number is the one the answer shows, not part of the classifier.
    const given = e.label === 'classifier' ? (rest[i] ?? '').replace(new RegExp(`^${THAI_COUNT_NUMBER}(?=.)`), '') : rest[i] ?? '';
    parts.push({ label: e.label, expected: e.answers[0], given, verdict: verdict(e.answers, given) });
  });
  return { wordRight, parts };
}

/**
 * The rating to outline: Again when the word itself was missed, Hard when the word was right but an
 * article or extra was missed or wrong (an accent slip in one counts as right, as it does for the word),
 * and none when all of it was right. With Hard hidden, a right word with a missed extra outlines nothing.
 */
export function nounRating(check: NounCheck, hardShown = true): 1 | 2 | undefined {
  if (!check.wordRight) return 1;
  const missed = check.parts.some((p) => p.verdict === 'wrong' || p.verdict === 'missing');
  return missed && hardShown ? 2 : undefined;
}
