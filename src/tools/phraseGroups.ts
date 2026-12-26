import type { Language } from '../reader/api';
import { phrase, type ArticleRung, type GermanNoun, type Kase } from './german/declension';
import { isPhrases, phraseTense, rungOf } from './lessonKeys';
import { INDEFINITE } from './norwegian/definitePhrases';
import type { TenseGroups, VerbGroup } from './verbRules';

/**
 * The lessons of the articles and adjectives drill (adjectiveDrills.ts), a case at a time: what der, die and das become in
 * the dative, how a Polish adjective ends in the genitive. A lesson's group is a case, taught in the order its language's
 * cases are, and its table has a row for each kind of noun and a column for each case known (the owner's choice from a mock,
 * 26 December 2026). The practice uses phrases of the deck's own words (phraseLessons.ts). Norwegian has one more like them, on
 * "the big ..." (norwegian/definitePhrases.ts).
 */

/** What a lesson's phrases are given in: as the dictionary has them, or Norwegian's "en stor bil". */
export const phraseBase = (language: Language): string => (language === 'nb' ? INDEFINITE : 'nominative');

/** The kinds of noun a table has a row for, and one of them: "masculine", Mann. */
export interface PhraseRow { head: string; noun: string; /** Its phrase in each case, a word to a line; the noun too, where it changes. */ forms: Readonly<Record<string, readonly string[]>> }
interface Rung { rows: readonly PhraseRow[]; /** What the words are built on, so their endings can be picked out. */ stems: readonly string[] }

// ==== German ====

const german = (entry: string, gender: GermanNoun['gender'], one: string, many = ''): GermanNoun => {
  const cases: readonly Kase[] = ['nominative', 'accusative', 'dative', 'genitive'];
  const [singular, plural] = [one.split(' '), many.split(' ')];
  return { noteId: '', entry, meaning: '', gender, forms: Object.fromEntries(cases.map((k, i) => [k, { singular: singular[i], ...(plural[i] ? { plural: plural[i] } : {}) }])) };
};
const PEOPLE = [german('Mann', 'm', 'Mann Mann Mann Mannes'), german('Frau', 'f', 'Frau Frau Frau Frau'), german('Kind', 'n', 'Kind Kind Kind Kindes', 'Kinder Kinder Kindern Kinder')];
const FOOD = [german('Fisch', 'm', 'Fisch Fisch Fisch Fisches'), german('Milch', 'f', 'Milch Milch Milch Milch'), german('Ei', 'n', 'Ei Ei Ei Eies', 'Eier Eier Eiern Eier')];
const BREAD = german('Brot', 'n', 'Brot Brot Brot Brotes');

function germanRung(rung: ArticleRung, [m, f, n]: readonly GermanNoun[], neuter: GermanNoun, adjective?: string): Rung {
  const row = (head: string, noun: GermanNoun, number: 'singular' | 'plural'): PhraseRow => {
    const bare = noun.forms.nominative![number]!;
    return {
      head, noun: bare,
      forms: Object.fromEntries((['nominative', 'accusative', 'dative', 'genitive'] as const).map((k) => {
        const words = phrase(rung, noun, number, k, adjective, number === 'plural' ? 'kein' : 'ein')!.split(' ');
        return [k, words.at(-1) === bare ? words.slice(0, -1) : words];
      })),
    };
  };
  return { rows: [row('masculine', m, 'singular'), row('feminine', f, 'singular'), row('neuter', neuter, 'singular'), row('plural', n, 'plural')], stems: ['d', 'ein', 'kein', ...(adjective ? [adjective] : [])] };
}

