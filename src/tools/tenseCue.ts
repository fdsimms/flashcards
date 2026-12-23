import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { pastParticiple, presentParticiple, simplePast, thirdPerson } from './englishVerbs';
import { englishPerson } from './personLabels';
import { tenseTitle, type TenseQuestion } from './tenseCards';

/**
 * How a conjugation question is put to the learner: an English sentence to say ("He tried hard.") over the person and a
 * blank, or the blank alone where the English can't be written reliably. Only a question asked of a person has a cue;
 * a case, an adjective, a Japanese form or a drill with its own prompt keeps its own wording.
 */
export interface TenseCue {
  /** "French past (passé composé)". */
  label: string;
  /** The person as the language writes it: "il", "ja". */
  who: string;
  /** What that means: "he". */
  whoEnglish: string;
  /** "He tried hard.", where it can be written from the verb's meaning. */
  english?: string;
}

type Cued = Pick<TenseQuestion, 'tense' | 'person' | 'meaning' | 'prompt'>;

/** A tense as the label names it, where the plain name would mislead: French's everyday past is its "perfect". */
const LABELS: Partial<Record<Language, Readonly<Record<string, string>>>> = { fr: { perfect: 'past (passé composé)' } };

interface Subject { word: string; be: 'am' | 'is' | 'are'; was: 'was' | 'were'; has: 'have' | 'has'; third: boolean; singular: boolean; own: string; self: string }

const they = { be: 'are', was: 'were', has: 'have', third: false, singular: false } as const;
const he = { be: 'is', was: 'was', has: 'has', third: true, singular: true } as const;

const SUBJECTS: Readonly<Record<string, Subject>> = {
  I: { word: 'I', be: 'am', was: 'was', has: 'have', third: false, singular: true, own: 'my', self: 'myself' },
  you: { ...they, word: 'You', singular: true, own: 'your', self: 'yourself' },
  he: { ...he, word: 'He', own: 'his', self: 'himself' },
  she: { ...he, word: 'She', own: 'her', self: 'herself' },
  it: { ...he, word: 'It', own: 'its', self: 'itself' },
  we: { ...they, word: 'We', own: 'our', self: 'ourselves' },
  'you, plural': { ...they, word: 'You all', own: 'your', self: 'yourselves' },
  they: { ...they, word: 'They', own: 'their', self: 'themselves' },
};

/** A meaning's first sense as a verb phrase ("try hard"), or undefined when it isn't written "to ...". */
function firstSense(meaning: string): string | undefined {
  const first = meaning.replace(/\([^)]*\)/g, ' ').replace(/^\s*1[.)]\s*/, '').split(/[;,/]|\s\d[.)]\s/)[0].replace(/\s+/g, ' ').trim();
  return /^to \S/i.test(first) ? first.slice(3) : undefined;
}

/** Words a sense can't end on and still make a sentence: "He suffered from." */
const DANGLING = /\s(?:to|from|for|with|at|of|on|about|into|by|against|toward|towards)$/i;

function said(language: Language, tense: string, phrase: string, s: Subject): string | undefined {
  const [first, ...rest] = phrase.split(' ');
  const be = first.toLowerCase() === 'be';
  const after = rest.join(' ');
  switch (tense) {
    case 'present': return be ? [s.be, after].join(' ') : s.third ? thirdPerson(phrase) : phrase;
    case 'preterite': case 'past': return be ? [s.was, after].join(' ') : simplePast(phrase);
    // French and German say what happened with their perfect; the others keep it apart from the simple past.
    case 'perfect':
      if (language === 'fr' || language === 'de') return be ? [s.was, after].join(' ') : simplePast(phrase);
      return `${s.has} ${pastParticiple(phrase)}`;
    case 'imperfect':
      return language === 'el' && !be ? `${s.was} ${presentParticiple(phrase)}` : `used to ${phrase}`;
    case 'pluperfect': return `had ${pastParticiple(phrase)}`;
    case 'future': return `will ${phrase}`;
    case 'conditional': return `would ${phrase}`;
    case 'progressive': return `${s.be} ${presentParticiple(phrase)}`;
    default: return undefined;
  }
}

function englishSentence(language: Language, q: Cued, s: Subject): string | undefined {
  const sense = firstSense(q.meaning);
  if (!sense || DANGLING.test(sense) || (s.singular && /\b(?:each other|one another)\b/i.test(sense))) return undefined;
  const phrase = sense.replace(/\bone's\b/g, s.own).replace(/\boneself\b/g, s.self);
  const verb = said(language, q.tense, phrase, s);
  return verb ? `${s.word} ${verb.trim()}.` : undefined;
}

export function tenseCue(language: Language, q: Cued): TenseCue | undefined {
  if (q.prompt) return undefined;
  const whoEnglish = englishPerson(language, q.person);
  if (!whoEnglish) return undefined;
  const subject = SUBJECTS[whoEnglish.startsWith('I,') ? 'I' : whoEnglish.startsWith('they,') ? 'they' : whoEnglish];
  const english = subject && englishSentence(language, q, subject);
  return {
    label: `${LANGUAGES[language].name} ${LABELS[language]?.[q.tense] ?? tenseTitle(language, q.tense).toLowerCase()}`,
    who: q.person.replace(/ \([mf]\)$/, ''),
    whoEnglish,
    ...(english ? { english } : {}),
  };
}

/** A question in one line, for the Last answer line and a missed form: "il + crever". */
export function tenseLine(language: Language | undefined, q: Cued & { entry: string }): string | undefined {
  const cue = language && tenseCue(language, q);
  return cue ? `${cue.who} + ${q.entry}` : undefined;
}
