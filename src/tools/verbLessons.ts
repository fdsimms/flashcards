import type { Language } from '../reader/api';
import { adjectiveQuestions, adjectivesOf, askedAdjective } from './adjectiveDrills';
import { CASE_LADDERS } from './caseCards';
import type { FrameFiller } from './frames';
import { isAdjectives, isPhrases, phraseCase } from './lessonKeys';
import { hasSentenceWords } from './oddSentence';
import type { ArticleStep, CaseStep, DrillQuestion, DrillStep, TenseStep } from './skills';
import { askedForms, tenseVerbCount, type TenseVerb } from './tenseCards';
import { lessonOf, lessonsOn, type VerbGroup } from './verbGroups';
import { frameTense, stepTenses, taughtFillers, taughtVerbs, type Newcomers, type Teaching } from './verbTeaching';

/** What a skill card may ask of the verbs, nouns or phrases it draws from, now that they're taught a group at a time (verbTeaching.ts). */

/** A card's drill, as far as its words go: a tense card's or a verb card's verbs, a case card's or a noun card's nouns, or a grammar point's or a frame's words. */
export interface VerbDrill {
  step: DrillStep;
  language: Language;
  verbs?: readonly TenseVerb[];
  fillers?: readonly FrameFiller[];
  /** A verb card's tenses, or a noun card's cases. */
  tenses?: readonly string[];
  /** The cases an articles and adjectives card asks: the ones taught so far (`cardLesson`), or every one. */
  cases?: readonly string[];
}

export interface CardLesson<D extends VerbDrill> {
  /** The group to teach next in a tense the card asks, or undefined with every one practiced. */
  next?: { tense: string; group: VerbGroup };
  /** No group the card asks has been practiced, so it waits for `next`. Verbs met on their own don't count. */
  blocked: boolean;
  /** The drill with only the forms it may ask. */
  drill: D;
  /** The tenses it asks that are taught in groups. */
  tenses: readonly string[];
}

/** The tenses a card's drill asks that are taught in groups. */
export function lessonTenses({ step, language, tenses }: VerbDrill): string[] {
  if (step.group === 'verbs') return [...(tenses ?? [])];
  if (step.group === 'nouns') return (tenses ?? []).flatMap((tense) => lessonsOn(language, tense));
  return stepTenses(step, language);
}

/** Undefined for a card that asks no verb in a tense with groups: it goes on as it is. */
export function cardLesson<D extends VerbDrill>(drill: D, t: Teaching): CardLesson<D> | undefined {
  const { step, language } = drill;
  const tenses = lessonTenses(drill);
  const nextOf = (tenses: readonly string[]) => tenses.flatMap((tense) => { const group = t.next(tense); return group ? [{ tense, group }] : []; })[0];
  if (step.group === 'verbs' || step.group === 'nouns') {
    const [verb] = drill.verbs ?? [];
    if (!verb) return undefined;
    // The card is about its verb, so a verb of no group is met here, however many groups are to come.
    const verbs = taughtVerbs(t, tenses, [verb], 'all');
    const next = nextOf(tenses.filter((tense) => t.place(verb, tense) === 'waiting'));
    return { tenses, drill: { ...drill, verbs }, blocked: !!next && !tenses.some((tense) => askedForms(verbs[0], tense).some((f) => f.irregular)), ...(next ? { next } : {}) };
  }
  if (!tenses.length) return undefined;
  if (step.group === 'articles') return (tenses.some(isAdjectives) ? adjectiveLesson : phraseLesson)(drill, t, tenses, nextOf);
  const next = nextOf(tenses);
  if (step.group === 'tenses' || step.group === 'declension') {
    const verbs = taughtVerbs(t, tenses, drill.verbs ?? []);
    return { tenses, drill: { ...drill, verbs }, blocked: !!next && !tenseVerbCount((step as TenseStep | CaseStep).tense, taughtVerbs(t, tenses, drill.verbs ?? [], 'none')), ...(next ? { next } : {}) };
  }
  const fillers = taughtFillers(t, tenses, drill.fillers ?? []);
  const enough = hasSentenceWords(step, language, fillers);
  const blocked = !!next && !hasSentenceWords(step, language, taughtFillers(t, tenses, drill.fillers ?? [], 'none'));
  // With no group left to teach and too few words all the same, the sentences go on with every word: each new verb is shown first.
  return { tenses, drill: { ...drill, fillers: enough || next ? fillers : drill.fillers }, blocked, ...(next ? { next } : {}) };
}

