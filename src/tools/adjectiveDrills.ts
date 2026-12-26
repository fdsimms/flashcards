import { genderOf, leadingArticle, type Gender } from '../core/gender';
import { htmlToText } from '../core/html';
import { feminineDefinites } from '../core/nounAnswer';
import type { WordForm } from '../core/forms';
import type { Language } from '../reader/api';
import { adjectiveKeys, adjectiveLine, kindsOf } from './adjectiveRows';
import { CASE_LANGUAGES, type GovernedCase, type Governor } from './cases';
import { categoriesOf } from './frames';
import { ARTICLE_RUNGS, ARTICLE_SELF_CHECK, ARTICLE_TITLES, articleMissing, articleQuestions, germanNouns, qualityWords, type ArticleRung } from './german/declension';
import type { FrameFiller } from './frames';
import { TENSE_QUESTIONS, type TenseQuestion, type TenseVerb } from './tenseCards';

/**
 * Articles and adjectives (skills.ts, group `articles`): typed drills that put the learner's own adjectives with their own
 * nouns, one ladder of cards per language.
 *
 * - German: its five rungs of articles and adjective endings (german/declension.ts), endings worked out by rule.
 * - Polish, Russian, Greek: a preposition from Which case and a phrase as the dictionary gives it ("z + nowy dom"), typed
 *   in the case the preposition takes ("nowym domem"), first in the singular, then the plural. Greek's phrase has its
 *   article (για + ο μεγάλος δρόμος: τον μεγάλο δρόμο). The adjective's form is its Forms line (the MCP fills an
 *   adjective's by case, gender and number), the noun's its own, so nothing is worked out by rule. A masculine noun is
 *   alive when its accusative is its genitive (Polish's virile plural likewise), which picks the adjective's form.
 * - Norwegian: the indefinite (a + stor + hus: et stort hus; mange + stor + bil: mange store biler), then the definite,
 *   which marks the noun as well as the adjective (the + stor + bil: den store bilen).
 * - Japanese: an adjective's own forms (高い · negative: 高くない), three cards of them, asked as a tense card asks a verb's.
 *
 * The adjectives are the learner's settled adjectives with their Forms filled in, and outside Japanese tagged as a
 * quality (`cat::quality`), the ones that can describe a thing. Like the German drill, these write no forms practice
 * records: a phrase isn't one Forms line of one note.
 */

export interface AdjectiveRung {
  language: Language;
  rung: string;
  title: string;
  selfCheck: string;
}

const SLAVIC_SELF_CHECK = (example: string, plural: boolean): string =>
  `Say three nouns from your deck${plural ? ' in the plural' : ''}, each with an adjective after a preposition (${example}), then check the endings.`;

/** Each language's cards, in the order they're learned. */
export const ADJECTIVE_RUNGS: readonly AdjectiveRung[] = [
  ...ARTICLE_RUNGS.map((rung): AdjectiveRung => ({ language: 'de', rung, title: ARTICLE_TITLES[rung], selfCheck: ARTICLE_SELF_CHECK[rung] })),
  { language: 'pl', rung: 'singular', title: 'Adjectives with nouns', selfCheck: SLAVIC_SELF_CHECK('z nowym domem', false) },
  { language: 'pl', rung: 'plural', title: 'Adjectives with nouns, plural', selfCheck: SLAVIC_SELF_CHECK('z nowymi domami', true) },
  { language: 'ru', rung: 'singular', title: 'Adjectives with nouns', selfCheck: SLAVIC_SELF_CHECK('с новым домом', false) },
  { language: 'ru', rung: 'plural', title: 'Adjectives with nouns, plural', selfCheck: SLAVIC_SELF_CHECK('с новыми домами', true) },
  { language: 'el', rung: 'singular', title: 'Adjectives with nouns', selfCheck: SLAVIC_SELF_CHECK('για τον μεγάλο δρόμο', false) },
  { language: 'el', rung: 'plural', title: 'Adjectives with nouns, plural', selfCheck: SLAVIC_SELF_CHECK('για τους μεγάλους δρόμους', true) },
  { language: 'nb', rung: 'indefinite', title: 'Adjectives with en, ei and et', selfCheck: 'Say three nouns from your deck with en, ei or et and an adjective, and in the plural, then check them.' },
  { language: 'nb', rung: 'definite', title: 'Adjectives with the definite', selfCheck: 'Say three nouns from your deck as "the big ...", e.g. den store bilen, and in the plural, then check them.' },
  { language: 'ja', rung: 'negative', title: 'Adjectives: negative and past', selfCheck: 'Say three adjectives from your deck in the negative, the past and the past negative, then check them.' },
  { language: 'ja', rung: 'polite', title: 'Adjectives: polite', selfCheck: 'Say three adjectives from your deck in the polite past, negative and past negative, then check them.' },
  { language: 'ja', rung: 'linking', title: 'Adjectives: te-form and adverb', selfCheck: 'Say three adjectives from your deck in the te-form, as an adverb and in the conditional, then check them.' },
];

