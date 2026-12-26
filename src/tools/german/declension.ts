import { formsOf, headword } from '../../core/forms';
import { genderOf, type Gender } from '../../core/gender';
import { htmlToText } from '../../core/html';
import { SKILL_TAG } from '../../core/skillTag';
import type { Note } from '../../core/types';
import type { FrameFiller } from '../frames';
import type { TenseQuestion, TenseVerb } from '../tenseCards';
import { GERMAN_CASES } from './cases';

/**
 * German articles and adjective endings, for the article and adjective drill (skills.ts, group `articles`): a phrase as
 * the dictionary gives it after a preposition from Which case ("mit + der alte Mann"), typed in the case the preposition
 * takes ("dem alten Mann"). The nouns are the learner's own, with their gender and their Forms lines (the MCP fills a
 * German noun's four cases, singular and plural, so "den Kindern" and "des Mannes" come from the note, not a rule); the
 * adjectives are the learner's `cat::quality` words, whose endings are worked out here.
 */

export type Kase = 'nominative' | 'accusative' | 'dative' | 'genitive';
/** A gender, or the plural, which takes the same endings whatever the gender. */
type Slot = Gender | 'pl';
type Table = Record<Kase, Record<Slot, string>>;

const table = (rows: Record<Kase, [string, string, string, string]>): Table =>
  Object.fromEntries(Object.entries(rows).map(([k, [m, f, n, pl]]) => [k, { m, f, n, pl }])) as Table;

/** der, die, das. */
const DEFINITE = table({
  nominative: ['der', 'die', 'das', 'die'],
  accusative: ['den', 'die', 'das', 'die'],
  dative: ['dem', 'der', 'dem', 'den'],
  genitive: ['des', 'der', 'des', 'der'],
});

/** What ein, kein and mein add (ein has no plural). */
const EIN_ENDINGS = table({
  nominative: ['', 'e', '', 'e'],
  accusative: ['en', 'e', '', 'e'],
  dative: ['em', 'er', 'em', 'en'],
  genitive: ['es', 'er', 'es', 'er'],
});

/** An adjective after der (weak), after ein (mixed), and with no article (strong). */
const WEAK = table({
  nominative: ['e', 'e', 'e', 'en'],
  accusative: ['en', 'e', 'e', 'en'],
  dative: ['en', 'en', 'en', 'en'],
  genitive: ['en', 'en', 'en', 'en'],
});
const MIXED = table({
  nominative: ['er', 'e', 'es', 'en'],
  accusative: ['en', 'e', 'es', 'en'],
  dative: ['en', 'en', 'en', 'en'],
  genitive: ['en', 'en', 'en', 'en'],
});
const STRONG = table({
  nominative: ['er', 'e', 'es', 'e'],
  accusative: ['en', 'e', 'es', 'e'],
  dative: ['em', 'er', 'em', 'en'],
  genitive: ['en', 'er', 'en', 'er'],
});

/** The five rungs, in the order they're learned. */
export const ARTICLE_RUNGS = ['definite', 'indefinite', 'weak', 'mixed', 'strong'] as const;
export type ArticleRung = typeof ARTICLE_RUNGS[number];

export const ARTICLE_TITLES: Record<ArticleRung, string> = {
  definite: 'The definite article',
  indefinite: 'ein, kein and mein',
  weak: 'Adjectives after der',
  mixed: 'Adjectives after ein',
  strong: 'Adjectives with no article',
};

export const ARTICLE_SELF_CHECK: Record<ArticleRung, string> = {
  definite: 'Say three nouns from your deck with der, die or das after mit, für and wegen, then check them.',
  indefinite: 'Say three nouns from your deck with ein or kein after mit, für and wegen, then check them.',
  weak: 'Say three nouns from your deck with der and an adjective after mit, für and wegen, then check them.',
  mixed: 'Say three nouns from your deck with ein and an adjective after mit, für and wegen, then check them.',
  strong: 'Say three nouns from your deck with an adjective and no article after mit, für and wegen, then check them.',
};

/** Whether a rung asks an adjective too. */
export const rungHasAdjective = (rung: ArticleRung): boolean => rung !== 'definite' && rung !== 'indefinite';

// ==== Adjectives ====

/** Adjectives that never take an ending (lila, rosa, prima), and a city's (Berliner). */
const UNDECLINED = new Set(['lila', 'rosa', 'prima', 'extra', 'super', 'klasse', 'orange', 'beige', 'oliv']);

/**
 * The stem an adjective's endings go on, or undefined for one that takes none or isn't one word: hoch is hoh-, dunkel
 * dunkl-, teuer teur-, sauer saur-, and one ending in -e takes only what follows it (müde, müde-n).
 */
