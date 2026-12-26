import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { taughtName } from './formAsk';
import { isPhrases, phraseCase } from './lessonKeys';
import type { TenseQuestion } from './tenseCards';

/**
 * The color a tense or a case is asked in: a band at the top of the card, so which form to give is seen before it's read
 * (the owner's choice). A form has one color in every language, and the ones mistaken for each other (preterite and
 * imperfect) are far apart. The theme has each as `formBands` and `formInks`.
 */
export type FormHue = 'slate' | 'orange' | 'blue' | 'teal' | 'indigo' | 'violet' | 'magenta' | 'wine' | 'black' | 'olive';

/** By the Forms line's group. A test holds this to the groups the forms fill writes. */
const HUES: Readonly<Record<string, FormHue>> = {
  present: 'slate',
  preterite: 'orange',
  past: 'orange',
  imperfect: 'blue',
  perfect: 'teal',
  pluperfect: 'indigo',
  future: 'violet',
  conditional: 'magenta',
  subjunctive: 'wine',
  'present subjunctive': 'wine',
  'subjunctive II': 'wine',
  imperative: 'black',
  progressive: 'olive',
  // Japanese's own.
  polite: 'slate',
  'te-form': 'teal',
  negative: 'wine',
  desire: 'olive',
  volitional: 'violet',
  causative: 'indigo',
  // The cases.
  nominative: 'slate',
  genitive: 'orange',
  dative: 'teal',
  accusative: 'magenta',
  instrumental: 'violet',
  locative: 'olive',
  prepositional: 'olive',
  vocative: 'blue',
};

export const formHue = (group: string): FormHue | undefined => HUES[group.split(' · ')[0]];

export interface FormBandLook {
  hue: FormHue;
  /** "Spanish preterite". */
  name: string;
}

/** The band for a form: none for a group with no color (a gender, a plural), which keeps its chip. */
export function formBand(language: Language | undefined, group: string, label = ''): FormBandLook | undefined {
  const hue = formHue(group);
  if (!hue) return undefined;
  const name = taughtName(language, group, label);
  return { hue, name: language ? `${LANGUAGES[language].name} ${name}` : name.charAt(0).toUpperCase() + name.slice(1) };
}

/** A lesson's band: its tense's or its case's. The articles' and adjectives' groups are the cases (phraseGroups.ts). */
export const lessonBand = (language: Language, tense: string, group: string): FormBandLook | undefined => formBand(language, isPhrases(tense) ? phraseCase(tense, group) : tense);

/**
 * A typed form question's band. None where the question has a prompt of its own (a preposition and a noun): which case
 * the preposition takes is what's being asked, and the band would say it.
 */
export const questionBand = (language: Language, q: Pick<TenseQuestion, 'tense' | 'person' | 'prompt'>): FormBandLook | undefined =>
  q.prompt ? undefined : formBand(language, q.tense, q.person);
