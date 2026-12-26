import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { pastParticiple, presentParticiple, simplePast, thirdPerson } from './englishVerbs';
import { beforeBlank, formNote, namesWhole, spokenPerson, taughtName } from './formAsk';
import { englishPerson } from './personLabels';
import type { TenseQuestion } from './tenseCards';

/**
 * How a conjugation question is put to the learner: an English sentence to say ("He tried hard.") over the person and a
 * blank, or the blank alone where the English can't be written reliably. A command and a Japanese form have no person to
 * print, so their blank stands alone. A case, an adjective or a drill with its own prompt keeps its own wording.
 */
export interface TenseCue {
  /** "French past (passé composé)". */
  label: string;
  /** What is printed before the blank: "il", "εγώ θα", "que él". Nothing for a command or a Japanese form. */
  before?: string;
  /** The person as the language writes it, and what that means: "il", "he". Nothing for a Japanese form. */
  who?: string;
  whoEnglish?: string;
  /** "He tried hard.", where it can be written from the verb's meaning. */
  english?: string;
  /** What to type, where it's more than the verb (`formNote`). */
  note?: string;
}

type Cued = Pick<TenseQuestion, 'tense' | 'person' | 'meaning' | 'prompt' | 'entry' | 'answers'>;

interface Subject { word: string; be: 'am' | 'is' | 'are'; was: 'was' | 'were'; has: 'have' | 'has'; third: boolean; singular: boolean; own: string; self: string; them: string }

const they = { be: 'are', was: 'were', has: 'have', third: false, singular: false } as const;
const he = { be: 'is', was: 'was', has: 'has', third: true, singular: true } as const;

const SUBJECTS: Readonly<Record<string, Subject>> = {
  I: { word: 'I', be: 'am', was: 'was', has: 'have', third: false, singular: true, own: 'my', self: 'myself', them: 'me' },
  you: { ...they, word: 'You', singular: true, own: 'your', self: 'yourself', them: 'you' },
  he: { ...he, word: 'He', own: 'his', self: 'himself', them: 'him' },
  she: { ...he, word: 'She', own: 'her', self: 'herself', them: 'her' },
  it: { ...he, word: 'It', own: 'its', self: 'itself', them: 'it' },
  we: { ...they, word: 'We', own: 'our', self: 'ourselves', them: 'us' },
  'you, plural': { ...they, word: 'You all', own: 'your', self: 'yourselves', them: 'you all' },
  they: { ...they, word: 'They', own: 'their', self: 'themselves', them: 'them' },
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
    case 'conditional': case 'subjunctive II': return `would ${phrase}`;
    case 'progressive': return `${s.be} ${presentParticiple(phrase)}`;
    default: return undefined;
  }
}

/** A verb's first sense with `s` in it ("do my best"), or undefined where it can't be put in a sentence. */
function phraseFor(meaning: string, s: Subject): string | undefined {
  const sense = firstSense(meaning);
  if (!sense || DANGLING.test(sense) || (s.singular && /\b(?:each other|one another)\b/i.test(sense))) return undefined;
  return sense.replace(/\bone's\b/g, s.own).replace(/\boneself\b/g, s.self);
}

/** A subjunctive is learned after que or να, so its English is what follows a verb of wanting. */
const WANTED = ['present subjunctive', 'subjunctive'];

function englishSentence(language: Language, q: Cued, s: Subject): string | undefined {
  const phrase = phraseFor(q.meaning, s);
  if (!phrase) return undefined;
  if (q.tense === 'imperative') return `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}!`;
  if (WANTED.includes(q.tense)) return `They want ${s.them} to ${phrase}.`;
  const verb = said(language, q.tense, phrase, s);
  return verb ? `${s.word} ${verb.trim()}.` : undefined;
}

/** A Japanese form in English, as "I" would say it. Its て form says nothing on its own, so it has none. */
function japaneseSentence(q: Cued): string | undefined {
  const phrase = phraseFor(q.meaning, SUBJECTS.I);
  if (!phrase) return undefined;
  const past = q.tense === 'past' || q.person.includes('past');
  const plain = said('ja', past ? 'past' : 'present', phrase, SUBJECTS.I)?.trim();
  switch (q.tense) {
    case 'polite': case 'past': case 'negative':
      if (q.tense !== 'negative' && !q.person.includes('negative')) return `I ${plain}.`;
      return /^be /i.test(phrase) ? `I ${past ? 'was' : 'am'} not ${phrase.slice(3)}.` : `I ${past ? "didn't" : "don't"} ${phrase}.`;
    case 'desire': return `I ${q.person === 'negative' ? "don't want" : past ? 'wanted' : 'want'} to ${phrase}.`;
    case 'volitional': return `Let's ${phrase}.`;
    case 'conditional': return `If I ${plain}…`;
    case 'causative': return `I make them ${phrase}.`;
    default: return undefined;
  }
}

export function tenseCue(language: Language, q: Cued): TenseCue | undefined {
  if (q.prompt) return undefined;
  const label = `${LANGUAGES[language].name} ${taughtName(language, q.tense, q.person)}`;
  if (language === 'ja' && namesWhole(language, q.tense, q.person)) {
    const english = japaneseSentence(q);
    return { label, ...(english ? { english } : {}) };
  }
  const whoEnglish = englishPerson(language, q.person);
  if (!whoEnglish) return undefined;
  const subject = SUBJECTS[whoEnglish.startsWith('I,') ? 'I' : whoEnglish.startsWith('they,') ? 'they' : whoEnglish];
  const english = subject && englishSentence(language, q, subject);
  const note = formNote(language, q);
  const command = q.tense === 'imperative';
  return {
    label,
    ...(command ? {} : { before: beforeBlank(language, q.tense, q.person) }),
    who: spokenPerson(q.person),
    whoEnglish: command ? 'said to one person' : whoEnglish,
    ...(english ? { english } : {}),
    ...(note ? { note } : {}),
  };
}

/** Who a question is asked of, where the English doesn't say it: "I, a man" under "I wrote.", or with no English at all. */
export const cueWho = (cue: TenseCue): string | undefined =>
  (!cue.english || !cue.before || /, (?:a|no) /.test(cue.whoEnglish ?? '') ? cue.whoEnglish : undefined);

/** A question in one line, for the Last answer line and a missed form: "il + crever". A form with no person is named: "食べる, polite past". */
export function tenseLine(language: Language | undefined, q: Cued): string | undefined {
  const cue = language && tenseCue(language, q);
  if (!cue) return undefined;
  return cue.before ? `${cue.before} + ${q.entry}` : `${q.entry}, ${taughtName(language, q.tense, q.person)}`;
}