const GERMAN: Record<ArticleRung, { name: string; rules: Record<'accusative' | 'dative' | 'genitive', string>; rung: Rung }> = {
  definite: {
    name: 'der, die, das',
    rung: germanRung('definite', PEOPLE, PEOPLE[2]),
    rules: {
      accusative: 'Only the masculine changes: der becomes den. A few masculine nouns add -n or -en in every case but the nominative: der Student, den Studenten.',
      dative: 'der and das become dem, die becomes der, and the plural is den. A plural noun adds -n too, unless it ends in -n or -s.',
      genitive: 'der and das become des, and die becomes der, in the plural too. Most masculine and neuter nouns add -s or -es: des Vaters, des Kindes.',
    },
  },
  indefinite: {
    name: 'ein, kein, mein',
    rung: germanRung('indefinite', PEOPLE, PEOPLE[2]),
    rules: {
      accusative: 'Only the masculine changes: ein becomes einen. kein and mein take the same endings as ein, and they have a plural: keine, meine.',
      dative: 'The endings are those of dem, der and den: einem with a masculine or neuter noun, einer with a feminine one, and keinen in the plural.',
      genitive: 'The endings are those of des and der: eines with a masculine or neuter noun, einer with a feminine one, and keiner in the plural.',
    },
  },
  weak: {
    name: 'adjectives after der',
    rung: germanRung('weak', PEOPLE, PEOPLE[2], 'alt'),
    rules: {
      accusative: 'After den the adjective ends in -en. After die and das it ends in -e, and in the plural in -en, the same as in the nominative.',
      dative: 'After dem, der and den the adjective always ends in -en.',
      genitive: 'After des and der the adjective always ends in -en.',
    },
  },
  mixed: {
    name: 'adjectives after ein',
    rung: germanRung('mixed', PEOPLE, PEOPLE[2], 'alt'),
    rules: {
      accusative: 'After einen the adjective ends in -en. The others end as they do in the nominative: eine alte Frau, ein altes Kind, keine alten Kinder.',
      dative: 'After einem, einer and keinen the adjective always ends in -en.',
      genitive: 'After eines, einer and keiner the adjective always ends in -en.',
    },
  },
  strong: {
    name: 'adjectives with no article',
    rung: germanRung('strong', FOOD, BREAD, 'frisch'),
    rules: {
      accusative: 'With no article, the adjective takes the ending the article would have shown. den gives -en, die gives -e, and das gives -es.',
      dative: 'The adjective takes the endings of dem, der and den: -em with a masculine or neuter noun, -er with a feminine one, and -en in the plural.',
      genitive: "With a feminine noun and in the plural the ending is -er, from der. With a masculine or neuter noun it's -en, since the noun's own -s shows the case.",
    },
  },
};

// ==== Polish, Russian, Greek ====

/** A table's rows: each kind of noun, one of them, and its forms in the order of `cases`. Words of a form are joined with +. */
const rows = (cases: string, list: readonly (readonly [head: string, noun: string, forms: string])[]): PhraseRow[] =>
  list.map(([head, noun, forms]) => ({ head, noun, forms: Object.fromEntries(cases.split(' ').map((k, i) => [k, forms.split(' ')[i].split('+')])) }));

