import type { Language } from '../reader/api';
import { inLesson } from './lessonKeys';
import { groupOf as verbGroupOf, lessonOf } from './verbGroups';
import { isInDeck } from '../core/deckTree';
import { htmlToText } from '../core/html';
import { isSettled } from '../core/progress';
import { SKILL_TAG } from '../core/skillTag';
import { checkAnswer, answerReading, formGiven, formsOf, headword, otherAnswers, sentenceFor, weakForms, type FormPrompt, type PracticeRecord, type Verdict, type WordForm } from '../core/forms';
import { nudgeFor, type Nudge } from '../core/secondTry';
import { isAdjective } from '../core/nounAnswer';
import { closest, compareTypedAnswer, type TypedComparison } from '../core/typedCompare';
import type { Card, Note } from '../core/types';
import { alsoSaid, formLead, isReflexive, spokenPerson, tenseName } from './formAsk';
import { FORM_LABELS } from './frames';

/**
 * Tense cards: one skill card per tense of a language (the present, the preterite), whose drill asks `TENSE_QUESTIONS`
 * forms of verbs the learner knows, typed. A language's tenses come one at a time, in the order they're usually learned
 * (`TENSE_LADDERS`), each once the one before has settled, as a time or date ladder does. Each showing asks a few verbs
 * the learner's word cards have settled, the forms they missed lately first, and always one regular verb where there is
 * one, so the pattern most verbs follow is asked as well as the exceptions. Nothing here rates: what the learner typed
 * suggests a rating (`tenseRating`), and the learner's tap is what reaches FSRS.
 */

export const TENSE_STEP_PREFIX = 'tense-';
export const TENSE_QUESTIONS = 3;
/** How many forms a verb card asks (verbCards.ts). Here, beside the tense card's, so skills.ts needn't import verbCards. */
export const VERB_QUESTIONS = 3;

/** The group in a Forms line's key ("preterite · yo": preterite), which a tense card is named for. */
export const groupOf = (key: string): string => key.split(' · ')[0];

/**
 * Each language's tenses, in the order they're learned: the groups its `FORM_LABELS` name, so a tense card can only ask
 * lines the forms fill writes (a test holds the two to each other).
 */
export const TENSE_LADDERS: Partial<Record<Language, readonly string[]>> = {
  es: ['present', 'preterite', 'imperfect', 'perfect', 'imperative', 'future', 'progressive', 'conditional', 'present subjunctive'],
  fr: ['present', 'perfect', 'imperfect', 'future', 'imperative', 'conditional', 'subjunctive'],
  de: ['present', 'perfect', 'past', 'imperative', 'subjunctive II'],
  pl: ['present', 'past', 'imperative'],
  ru: ['present', 'past', 'future', 'imperative'],
  el: ['present', 'past', 'imperfect', 'future', 'subjunctive', 'perfect', 'pluperfect'],
  nb: ['present', 'past', 'perfect', 'imperative'],
  ja: ['polite', 'te-form', 'past', 'negative', 'desire', 'volitional', 'conditional', 'causative'],
};

/** How a tense is named on its card: "Present subjunctive", "Te-form", Greek's "Simple past". */
export const tenseTitle = (language: Language, tense: string): string => {
  const name = tenseName(language, tense);
  return name.charAt(0).toUpperCase() + name.slice(1);
};

export const tenseStepId = (language: Language, tense: string): string => `${TENSE_STEP_PREFIX}${language}-${tense.replace(/[^\p{L}\p{N}]+/gu, '-')}`;

/** What a tense card asks on Anki on the computer, where there's no drill. */
export const tenseSelfCheck = (language: Language, tense: string): string => `Say three verbs from your deck in the ${tenseName(language, tense)}, each with a different person, then check them.`;

// ==== The perfect, said whole ====