/** Cards for a language, in order. */
export const adjectiveRungsOf = (language: Language): AdjectiveRung[] => ADJECTIVE_RUNGS.filter((r) => r.language === language);

// ==== The learner's words ====

/** A note of the learner's with Forms lines, as `tenseVerbs` gives it, read as a noun or an adjective. */
type Word = Pick<TenseVerb, 'noteId' | 'entry' | 'meaning' | 'forms' | 'note' | 'adjective' | 'untaught'>;

type Count = 'singular' | 'plural';

interface Noun {
  noteId: string;
  entry: string;
  meaning: string;
  gender: Gender;
  /** A form by "case · number" ("genitive · singular"), or Norwegian's "definite · singular". */
  forms: Map<string, string[]>;
  /** The cases it isn't asked in yet, their lessons still to come (verbTeaching.ts). */
  untaught?: ReadonlySet<string>;
}

interface Adjective {
  noteId: string;
  entry: string;
  meaning: string;
  forms: Map<string, string[]>;
}

const byKey = (forms: readonly WordForm[]): Map<string, string[]> => new Map(forms.filter((f) => f.answers.length).map((f) => [f.key, [...f.answers]]));

/** The learner's nouns with a gender among `words` (an adjective is never one). */
export function nounsOf(words: readonly Word[]): Noun[] {
  return words.flatMap((w) => {
    if (w.adjective || !w.note) return [];
    const gender = genderOf(htmlToText(w.note.fields.Gender ?? ''));
    if (!gender) return [];
    const forms = byKey(w.forms);
    // The word as its nominative line has it (ptak for "ten ptak"), else the Entry without an article (bil for "en bil").
    const entry = forms.get('nominative · singular')?.[0] ?? leadingArticle(w.entry)?.rest.trim() ?? w.entry;
    return [{ noteId: w.noteId, entry, meaning: w.meaning, gender, forms, ...(w.untaught ? { untaught: w.untaught } : {}) }];
  });
}

/** The learner's adjectives among `words`; outside Japanese only the ones tagged as a quality. */
export function adjectivesOf(language: Language, words: readonly Word[]): Adjective[] {
  return words.flatMap((w) => {
    if (!w.adjective) return [];
    if (language !== 'ja' && !(w.note && categoriesOf(w.note.tags).includes('quality'))) return [];
    return [{ noteId: w.noteId, entry: w.entry, meaning: w.meaning, forms: byKey(w.forms) }];
  });
}

// ==== Polish, Russian, Greek ====

const DECLINING: readonly Language[] = ['pl', 'ru', 'el'];

/** Greek's definite article by case, gender and number: a phrase is said with it. The accusative feminine drops its ν before most consonants, so both are right. */
const GREEK_ARTICLE: Record<'nominative' | 'genitive' | 'accusative', Record<Gender | 'mpl' | 'fpl' | 'npl', string[]>> = {
  nominative: { m: ['ο'], f: ['η'], n: ['το'], mpl: ['οι'], fpl: ['οι'], npl: ['τα'] },
  genitive: { m: ['του'], f: ['της'], n: ['του'], mpl: ['των'], fpl: ['των'], npl: ['των'] },
  accusative: { m: ['τον'], f: ['την', 'τη'], n: ['το'], mpl: ['τους'], fpl: ['τις'], npl: ['τα'] },
};

/** Whether a masculine noun is alive (its accusative is its genitive), and in the plural whether it's Polish's virile or Russian's animate. */
const same = (a: string[] | undefined, b: string[] | undefined): boolean => !!a?.[0] && a[0] === b?.[0];