export function adjectiveStem(adjective: string): string | undefined {
  const a = adjective.trim();
  if (!a || /\s/.test(a) || !/^[a-zäöüß]+$/.test(a) || UNDECLINED.has(a) || /a$/.test(a)) return undefined;
  if (a === 'hoch') return 'hoh';
  if (/el$/.test(a)) return a.slice(0, -2) + 'l';
  if (/(eu|au)er$/.test(a)) return a.slice(0, -2) + 'r';
  if (/e$/.test(a)) return a.slice(0, -1);
  return a;
}

/** An adjective with its ending: alt + en is alten; müde + en is müden (the e is the stem's). */
const withEnding = (stem: string, ending: string): string => stem + ending;

// ==== Nouns ====

/** A noun of the learner's, with what the drill needs of it: its gender and each case's form, singular and plural. */
export interface GermanNoun {
  noteId: string;
  entry: string;
  meaning: string;
  gender: Gender;
  forms: Partial<Record<Kase, { singular?: string; plural?: string }>>;
}

const ARTICLE = /^(der|die|das)\s+/i;

/** A note as a German noun the drill can ask: undefined for one with no gender it can name or no case forms. */
export function germanNounOf(n: Note): GermanNoun | undefined {
  if (n.tags.includes(SKILL_TAG)) return undefined;
  const gender = genderOf(htmlToText(n.fields.Gender ?? ''));
  if (!gender) return undefined;
  const forms: GermanNoun['forms'] = {};
  for (const f of formsOf(n).forms) {
    if (!(f.group in DEFINITE) || (f.label !== 'singular' && f.label !== 'plural') || !f.answers[0]) continue;
    const answer = f.answers[0].replace(ARTICLE, '');
    (forms[f.group as Kase] ??= {})[f.label] = answer;
  }
  const entry = headword(n).replace(ARTICLE, '');
  if (!entry || !forms.nominative?.singular) return undefined;
  return { noteId: n.id, entry, meaning: htmlToText(n.fields.Meaning ?? '').replace(/\s+/g, ' ').trim(), gender, forms };
}

// ==== The phrase ====

type Count = 'singular' | 'plural';

/** The determiner a phrase is said with on an indefinite rung: ein, or for a plural (which ein hasn't) kein or mein. */
const POSSESSIVES = ['ein', 'kein', 'mein'] as const;
type Determiner = typeof POSSESSIVES[number];

/** A noun phrase in a case: "dem alten Mann", "einem Kind", "alten Freunden". Undefined where the noun lacks that form. */
export function phrase(rung: ArticleRung, noun: GermanNoun, number: Count, kase: Kase, adjectiveStemOf?: string, determiner: Determiner = 'ein'): string | undefined {
  const form = noun.forms[kase]?.[number];
  if (!form) return undefined;
  const slot: Slot = number === 'plural' ? 'pl' : noun.gender;
  const words: string[] = [];
  if (rung === 'definite' || rung === 'weak') words.push(DEFINITE[kase][slot]);
  if (rung === 'indefinite' || rung === 'mixed') {
    if (slot === 'pl' && determiner === 'ein') return undefined;
    words.push(determiner + EIN_ENDINGS[kase][slot]);
  }
  if (rungHasAdjective(rung)) {
    if (!adjectiveStemOf) return undefined;
    words.push(withEnding(adjectiveStemOf, (rung === 'weak' ? WEAK : rung === 'mixed' ? MIXED : STRONG)[kase][slot]));
  }
  words.push(form);
  return words.join(' ');
}

/** The prepositions of Which case, each with the case it takes (a two-way one twice, by its meaning). */
export const PREPOSITIONS = GERMAN_CASES.governors.filter((g) => g.kind === 'preposition').map((g) => ({ word: g.word, meaning: g.meaning, kase: g.case as Kase }));

const CASES: Kase[] = ['nominative', 'accusative', 'dative', 'genitive'];
/** The ones a preposition takes, in the order they're taught. */
const ASKED_CASES: readonly Kase[] = ['accusative', 'dative', 'genitive'];

/** Prepositions listed twice, one case for motion and one for location (in, auf, an): which one a question asks goes by its meaning. */
const TWO_WAY = new Set(PREPOSITIONS.filter((p, i) => PREPOSITIONS.findIndex((q) => q.word === p.word) !== i).map((p) => p.word));

/** A word for the person: a preposition "takes the dative", and a two-way one with the meaning that takes it ("in, meaning into, takes the accusative"). */
export const takesLine = (word: string, kase: Kase, meaning?: string): string =>
  TWO_WAY.has(word) && meaning ? `${word}, meaning ${meaning}, takes the ${kase}.` : `${word} takes the ${kase}.`;