/** The person a perfect or a progressive is asked with, and how its helping verb goes with that person. */
const COMPOUND: Partial<Record<Language, { perfect?: { person: string; aux: (v: CompoundVerb) => string }; progressive?: { person: string; aux: (v: CompoundVerb) => string } }>> = {
  es: { perfect: { person: 'yo', aux: (v) => (v.reflexive ? 'me he' : 'he') }, progressive: { person: 'yo', aux: (v) => (v.reflexive ? 'me estoy' : 'estoy') } },
  fr: { perfect: { person: 'il', aux: (v) => (v.reflexive ? "il s'est" : v.withBe ? 'il est' : 'il a') } },
  de: { perfect: { person: 'ich', aux: (v) => `ich ${v.withBe ? 'bin' : 'habe'}${v.reflexive ? ' mich' : ''}` } },
  nb: { perfect: { person: 'jeg', aux: () => 'jeg har' } },
};

/** French verbs whose perfect is made with être (the ones the learner is likely to meet; a reflexive always is). */
export const ETRE_VERBS: readonly string[] = ['aller', 'venir', 'arriver', 'partir', 'entrer', 'sortir', 'monter', 'descendre', 'naître', 'mourir', 'rester', 'tomber', 'retourner', 'rentrer', 'revenir', 'devenir', 'passer', 'parvenir', 'intervenir', 'survenir', 'redescendre', 'remonter', 'repartir', 'ressortir'];

interface CompoundVerb { reflexive: boolean; withBe: boolean }