/** The label of the adjective's line that goes with a noun in a case: "masculine animate", "virile plural", "feminine plural". */
function adjectiveLabel(language: Language, noun: Noun, kase: string, number: Count): string {
  const f = noun.forms;
  if (language === 'el') return number === 'plural' ? `${GENDER_NAMES[noun.gender]} plural` : GENDER_NAMES[noun.gender];
  if (number === 'plural') {
    if (language === 'pl' && noun.gender === 'm' && same(f.get('accusative · plural'), f.get('genitive · plural')) && !same(f.get('accusative · plural'), f.get('nominative · plural'))) {
      return 'virile plural';
    }
    if (language === 'ru' && kase === 'accusative' && same(f.get('accusative · plural'), f.get('genitive · plural'))) return 'plural animate';
    return 'plural';
  }
  if (noun.gender === 'm') return kase === 'accusative' && same(f.get('accusative · singular'), f.get('genitive · singular')) ? 'masculine animate' : 'masculine';
  return GENDER_NAMES[noun.gender];
}

/** The kind of noun it is for the adjective beside it, by the case that tells the most of them apart. */
export const nounSlot = (language: Language, noun: Noun, number: Count): string => adjectiveLabel(language, noun, 'accusative', number);

/**
 * The line a label falls back on in a case that has none of its own: a neuter that is the masculine there, and the
 * animate and virile forms, which have lines only in the cases where they differ (forms.py).
 */
const FALLBACK: Record<string, string> = { neuter: 'masculine', 'masculine animate': 'masculine', 'virile plural': 'plural', 'plural animate': 'plural' };

const GENDER_NAMES: Record<Gender, string> = { m: 'masculine', f: 'feminine', n: 'neuter' };

/** The phrase in a case: "nowym domem", "τον μεγάλο δρόμο" (each spelling the article allows). Undefined where a form is missing. */
export function declinedPhrases(language: Language, noun: Noun, adjective: Adjective, kase: string, number: Count): string[] | undefined {
  const label = adjectiveLabel(language, noun, kase, number);
  const adjectiveForm = (adjective.forms.get(`${kase} · ${label}`) ?? (FALLBACK[label] ? adjective.forms.get(`${kase} · ${FALLBACK[label]}`) : undefined))?.[0];
  const nounForm = number === 'singular' && kase === 'nominative' ? noun.entry : noun.forms.get(`${kase} · ${number}`)?.[0];
  if (!adjectiveForm || !nounForm) return undefined;
  if (language !== 'el') return [`${adjectiveForm} ${nounForm}`];
  const slot = number === 'plural' ? (`${noun.gender}pl` as const) : noun.gender;
  const articles = GREEK_ARTICLE[kase as keyof typeof GREEK_ARTICLE]?.[slot];
  return articles?.map((a) => `${a} ${adjectiveForm} ${nounForm}`);
}

/** The prepositions a phrase is asked after. Greek's σε is left out: it joins its article (στον δρόμο), which the phrase alone can't show. */
const prepositionsOf = (language: Language): Governor[] =>
  (CASE_LANGUAGES[language]?.governors ?? []).filter((g) => g.kind === 'preposition' && !(language === 'el' && g.word === 'σε'));

/** "z takes the instrumental.", and a preposition with two cases by its meaning: "na, meaning onto, takes the accusative." */
function takesLine(language: Language, g: Governor): string {
  const twice = prepositionsOf(language).filter((o) => o.word === g.word).length > 1;
  return twice ? `${g.word}, meaning ${g.meaning}, takes the ${g.case}.` : `${g.word} takes the ${g.case}.`;
}

const CASES: Record<string, readonly string[]> = {
  pl: ['nominative', 'genitive', 'dative', 'accusative', 'instrumental', 'locative'],
  ru: ['nominative', 'genitive', 'dative', 'accusative', 'instrumental', 'prepositional'],
  el: ['nominative', 'genitive', 'accusative'],
};

