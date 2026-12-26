import { TENSE_LADDERS } from '../src/tools/tenseCards';
import { COURSES } from '../src/tools/courses';
import { CASE_LANGUAGES } from '../src/tools/cases';
import { FRAME_PATTERNS } from '../src/tools/frames';
import type { Language } from '../src/reader/api';
import { LANGUAGES } from '../src/reader/languages';
import { hash, seeded, type WordTraits } from './learner';
import { FRENCH_WORD_FACTS } from './frenchWords';
import { GERMAN_WORD_FACTS } from './germanWords';
import { GREEK_WORD_FACTS } from './greekWords';
import { NORWEGIAN_WORD_FACTS } from './norwegianWords';
import { RUSSIAN_WORD_FACTS } from './russianWords';
import { SPANISH_WORD_FACTS } from './spanishWords';
import { THAI_WORD_FACTS } from './thaiWords';
import { WORD_FACTS, type WordFacts } from './words';

/** The languages whose course words have their facts written down: a course can only be checked (course.ts) for one of these. */
const FACTS: Partial<Record<Language, ReadonlyMap<string, WordFacts>>> = { pl: WORD_FACTS, th: THAI_WORD_FACTS, ru: RUSSIAN_WORD_FACTS, es: SPANISH_WORD_FACTS, fr: FRENCH_WORD_FACTS, de: GERMAN_WORD_FACTS, el: GREEK_WORD_FACTS, nb: NORWEGIAN_WORD_FACTS };

/** What's written down of a course's words, by entry, or undefined for a language with no course. */
export const wordFactsFor = (language: Language): ReadonlyMap<string, WordFacts> | undefined => FACTS[language];

/**
 * Every word the learner can add, as a note Franki would write: an Omnilanguage note with its tags and its forms filled
 * in, as Words to add fills them. The forms are placeholders ("kawa~genitive·singular"), since Franki only looks at which
 * lines are there to decide what a word fits, and the learner never reads them. So a run can't say whether a form is right.
 */
export interface SimWord extends WordTraits {
  entry: string;
  tags: string[];
  fields: Record<string, string>;
}

/** The Forms lines a language's frames, tenses and cases ask for, so every word has what a filled-in note has. */
function formLabels(language: Language): { verb: string[]; noun: string[]; adjective: string[] } {
  const verb = new Set<string>();
  const noun = new Set<string>();
  const verbish = (label: string) => (TENSE_LADDERS[language] ?? []).includes(label.split(' · ')[0]);
  for (const p of Object.values(FRAME_PATTERNS[language] ?? {})) if (p?.form) (verbish(p.form) ? verb : noun).add(p.form);
  for (const t of TENSE_LADDERS[language] ?? []) for (const who of ['ja', 'ty', 'on', 'my', 'oni']) verb.add(`${t} · ${who}`);
  for (const c of ['nominative', ...(CASE_LANGUAGES[language]?.cases ?? [])]) for (const n of ['singular', 'plural']) noun.add(`${c} · ${n}`);
  const adjective = ['nominative', 'genitive', 'accusative', 'instrumental', 'locative', 'dative']
    .flatMap((c) => ['masculine', 'feminine', 'neuter', 'plural'].map((g) => `${c} · ${g}`));
  return { verb: [...verb], noun: [...noun], adjective };
}

const POS: Record<WordFacts['kind'], string> = { noun: 'noun', verb: 'verb', adjective: 'adjective', other: 'adverb' };

function word(language: Language, labels: ReturnType<typeof formLabels>, entry: string, meaning: string, facts: WordFacts): SimWord {
  const tags = [
    `cat::${facts.category ?? 'none'}`,
    ...(facts.english ? [`en::${facts.english}`] : []),
    ...(facts.aspect ? [facts.aspect] : []),
    ...(facts.transitive ? ['trans'] : []),
    ...(facts.withIt ? ['eng::do_it'] : []),
    ...(facts.said ? ['eng::do_a_thing'] : []),
  ];
  // A noun with only a plural (брюки) has no gender in its note and no singular in its forms.
  const onlyPlural = facts.kind === 'noun' && !facts.gender && language !== 'th';
  const lines = facts.kind === 'other' ? [] : labels[facts.kind].filter((l) => !(onlyPlural && l.endsWith(' · singular')));
  // Word to meaning always; meaning to word for one the learner would say; listening for the everyday two in five (Words to add's own choice, `say` and `hear`).
  const hears = hash(`hear ${entry}`) % 5 < 2;
  return {
    id: entry, entry, cognate: facts.cognate, set: facts.set, tags,
    fields: {
      Entry: entry, Meaning: meaning, PartOfSpeech: POS[facts.kind], Gender: facts.gender ?? '', Language: LANGUAGES[language].name.toLowerCase(),
      Forms: lines.map((l, i) => `${l}: ${entry}~${i}`).join('\n'), ...(facts.classifier ? { Classifier: facts.classifier } : {}), GenerateReverse: 'y', ...(hears ? { GenerateAudioCard: 'y' } : {}),
    },
  };
}

/** Facts for a common word the course doesn't have: those of a course word drawn at random, so words past the course are of the same mix. */
function sampled(entry: string, rank: number): WordFacts {
  // The very commonest words the course lacks are the small ones (się, by, swój).
  if (rank < 150) return { kind: 'other', cognate: false };
  const all = [...WORD_FACTS.values()].filter((f) => f.kind !== 'other');
  const { set: _set, ...facts } = all[Math.floor(seeded(hash(`facts ${entry}`))() * all.length)];
  return facts;
}

/** The words of `language` the learner can add: its course's, then the most common ones (`common`, most common first). */
export function wordList(language: Language, common: readonly string[], limit = 4000): Map<string, SimWord> {
  const labels = formLabels(language);
  const out = new Map<string, SimWord>();
  const course = new Map((COURSES[language] ?? []).flatMap((u) => u.words.map(([w, m]) => [w, m] as const)));
  common.slice(0, limit).forEach((entry, rank) => {
    const known = FACTS[language]?.get(entry);
    out.set(entry, word(language, labels, entry, course.get(entry) ?? `meaning of ${entry}`, known ?? sampled(entry, rank)));
  });
  for (const [entry, meaning] of course) if (!out.has(entry)) out.set(entry, word(language, labels, entry, meaning, FACTS[language]?.get(entry) ?? sampled(entry, 1000)));
  return out;
}

/** A word a skill card brings with it (a number, a month): its near twins are the rest of its list. */
export function skillWordTraits(entry: string, partOfSpeech: string, meaning: string): WordTraits {
  const facts = WORD_FACTS.get(entry);
  if (facts) return { id: entry, cognate: facts.cognate, set: facts.set };
  const set = partOfSpeech === 'numeral' ? 'numbers'
    : /^(January|February|March|April|May|June|July|August|September|October|November|December)$/.test(meaning) ? 'months'
      : /day$/.test(meaning) ? 'weekdays' : undefined;
  return { id: entry, cognate: false, ...(set ? { set } : {}) };
}