/** The verb an Entry is, without a reflexive pronoun: "se lever" is lever. */
const bareVerb = (entry: string): string => entry.trim().toLowerCase().replace(/^(se |s'|s’|sich )/, '');

// ==== Choosing the questions ====

/** `items` in a random order (Fisher-Yates). */
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A verb the learner knows, with its Forms lines. `auxiliary` is the note's Auxiliary field (German haben or sein). */
export interface TenseVerb {
  noteId: string;
  entry: string;
  meaning: string;
  forms: readonly WordForm[];
  auxiliary?: string;
  /** The note, for its example sentence with the form taken out (`sentenceFor`). */
  note?: Note;
  /**
   * An adjective, whose Forms lines share their groups with a noun's or a verb's ("genitive · feminine", Japanese
   * "negative · plain"): no tense, case or word card asks it (`verbQuestions`); the adjective drills do (adjectiveDrills.ts).
   */
  adjective?: true;
  /** The lessons it isn't asked in yet, its group's still to come: a verb's tenses, a noun's cases by number (`taughtVerbs`, verbTeaching.ts). */
  untaught?: ReadonlySet<string>;
}

export interface TenseQuestion {
  noteId: string;
  entry: string;
  meaning: string;
  /** The Forms line asked (`WordForm.key`), what the practice history is kept by. */
  key: string;
  tense: string;
  /** Who it's said by ("yo", "ich"), or for Japanese which form ("polite · past" asks "past"). */
  person: string;
  /** The word printed before the blank (`formLead`): Greek's θα, a subjunctive's que. Typed or not, the answer counts. */
  lead?: string;
  /** Accepted answers, the first shown. A perfect's are the helping verb and the participle together ("he tenido"). */
  answers: string[];
  /** The verb's other forms with their names, so typing one is called wrong (never almost) and named ("tenía is imperfect · yo"). */
  otherForms: { text: string; name: string }[];
  irregular: boolean;
  /** The note's example with the form taken out, when it has one that holds it. */
  sentence?: FormPrompt['sentence'];
  /** What the card shows in place of "entry · tense · person" (the German article drill's "mit + der alte Mann"). */
  prompt?: string;
  /** Said before the case a wrong answer was in: "wegen takes the genitive." (the German article drill). */
  takes?: string;
}

/** A verb's question for one of its lines in `tense`: a perfect or progressive is asked whole, with its helping verb. */
function questionOf(language: Language, verb: TenseVerb, form: WordForm, tense: string): TenseQuestion {
  const compound = tense === 'perfect' || tense === 'progressive' ? COMPOUND[language]?.[tense] : undefined;
  const verbForms = verb.forms.filter((f) => !f.key.startsWith('field:'));
  const otherForms = verbForms.filter((f) => f.key !== form.key).flatMap((f) => f.answers.map((text) => ({ text, name: f.key })));
  const lead = formLead(language, tense);
  const base = { noteId: verb.noteId, entry: verb.entry, meaning: verb.meaning, key: form.key, tense, otherForms, irregular: !!form.irregular, ...(lead ? { lead } : {}) };
  if (!compound) {
    // A line of its own person ("preterite · yo"); Greek's perfect and Japanese forms are lines like any other.
    const sentence = verb.note ? sentenceFor(verb.note, form, [...verbForms]) : undefined;
    return { ...base, person: form.label, answers: [...form.answers, ...alsoSaid(language, tense, form.label, verb.entry)], ...(sentence ? { sentence } : {}) };
  }
  const v: CompoundVerb = {
    reflexive: isReflexive(language, verb.entry),
    withBe: language === 'de' ? /^sein$/i.test((verb.auxiliary ?? '').trim()) : language === 'fr' && ETRE_VERBS.includes(bareVerb(verb.entry)),
  };
  const aux = compound.aux(v);
  // The fill may already write the pronoun onto a reflexive's participle ("levantándose"); it's kept as written.
  return { ...base, person: compound.person, answers: form.answers.map((a) => `${aux} ${a}`) };
}

/** A noun's nominative singular is the word itself (caseCards.ts), so no card asks it. */
const NOT_ASKED = 'nominative · singular';

/**
 * The lines a verb (or a noun, by case: caseCards.ts) can be asked in `tense`: one question each (`verbQuestions`). Whether
 * there are any is asked of every known word for every tense as a deck opens, so it is answered without making the questions.
 */
export const askedForms = (verb: TenseVerb, tense: string): WordForm[] =>
  verb.adjective ? [] : verb.forms.filter((f) => inLesson(f, tense) && f.key !== NOT_ASKED && !verb.untaught?.has(f.group) && !verb.untaught?.has(f.key));

/** Every question a verb (or a noun) can be asked in `tense`. */
export const verbQuestions = (language: Language, verb: TenseVerb, tense: string): TenseQuestion[] =>
  askedForms(verb, tense).map((f) => questionOf(language, verb, f, tense));

/**
 * The questions a tense card asks: `count` of them, each from a different verb where there are enough, and the forms
 * missed lately (`weakForms` over each verb's own practice) before the rest. At least one is a regular form where any
 * verb has one in the tense, so the card asks the pattern as well as the exceptions. Fewer when the learner knows fewer
 * verbs with the tense filled in. `recent` is what the step asked lately (`drillSeenFor`, keys as `questionKey` writes
 * them, least recent first): among forms owed the same, a verb not asked lately comes before one that was, so the same
 * few verbs don't fill every card, as the other drills' questions come round like a shuffled bag. Past the missed ones, each
 * comes from a verb group not asked yet in the round (verbGroups.ts), so a few -ir verbs aren't lost among eighty in -ar.
 */
export function tenseQuestions(
  language: Language,
  tense: string,
  verbs: readonly TenseVerb[],
  history: readonly PracticeRecord[],
  dayStartsAtHour: number,
  random: () => number = Math.random,
  count = TENSE_QUESTIONS,
  recent: readonly string[] = [],
): TenseQuestion[] {
  // How recently each verb, and each form of it, was asked: its place in `recent` (-1 never, so first).
  const verbAge = new Map<string, number>();
  recent.forEach((k, i) => verbAge.set(k.split('|')[0], i));
  const formAge = (q: TenseQuestion): number => recent.lastIndexOf(`${q.noteId}|${q.key}`);
  const byNote = new Map<string, PracticeRecord[]>();
  for (const r of history) byNote.set(r.noteId, [...(byNote.get(r.noteId) ?? []), r]);
  const pool = shuffled(verbs.flatMap((v) => {
    const owed = weakForms(byNote.get(v.noteId) ?? [], dayStartsAtHour);
    return shuffled(verbQuestions(language, v, tense), random).map((q) => ({ q, owed: owed.get(q.key) ?? 0 }));
  }), random).sort((a, b) => b.owed - a.owed || (verbAge.get(a.q.noteId) ?? -1) - (verbAge.get(b.q.noteId) ?? -1) || formAge(a.q) - formAge(b.q));

  const byId = new Map(verbs.map((v) => [v.noteId, v]));
  // By the form too: a noun is in one group in the genitive singular and another in the plural.
  const groupAsked = (q: TenseQuestion) => { const v = byId.get(q.noteId); return v && verbGroupOf(language, lessonOf(language, q.key), v); };
  const chosen: TenseQuestion[] = [];
  const take = (pick: (p: (typeof pool)[number]) => boolean) => {
    const used = new Set(chosen.map((q) => q.noteId));
    const fresh = pool.find((p) => pick(p) && !used.has(p.q.noteId) && !chosen.includes(p.q))
      ?? pool.find((p) => pick(p) && !chosen.some((c) => c.noteId === p.q.noteId && c.key === p.q.key));
    if (fresh) chosen.push(fresh.q);
    return !!fresh;
  };
  const newGroup = (q: TenseQuestion) => { const own = groupAsked(q); return !chosen.some((c) => groupAsked(c) === own); };
  while (chosen.length < count && (take((p) => p.owed > 0) || take((p) => newGroup(p.q)) || take(() => true)));
  // One regular form, where the tense has any: it replaces the last irregular one chosen.
  if (chosen.length && chosen.every((q) => q.irregular)) {
    const regular = pool.find(({ q }) => !q.irregular && !chosen.some((c) => c.noteId === q.noteId && c.key === q.key));
    if (regular) chosen[chosen.length - 1] = regular.q;
  }
  return shuffled(chosen, random);
}

// ==== Answering ====

/** Prepositions a verb's Entry can end with ("internarse en", "penser à", "denken an"), which the card shows and a learner may type. */
const ENTRY_PREPOSITIONS = new Set(['a', 'en', 'de', 'con', 'por', 'para', 'sobre', 'contra', 'à', 'sur', 'avec', 'pour', 'an', 'auf', 'mit', 'von', 'zu', 'über', 'für', 'um', 'nach', 'vor', 'in', 'bei', 'aus']);

/** `typed` without the preposition the card's Entry ends with ("se internaron en" for "internarse en"), or undefined when it doesn't end with it. */
function withoutEntryPreposition(typed: string, entry: string | undefined): string | undefined {
  const words = (entry ?? '').trim().toLocaleLowerCase().split(/\s+/);
  const last = words[words.length - 1];
  if (words.length < 2 || !ENTRY_PREPOSITIONS.has(last)) return undefined;
  const t = typed.trim().replace(/\s+/g, ' ');
  return t.toLocaleLowerCase().endsWith(` ${last}`) ? t.slice(0, -(last.length + 1)) : undefined;
}

/** `typed` without the person the card shows ("il prête" for "prêter · present · il", "j'espère" for "je"), or undefined when it doesn't start with it. */
function withoutPerson(typed: string, person: string): string | undefined {
  const t = typed.trim().replace(/\s+/g, ' ');
  const lower = t.toLocaleLowerCase();
  for (const p of person.trim().toLocaleLowerCase().split(/\s*[/,]\s*/)) {
    if (!p) continue;
    if (lower.startsWith(`${p} `)) return t.slice(p.length + 1);
    if (p === 'je' && /^j['’]/.test(lower)) return t.slice(2);
  }
  return undefined;
}

/** What a typed form is checked against: a tense question's own, or one a screen makes of a form it asks. */
export interface Asked { answers: readonly string[]; otherForms: readonly { text: string; name: string }[]; person: string; entry?: string; lead?: string }

/**
 * What was typed, with what the card prints taken off or put back, so that typing it or leaving it out counts the same: the
 * person ("il prête" for "prête"), the word before the blank ("μετανιώσω" for "θα μετανιώσω", "que hable" for "hable"), the
 * preposition its Entry ends with. A perfect's answer holds its person ("il a tenu"), so "a tenu" gets it back. `typed` itself is first.
 */
function typedVariants(typed: string, q: Asked): string[] {
  const person = spokenPerson(q.person);
  const inAnswer = [person, q.lead].filter((w): w is string => !!w && q.answers.some((a) => a.startsWith(`${w} `)));
  const lead = q.lead === 'que' ? /^(?:que\s|qu['’])/i : undefined;
  const all = [typed.trim().replace(/\s+/g, ' ')];
  for (const t of all) {
    const found = [
      withoutPerson(t, person),
      withoutEntryPreposition(t, q.entry),
      lead?.test(t) ? t.replace(lead, '') : undefined,
      ...inAnswer.map((w) => (t.toLocaleLowerCase().startsWith(`${w} `) ? undefined : `${w} ${t}`)),
      person === 'je' && q.answers.some((a) => /^j['’]/.test(a)) && !/^j(?:e\s|['’])/i.test(t) ? `j'${t}` : undefined,
    ];
    for (const v of found) if (v && !all.includes(v) && all.length < MOST_VARIANTS) all.push(v);
  }
  return all;
}
/** A person, a lead and a preposition, each there or not, in every way they go together. */
const MOST_VARIANTS = 16;

/**
 * What a typed answer is: right, almost (only an accent or a mark differs), or wrong. What the card prints around the
 * blank may be typed with the form or left out (`typedVariants`).
 */
export const checkTense = (typed: string, q: Asked): Verdict => {
  const others = q.otherForms.map((o) => o.text);
  const verdicts = typedVariants(typed, q).map((t) => checkAnswer(t, q.answers, others));
  return verdicts.includes('right') ? 'right' : verdicts.includes('almost') ? 'almost' : 'wrong';
};

/** The word printed before a sentence's gap where the answer holds it ("θα "), or nothing: a sentence says its own que. */
export const leadInAnswer = (q: Pick<Asked, 'answers' | 'lead'>): string => (q.lead && q.answers[0]?.startsWith(`${q.lead} `) ? `${q.lead} ` : '');

/** Whether a typed tense answer earns another try, with the card's own words taken off as `checkTense` takes them. */
export function tenseNudge(typed: string, q: Asked, verdict: Verdict, language?: string): Nudge | undefined {
  const others = q.otherForms.map((o) => o.text);
  for (const text of typedVariants(typed, q)) {
    const nudge = nudgeFor(text, verdict, q.answers, others, language);
    if (nudge) return nudge;
  }
  return undefined;
}

/** A typed form drawn against its answer: the two compared letter by letter, and what goes under the answer. */
export interface TenseComparison {
  comparison: TypedComparison;
  /** The card's own spelling, under the answer when what matched best was another writing of it. */
  under?: string;
  /** How the card's spelling is read, where it has kanji: set over them, in `under` or in the answer itself. */
  reading?: string;
  /** The other accepted answers, the one drawn left out. */
  also: string[];
}

/**
 * What a missed typed form is drawn against. What `checkTense` lets be typed or left out (the person, the word before the
 * blank) isn't marked as a mistake either way, and nothing is shown as typed that wasn't.
 */
export function compareTense(typed: string, q: Asked, speech?: string): TenseComparison {
  const whole = typed.trim().replace(/\s+/g, ' ');
  const words = [spokenPerson(q.person), q.lead].filter((w): w is string => !!w);
  const answers = [...q.answers, ...q.answers.flatMap((a) => words.filter((w) => a.startsWith(`${w} `)).map((w) => a.slice(w.length + 1)))];
  const kept = typedVariants(typed, q).filter((v) => whole.includes(v));
  const comparison = closest(kept.map((v) => compareTypedAnswer(answers, v, speech)));
  const drawn = comparison.expected.map((p) => p.text).join('');
  const reading = answerReading(q.answers);
  const under = drawn !== q.answers[0] && !q.answers[0]?.endsWith(` ${drawn}`) ? q.answers[0] : undefined;
  return { comparison, under, reading, also: otherAnswers(q.answers).filter((a) => a !== drawn) };
}

/** Which of the verb's other forms a wrong answer was ("imperfect · yo"), or undefined. */
export const tenseGiven = (typed: string, q: Asked): string | undefined => {
  for (const text of typedVariants(typed, q).reverse()) {
    const given = formGiven(text, q);
    if (given) return given;
  }
  return undefined;
};

/**
 * The rating to outline once a tense card's questions are answered: all right is Good, an accent slip or one miss Hard,
 * more Again (a single question missed is Again). Only a suggestion: the learner taps the rating.
 */
export function tenseRating(verdicts: readonly Verdict[], hardShown = true): 1 | 2 | 3 {
  const wrong = verdicts.filter((v) => v === 'wrong').length;
  if (wrong) return wrong === 1 && verdicts.length > 1 && hardShown ? 2 : 1;
  return verdicts.includes('almost') && hardShown ? 2 : 3;
}

/** A question's practice record: "almost" counts as right, as everywhere forms are practiced. */
export const tenseRecord = (q: TenseQuestion, verdict: Verdict, given: string, at: Date): PracticeRecord =>
  ({ noteId: q.noteId, key: q.key, correct: verdict !== 'wrong', practicedAt: at.toISOString(), given });

/** The groups a language's Forms lines have, in the order the lines come (for checking a ladder against them). */
export const formGroups = (language: Language): string[] => [...new Set((FORM_LABELS[language] ?? []).map(groupOf))];

// ==== The learner's verbs ====

/** Verbs a tense card needs before it starts, and the fewest it keeps running with (as a frames card's words do). */
export const TENSE_MIN_VERBS = 3;
export const TENSE_KEEP_VERBS = 2;

type KnownCard = { noteId: string; sched: Pick<Card['sched'], 'state' | 'scheduledDays'>; suspended?: boolean; retired?: boolean };

/**
 * The verbs a tense card asks in `deck`: notes the learner knows (a card settled and not suspended), skill
 * cards left out, whose Forms field has lines a tense card can ask.
 */
export function tenseVerbs(notes: Iterable<Note>, cards: Iterable<KnownCard>, deck: string): TenseVerb[] {
  const settled = new Set<string>();
  for (const c of cards) if (!c.suspended && !c.retired && isSettled(c)) settled.add(c.noteId);
  const out: TenseVerb[] = [];
  for (const n of notes) {
    if (!settled.has(n.id) || n.tags.includes(SKILL_TAG) || !isInDeck(n.deck, deck)) continue;
    const verb = tenseVerbOf(n);
    if (verb) out.push(verb);
  }
  return out;
}

/** A note as a verb a tense or verb card asks: undefined for a skill card or a note with no Forms lines a card can ask. */
export function tenseVerbOf(n: Note): TenseVerb | undefined {
  if (!verbsRead.has(n)) verbsRead.set(n, readVerb(n));
  return verbsRead.get(n);
}

/** Each note's verb as last read. A note is replaced when it's edited, never changed in place, so an edited one is read afresh. */
const verbsRead = new WeakMap<Note, TenseVerb | undefined>();

function readVerb(n: Note): TenseVerb | undefined {
  if (n.tags.includes(SKILL_TAG) || !n.fields.Forms) return undefined;
  const forms = formsOf(n).forms.filter((f) => !f.key.startsWith('field:') && f.group);
  const entry = headword(n);
  if (!forms.length || !entry) return undefined;
  const auxiliary = htmlToText(n.fields.Auxiliary ?? '').trim();
  return { noteId: n.id, entry, meaning: htmlToText(n.fields.Meaning ?? '').replace(/\s+/g, ' ').trim(), forms, note: n, ...(auxiliary ? { auxiliary } : {}), ...(isAdjective(n) ? { adjective: true as const } : {}) };
}

/** How many of `verbs` a tense card can ask in `tense`. */
export const tenseVerbCount = (tense: string, verbs: readonly TenseVerb[]): number =>
  verbs.filter((v) => askedForms(v, tense).length > 0).length;

/** What a tense card waits for, said for a person ("2 more verbs"), or undefined when it has enough. `running`: released already. */
export function tenseMissing(tense: string, verbs: readonly TenseVerb[], running: boolean): string | undefined {
  const have = tenseVerbCount(tense, verbs);
  if (have >= (running ? TENSE_KEEP_VERBS : TENSE_MIN_VERBS)) return undefined;
  const more = TENSE_MIN_VERBS - have;
  return `${more} more ${more === 1 ? 'verb' : 'verbs'} with the ${tense} filled in`;
}