/** `items` in a random order (Fisher-Yates). */
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * A round of `count` questions for a rung: each a preposition and a phrase of one of the learner's nouns (and adjectives),
 * shown as the dictionary gives it ("mit + der alte Mann"), asked in the preposition's case. Each from a different noun
 * where there are enough, the prepositions and the cases mixed. The phrase in the other cases are its `otherForms`, named
 * by case, so a wrong answer can say which case it was. `cases`: the ones taught so far (phraseGroups.ts), or every one.
 */
export function articleQuestions(rung: ArticleRung, nouns: readonly GermanNoun[], adjectives: readonly string[], random: () => number = Math.random, count = 4, cases: readonly string[] = ASKED_CASES): TenseQuestion[] {
  const stems = adjectives.flatMap((a) => { const s = adjectiveStem(a); return s ? [{ a, s }] : []; });
  if (!nouns.length || (rungHasAdjective(rung) && !stems.length)) return [];
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
  // A case each in turn (accusative, dative, genitive), so a round isn't all datives.
  const byCase = ASKED_CASES.filter((k) => cases.includes(k)).map((k) => PREPOSITIONS.filter((p) => p.kase === k));
  if (!byCase.length) return [];
  const order = shuffled(nouns, random);
  const out: TenseQuestion[] = [];
  for (let tries = 0; out.length < count && tries < count * 12; tries++) {
    // A different noun each where there are enough.
    const noun = order[(out.length + Math.floor(tries / count)) % order.length];
    const prep = pick(byCase[(out.length + tries) % byCase.length]);
    const number: Count = random() < 0.3 && noun.forms.nominative?.plural ? 'plural' : 'singular';
    const determiner: Determiner = number === 'plural' ? pick(['kein', 'mein'] as const) : pick(POSSESSIVES);
    const adj = stems.length ? pick(stems) : undefined;
    const say = (k: Kase) => phrase(rung, noun, number, k, adj?.s, determiner);
    const shown = say('nominative');
    const answer = say(prep.kase);
    if (!shown || !answer || out.some((q) => q.answers[0] === answer)) continue;
    const otherForms = CASES.filter((k) => k !== prep.kase).flatMap((k) => { const t = say(k); return t && t !== answer ? [{ text: t, name: k }] : []; });
    out.push({
      noteId: noun.noteId,
      entry: `${prep.word} + ${shown}`,
      meaning: prep.meaning,
      key: `${rung}|${prep.word}|${prep.kase}|${number}|${adj?.a ?? ''}|${determiner}|${noun.noteId}`,
      tense: prep.kase,
      person: number,
      answers: [answer],
      otherForms,
      irregular: false,
      prompt: `${prep.word} + ${shown}`,
      takes: takesLine(prep.word, prep.kase, prep.meaning),
    });
  }
  return shuffled(out, random);
}

// ==== The learner's words ====

/** Nouns an article card needs before it starts, and adjectives an adjective rung does; and the fewest it keeps going with. */
export const ARTICLE_MIN_NOUNS = 3;
export const ARTICLE_KEEP_NOUNS = 2;
export const ARTICLE_MIN_ADJECTIVES = 2;

/** What a rung waits for, said for a person, or undefined when it has enough. `running`: released already. */
export function articleMissing(rung: ArticleRung, nouns: readonly GermanNoun[], adjectives: readonly string[], running: boolean): string | undefined {
  const have = nouns.filter((n) => n.forms.dative?.singular && n.forms.accusative?.singular && n.forms.genitive?.singular).length;
  const parts: string[] = [];
  if (have < (running ? ARTICLE_KEEP_NOUNS : ARTICLE_MIN_NOUNS)) {
    const more = ARTICLE_MIN_NOUNS - have;
    parts.push(`${more} more ${more === 1 ? 'noun' : 'nouns'} with their cases filled in`);
  }
  const adjectiveCount = adjectives.filter((a) => adjectiveStem(a)).length;
  if (rungHasAdjective(rung) && adjectiveCount < (running ? 1 : ARTICLE_MIN_ADJECTIVES)) {
    const more = ARTICLE_MIN_ADJECTIVES - adjectiveCount;
    parts.push(`${more} more ${more === 1 ? 'adjective' : 'adjectives'} tagged as a quality`);
  }
  return parts.length ? parts.join(' and ') : undefined;
}

/** The learner's German nouns among the words with Forms lines (`tenseVerbs`, which keeps each note). */
export const germanNouns = (words: readonly Pick<TenseVerb, 'note'>[]): GermanNoun[] => words.flatMap((w) => { const n = w.note && germanNounOf(w.note); return n ? [n] : []; });

/** The learner's adjectives: their words tagged as a quality (`cat::quality`), as the frames read them. */
export const qualityWords = (fillers: readonly Pick<FrameFiller, 'text' | 'categories'>[]): string[] => fillers.filter((f) => f.categories.includes('quality')).map((f) => f.text);