/** An articles and adjectives card's: a case at a time, each once some of the deck's nouns have been taught in it, so with none the card waits for a noun lesson. */
function phraseLesson<D extends VerbDrill>(drill: D, t: Teaching, tenses: readonly string[], nextOf: (tenses: readonly string[]) => CardLesson<D>['next']): CardLesson<D> {
  const { step, language } = drill;
  const [tense] = tenses;
  const nouns = (CASE_LADDERS[language] ?? []).map((kase) => phraseCase(tense, kase)).filter((key) => lessonsOn(language, key).length > 0);
  const next = nextOf(tenses) ?? (t.groupsIn(tense).length ? undefined : nextOf(nouns));
  const cases = t.groupsIn(tense).map((g) => g.group).filter((g) => t.isDone(tense, g)).map((g) => g.id);
  const verbs = taughtVerbs(t, nouns, drill.verbs ?? [], 'met');
  const asks = cases.length > 0 && adjectiveQuestions(language, (step as ArticleStep).rung, verbs, drill.fillers ?? [], Math.random, 1, [], cases).length > 0;
  // With nothing left to teach and no phrase to make of what was, it goes on with every case.
  return { tenses, drill: asks || next ? { ...drill, verbs, cases } : drill, blocked: !!next && !asks, ...(next ? { next } : {}) };
}

/**
 * A Norwegian or a Japanese adjectives card's: a kind of adjective at a time, and it goes on with the kinds taught while the others
 * are to come. Norwegian's "the big ..." is a lesson after them, which its card can ask nothing without.
 */
function adjectiveLesson<D extends VerbDrill>(drill: D, t: Teaching, tenses: readonly string[], nextOf: (tenses: readonly string[]) => CardLesson<D>['next']): CardLesson<D> {
  const { step, language } = drill;
  const next = nextOf(tenses);
  // Only the adjectives the card asks, or a new one it can't ask would always be the next one brought in.
  const asked = new Set(adjectivesOf(language, drill.verbs ?? []).map((a) => a.noteId));
  const words = (drill.verbs ?? []).filter((v) => !v.adjective || asked.has(v.noteId));
  const taught = (newcomers: Newcomers) => taughtVerbs(t, tenses, words, newcomers);
  const asks = (verbs: readonly TenseVerb[]) => adjectiveQuestions(language, (step as ArticleStep).rung, verbs, drill.fillers ?? [], Math.random, 1).length > 0;
  const verbs = taught('one');
  const blocked = !!next && (tenses.some((tense) => isPhrases(tense) && t.next(tense)) || !asks(taught('none')));
  // With nothing left to teach and nothing to ask of what was, it goes on with every word.
  return { tenses, drill: next || asks(verbs) ? { ...drill, verbs } : drill, blocked, ...(next ? { next } : {}) };
}

/** The verb or the adjective a question of a card asks a form of, and in which lesson: undefined for a question about anything else. */
export function askedVerb(question: DrillQuestion, { step, language }: Pick<VerbDrill, 'step' | 'language'>): { noteId: string; tense: string } | undefined {
  if (question.kind === 'tense') return step.group === 'articles' ? askedAdjective(language, question) : { noteId: question.noteId, tense: lessonOf(language, question.key) };
  const tense = question.kind === 'frame' ? frameTense(language, question.frame) : undefined;
  return tense && question.kind === 'frame' ? { noteId: question.filler.id, tense } : undefined;
}