function declinedQuestions(language: Language, number: Count, nouns: readonly Noun[], adjectives: readonly Adjective[], random: () => number, count: number, taught: readonly string[] | undefined): TenseQuestion[] {
  const preps = prepositionsOf(language).filter((p) => !taught || taught.includes(p.case));
  if (!nouns.length || !adjectives.length || !preps.length) return [];
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
  // A case each in turn from a random one, so a round isn't all genitives (counted by tries, so a skip moves on to the next case).
  const order = shuffled(nouns, random);
  const ready = new Map(([...new Set(preps.map((p) => p.case))] as GovernedCase[]).flatMap((k) => {
    const key = `${k} · ${number}`;
    const having = order.filter((n) => n.forms.has(key) && !n.untaught?.has(key));
    return having.length ? [[k, having] as const] : [];
  }));
  if (!ready.size) return [];
  const cases = [...ready.keys()];
  const start = Math.floor(random() * cases.length);
  const out: TenseQuestion[] = [];
  for (let tries = 0; out.length < count && tries < count * 12; tries++) {
    const kase = cases[(start + tries) % cases.length];
    const having = ready.get(kase)!;
    const noun = having[(out.length + Math.floor(tries / count)) % having.length];
    const prep = pick(preps.filter((p) => p.case === kase));
    const adjective = pick(adjectives);
    const say = (k: string) => declinedPhrases(language, noun, adjective, k, number);
    const shown = say('nominative')?.[0];
    const answers = say(prep.case);
    if (!shown || !answers || out.some((q) => q.answers[0] === answers[0])) continue;
    const otherForms = CASES[language].filter((k) => k !== prep.case).flatMap((k) => (say(k) ?? []).filter((t) => !answers.includes(t)).map((text) => ({ text, name: k })));
    out.push({
      noteId: noun.noteId,
      entry: `${prep.word} + ${shown}`,
      meaning: prep.meaning,
      key: `${language}|${prep.word}|${prep.case}|${number}|${adjective.noteId}|${noun.noteId}`,
      tense: prep.case,
      person: number,
      answers,
      otherForms,
      irregular: false,
      prompt: `${prep.word} + ${shown}`,
      takes: takesLine(language, prep),
    });
  }
  return shuffled(out, random);
}

// ==== Norwegian ====

/** The words a Norwegian plural is asked after, which take no article: to (two), tre, mange. */
const NORWEGIAN_PLURAL_WORDS = ['to', 'tre', 'mange'];

/** A Norwegian phrase: "et stort hus", "mange store biler", "den store bilen", "de små husene" (with a feminine's other spellings). */
export function norwegianPhrase(noun: Noun, adjective: Adjective, rung: 'indefinite' | 'definite', number: Count, before = ''): string[] | undefined {
  const a = (key: string) => adjective.forms.get(key)?.[0];
  if (rung === 'indefinite') {
    if (number === 'plural') {
      const form = a('indefinite · plural');
      const plural = noun.forms.get('indefinite · plural')?.[0];
      return form && plural ? [[before, form, plural].filter(Boolean).join(' ')] : undefined;
    }
    const form = noun.gender === 'n' ? a('indefinite · neuter') : adjective.entry;
    if (!form) return undefined;
    // A feminine takes ei or en (ei stor bok, en stor bok). Liten is the one adjective with a form of its own after ei: ei lita bok.
    return noun.gender === 'n' ? [`et ${form} ${noun.entry}`] : noun.gender === 'f' ? [`ei ${form === 'liten' ? 'lita' : form} ${noun.entry}`, `en ${form} ${noun.entry}`] : [`en ${form} ${noun.entry}`];
  }
  const form = a(number === 'plural' ? 'indefinite · plural' : 'definite · singular');
  const definite = noun.forms.get(`definite · ${number}`)?.[0];
  if (!form || !definite) return undefined;
  const determiner = number === 'plural' ? 'de' : noun.gender === 'n' ? 'det' : 'den';
  const nounForms = number === 'singular' && noun.gender === 'f' ? feminineDefinites(definite) : [definite];
  return nounForms.map((d) => `${determiner} ${form} ${d}`);
}