interface Declined { rules: Readonly<Record<string, string>>; rung: Rung }
const POLISH_CASES = 'nominative accusative genitive locative instrumental dative';
const RUSSIAN_CASES = 'nominative accusative genitive prepositional instrumental dative';
const DECLINED: Partial<Record<Language, Record<'singular' | 'plural', Declined>>> = {
  pl: {
    singular: {
      rung: {
        stems: ['duż'],
        rows: rows(POLISH_CASES, [
          ['masculine', 'telefon', 'duży duży dużego dużym dużym dużemu'],
          ['masculine, alive', 'ptak', 'duży dużego dużego dużym dużym dużemu'],
          ['feminine', 'kobieta', 'duża dużą dużej dużej dużą dużej'],
          ['neuter', 'okno', 'duże duże dużego dużym dużym dużemu'],
        ]),
      },
      rules: {
        accusative: "With a feminine noun the ending is -ą. With a masculine noun for a person or an animal it's -ego. With a thing or a neuter noun the adjective stays as it is.",
        genitive: "With a masculine or neuter noun the ending is -ego, and with a feminine noun it's -ej. After k and g an i goes in: wysoki, wysokiego.",
        locative: "With a masculine or neuter noun the ending is -ym, or -im after k and g. With a feminine noun it's -ej, the same as in the genitive.",
        instrumental: "With a masculine or neuter noun it's the same as in the locative. With a feminine noun it's -ą, the same as in the accusative.",
        dative: "With a masculine or neuter noun the ending is -emu, and with a feminine noun it's -ej, the same as in the genitive.",
      },
    },
    plural: {
      rung: { stems: ['duż'], rows: rows(POLISH_CASES, [['men', 'studenci', 'duzi dużych dużych dużych dużymi dużym'], ['all others', 'telefony', 'duże duże dużych dużych dużymi dużym']]) },
      rules: {
        accusative: "With a noun for men the ending is -ych, and with all others it's -e. After k and g they're -ich and -ie: wysokich, wysokie.",
        genitive: 'The ending is -ych with every noun, or -ich after k and g.',
        locative: "It's the same as in the genitive: -ych, or -ich after k and g.",
        instrumental: 'The ending is -ymi with every noun, or -imi after k and g.',
        dative: 'The ending is -ym with every noun, or -im after k and g.',
      },
    },
  },
  ru: {
    singular: {
      rung: {
        stems: ['нов'],
        rows: rows(RUSSIAN_CASES, [
          ['masculine', 'стол', 'новый новый нового новом новым новому'],
          ['masculine, alive', 'кот', 'новый нового нового новом новым новому'],
          ['feminine', 'книга', 'новая новую новой новой новой новой'],
          ['neuter', 'окно', 'новое новое нового новом новым новому'],
        ]),
      },
      rules: {
        accusative: "With a feminine noun the ending is -ую. With a masculine noun for a person or an animal it's -ого. With a thing or a neuter noun the adjective stays as it is.",
        genitive: "With a masculine or neuter noun the ending is -ого, and with a feminine noun it's -ой. In adjectives like хороший and синий they're -его and -ей.",
        prepositional: "With a masculine or neuter noun the ending is -ом, and with a feminine noun it's -ой. In adjectives like хороший and синий they're -ем and -ей.",
        instrumental: "With a masculine or neuter noun the ending is -ым, and with a feminine noun it's -ой. After г, к, х, ж, ш, ч and щ, and in adjectives like синий, -ым is -им.",
        dative: "With a masculine or neuter noun the ending is -ому, and with a feminine noun it's -ой. In adjectives like хороший and синий they're -ему and -ей.",
      },
    },
    plural: {
      rung: { stems: ['нов'], rows: rows(RUSSIAN_CASES, [['things', 'столы', 'новые новые новых новых новыми новым'], ['people, animals', 'коты', 'новые новых новых новых новыми новым']]) },
      rules: {
        accusative: "With a noun for people or animals the ending is -ых, and with things it's -ые. After г, к, х, ж, ш, ч and щ, and in adjectives like синий, they're -их and -ие.",
        genitive: 'The ending is -ых with every noun, or -их after г, к, х, ж, ш, ч and щ and in adjectives like синий.',
        prepositional: "It's the same as in the genitive: -ых, or -их.",
        instrumental: 'The ending is -ыми with every noun, or -ими after г, к, х, ж, ш, ч and щ and in adjectives like синий.',
        dative: 'The ending is -ым with every noun, or -им after г, к, х, ж, ш, ч and щ and in adjectives like синий.',
      },
    },
  },
  el: {
    singular: {
      rung: {
        stems: ['μεγάλ'],
        rows: rows('nominative genitive accusative', [
          ['masculine', 'δρόμος', 'ο+μεγάλος του+μεγάλου τον+μεγάλο'],
          ['feminine', 'πόρτα', 'η+μεγάλη της+μεγάλης την+μεγάλη'],
          ['neuter', 'βιβλίο', 'το+μεγάλο του+μεγάλου το+μεγάλο'],
        ]),
      },
      rules: {
        genitive: "With a masculine or neuter noun the article is του and the adjective ends in -ου. With a feminine noun they're της and -ης, or -ας for an adjective in -α.",
        accusative: 'With a masculine noun the article is τον and the adjective drops its -ς. With a feminine noun only the article changes, to την. With a neuter noun nothing changes.',
      },
    },
    plural: {
      rung: {
        stems: ['μεγάλ'],
        rows: rows('nominative genitive accusative', [
          ['masculine', 'δρόμοι', 'οι+μεγάλοι των+μεγάλων τους+μεγάλους'],
          ['feminine', 'πόρτες', 'οι+μεγάλες των+μεγάλων τις+μεγάλες'],
          ['neuter', 'βιβλία', 'τα+μεγάλα των+μεγάλων τα+μεγάλα'],
        ]),
      },
      rules: {
        genitive: 'The article is των and the adjective ends in -ων, with every noun.',
        accusative: "With a masculine noun they're τους and -ους. With a feminine noun only the article changes, to τις. With a neuter noun nothing changes.",
      },
    },
  },
};

// ==== As lessons ====

/** A case's lesson, as a group of its rung's: its phrases come from the deck's words (phraseLessons.ts), so it has no rule for making one. */
const caseGroup = (kase: string, name: string, rule: string, plural: boolean): VerbGroup =>
  ({ id: kase, name, one: '', title: `${kase.charAt(0).toUpperCase()}${kase.slice(1)}${plural ? ' plural' : ''}: ${name}`, rule, models: [], make: () => [] });
const groupsOf = (rules: Readonly<Record<string, string>>, name: string, plural = false): VerbGroup[] => Object.entries(rules).map(([kase, rule]) => caseGroup(kase, name, rule, plural));

export const PHRASE_GROUPS: Partial<Record<Language, TenseGroups>> = {
  de: Object.fromEntries(Object.entries(GERMAN).map(([rung, { name, rules }]) => [phraseTense(rung), groupsOf(rules, name)])),
  ...Object.fromEntries(Object.entries(DECLINED).map(([language, rungs]) => [language, Object.fromEntries(Object.entries(rungs).map(([rung, { rules }]) => [phraseTense(rung), groupsOf(rules, 'adjectives', rung === 'plural')]))])),
};

/** The table a rung's lessons show, or undefined for anything else. */
export const phraseRung = (language: Language, tense: string): Rung | undefined =>
  (!isPhrases(tense) ? undefined : language === 'de' ? GERMAN[rungOf(tense) as ArticleRung]?.rung : DECLINED[language]?.[rungOf(tense) as 'singular' | 'plural']?.rung);