function norwegianQuestions(rung: 'indefinite' | 'definite', nouns: readonly Noun[], adjectives: readonly Adjective[], random: () => number, count: number): TenseQuestion[] {
  if (!nouns.length || !adjectives.length) return [];
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
  const order = shuffled(nouns, random);
  const out: TenseQuestion[] = [];
  for (let tries = 0; out.length < count && tries < count * 12; tries++) {
    const noun = order[(out.length + Math.floor(tries / count)) % order.length];
    const adjective = pick(adjectives);
    // About one question in three is a plural.
    const number: Count = random() < 0.35 ? 'plural' : 'singular';
    const before = number === 'plural' && rung === 'indefinite' ? pick(NORWEGIAN_PLURAL_WORDS) : rung === 'definite' ? 'the' : 'a';
    const answers = norwegianPhrase(noun, adjective, rung, number, before);
    if (!answers || out.some((q) => q.answers[0] === answers[0])) continue;
    // A plural is shown as its plural, so the question says which is asked without giving the ending.
    const shownNoun = number === 'plural' ? noun.forms.get('indefinite · plural')?.[0] ?? noun.entry : noun.entry;
    const prompt = `${before} + ${adjective.entry} + ${shownNoun}`;
    const other = norwegianPhrase(noun, adjective, rung === 'definite' ? 'indefinite' : 'definite', number, number === 'plural' ? 'mange' : '');
    out.push({
      noteId: noun.noteId,
      entry: prompt,
      meaning: noun.meaning,
      key: `nb|${rung}|${number}|${adjective.noteId}|${noun.noteId}`,
      tense: rung,
      person: number,
      answers,
      otherForms: (other ?? []).filter((t) => !answers.includes(t)).map((text) => ({ text, name: rung === 'definite' ? 'indefinite' : 'definite' })),
      irregular: false,
      prompt,
    });
  }
  return shuffled(out, random);
}

// ==== Japanese ====

function japaneseQuestions(rung: string, adjectives: readonly Adjective[], random: () => number, count: number): TenseQuestion[] {
  const lines = adjectiveKeys(rung);
  const pool = shuffled(adjectives.flatMap((a) => lines.filter((k) => a.forms.has(k)).map((key) => ({ a, key }))), random);
  const out: TenseQuestion[] = [];
  // A different adjective each where there are enough.
  for (const pass of [true, false]) {
    for (const { a, key } of pool) {
      if (out.length >= count) break;
      if (out.some((q) => q.noteId === a.noteId && (pass || q.key === key))) continue;
      const [group, label] = key.split(' · ');
      out.push({
        noteId: a.noteId,
        entry: a.entry,
        meaning: a.meaning,
        key,
        tense: group,
        person: label,
        answers: a.forms.get(key) ?? [],
        otherForms: [...a.forms].filter(([k]) => k !== key).flatMap(([k, answers]) => answers.map((text) => ({ text, name: k }))),
        irregular: false,
      });
    }
  }
  return shuffled(out, random);
}

/** The adjective a question asks a form of, and the lesson its kind is taught in: undefined in the languages taught a case at a time. */
export function askedAdjective(language: Language, { key, noteId }: Pick<TenseQuestion, 'key' | 'noteId'>): { noteId: string; tense: string } | undefined {
  if (language === 'nb') { const [, rung, , adjective] = key.split('|'); return adjective ? { noteId: adjective, tense: kindsOf(language, rung) } : undefined; }
  const line = adjectiveLine(language, key);
  return line && { noteId, tense: line.tense };
}

// ==== A card's round, and what it waits for ====

/** How many questions are drawn to choose a round's from, so words not asked lately can come first. */
const CANDIDATES = 6;

/**
 * A round of `count` questions for a card, from the learner's words (`tenseVerbs`, adjectives included) and frame fillers (German's adjectives).
 * `recent` is what the step asked lately (`drillSeenFor`, keys as `questionKey` writes them, least recent first): a word not asked lately
 * is chosen before one that was, as the tense cards do, so the same few words don't fill every card. `cases`: the ones taught so far
 * where they're taught one at a time (phraseGroups.ts), or every one.
 */
export function adjectiveQuestions(language: Language, rung: string, words: readonly Word[], fillers: readonly Pick<FrameFiller, 'text' | 'categories'>[], random: () => number = Math.random, count = TENSE_QUESTIONS, recent: readonly string[] = [], cases?: readonly string[]): TenseQuestion[] {
  if (!recent.length) return drawQuestions(language, rung, words, fillers, random, count, cases);
  const drawn = drawQuestions(language, rung, words, fillers, random, count * CANDIDATES, cases);
  const age = new Map<string, number>();
  recent.forEach((k, i) => age.set(k.split('|')[0], i));
  // Stable: words of the same age stay in their random order. A word once per round where there are enough.
  const byAge = [...drawn].sort((a, b) => (age.get(a.noteId) ?? -1) - (age.get(b.noteId) ?? -1));
  const out: TenseQuestion[] = [];
  for (const distinct of [true, false]) {
    for (const q of byAge) {
      if (out.length >= count) break;
      if (!out.includes(q) && !(distinct && out.some((o) => o.noteId === q.noteId))) out.push(q);
    }
  }
  return shuffled(out, random);
}

function drawQuestions(language: Language, rung: string, words: readonly Word[], fillers: readonly Pick<FrameFiller, 'text' | 'categories'>[], random: () => number, count: number, cases: readonly string[] | undefined): TenseQuestion[] {
  if (language === 'de') return articleQuestions(rung as ArticleRung, germanNouns(words), qualityWords(fillers), random, count, cases);
  // Not one whose kind hasn't been taught (`taughtVerbs`).
  const adjectives = adjectivesOf(language, words.filter((w) => !w.untaught?.has(kindsOf(language, rung))));
  if (language === 'ja') return japaneseQuestions(rung, adjectives, random, count);
  if (language === 'nb') return norwegianQuestions(rung as 'indefinite' | 'definite', nounsOf(words), adjectives, random, count);
  if (DECLINING.includes(language)) return declinedQuestions(language, rung === 'plural' ? 'plural' : 'singular', nounsOf(words), adjectives, random, count, cases);
  return [];
}

/** Nouns a card needs before it starts, and adjectives; and the fewest it keeps going with. */
export const ADJECTIVE_MIN_NOUNS = 3;
export const ADJECTIVE_KEEP_NOUNS = 2;
export const ADJECTIVE_MIN_ADJECTIVES = 2;
export const ADJECTIVE_KEEP_ADJECTIVES = 1;
/** A Japanese card asks only adjectives: as many as a tense card asks verbs. */
const JAPANESE_MIN = 3;
const JAPANESE_KEEP = 2;

const more = (n: number, one: string, many: string, rest: string): string => `${n} more ${n === 1 ? one : many} ${rest}`;

/** What a card waits for, said for a person, or undefined when it has enough. `running`: released already. */
export function adjectiveMissing(language: Language, rung: string, words: readonly Word[], fillers: readonly Pick<FrameFiller, 'text' | 'categories'>[], running: boolean): string | undefined {
  if (language === 'de') return articleMissing(rung as ArticleRung, germanNouns(words), qualityWords(fillers), running);
  const adjectives = adjectivesOf(language, words);
  if (language === 'ja') {
    const have = adjectives.filter((a) => adjectiveKeys(rung).some((k) => a.forms.has(k))).length;
    return have >= (running ? JAPANESE_KEEP : JAPANESE_MIN) ? undefined : more(JAPANESE_MIN - have, 'adjective', 'adjectives', 'with their forms filled in');
  }
  const nouns = nounsOf(words);
  const nounsHave = language === 'nb'
    ? nouns.filter((n) => n.forms.has(rung === 'definite' ? 'definite · singular' : 'indefinite · plural')).length
    : nouns.filter((n) => n.forms.has(`genitive · ${rung === 'plural' ? 'plural' : 'singular'}`)).length;
  const adjectivesHave = adjectives.filter((a) => (language === 'nb' ? a.forms.has('indefinite · neuter') : a.forms.has('genitive · feminine') || a.forms.has('genitive · feminine plural'))).length;
  const parts: string[] = [];
  if (nounsHave < (running ? ADJECTIVE_KEEP_NOUNS : ADJECTIVE_MIN_NOUNS)) {
    parts.push(more(ADJECTIVE_MIN_NOUNS - nounsHave, 'noun', 'nouns', language === 'nb' ? 'with their forms filled in' : 'with their cases filled in'));
  }
  if (adjectivesHave < (running ? ADJECTIVE_KEEP_ADJECTIVES : ADJECTIVE_MIN_ADJECTIVES)) {
    parts.push(more(ADJECTIVE_MIN_ADJECTIVES - adjectivesHave, 'adjective', 'adjectives', 'tagged as a quality with their forms filled in'));
  }
  return parts.length ? parts.join(' and ') : undefined;
}

/** `items` in a random order (Fisher-Yates). */
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
