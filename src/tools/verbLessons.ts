import type { Language } from '../reader/api';
import { FRAME_PATTERNS, type FrameFiller } from './frames';
import { hasSentenceWords } from './oddSentence';
import type { DrillQuestion, DrillStep, TenseStep } from './skills';
import { askedForms, groupOf as tenseOf, tenseVerbCount, type TenseVerb } from './tenseCards';
import type { VerbGroup } from './verbGroups';
import { stepTenses, taughtFillers, taughtVerbs, type Teaching } from './verbTeaching';

/** What a skill card may ask of the verbs it draws from, now that they're taught a group at a time (verbTeaching.ts). */

/** A card's drill, as far as its verbs go: a tense card's or a verb card's verbs, or a grammar point's or a frame's words. */
export interface VerbDrill {
  step: DrillStep;
  language: Language;
  verbs?: readonly TenseVerb[];
  fillers?: readonly FrameFiller[];
  /** A verb card's tenses. */
  tenses?: readonly string[];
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

/** Undefined for a card that asks no verb in a tense with groups: it goes on as it is. */
export function cardLesson<D extends VerbDrill>(drill: D, t: Teaching): CardLesson<D> | undefined {
  const { step, language } = drill;
  const nextOf = (tenses: readonly string[]) => tenses.flatMap((tense) => { const group = t.next(tense); return group ? [{ tense, group }] : []; })[0];
  if (step.group === 'verbs') {
    const [verb] = drill.verbs ?? [];
    if (!verb) return undefined;
    const tenses = drill.tenses ?? [];
    // The card is about its verb, so a verb of no group is met here, however many groups are to come.
    const verbs = taughtVerbs(t, tenses, [verb], 'all');
    const next = nextOf(tenses.filter((tense) => t.place(verb, tense) === 'waiting'));
    return { tenses, drill: { ...drill, verbs }, blocked: !!next && !tenses.some((tense) => askedForms(verbs[0], tense).some((f) => f.irregular)), ...(next ? { next } : {}) };
  }
  const tenses = stepTenses(step, language);
  if (!tenses.length) return undefined;
  const next = nextOf(tenses);
  if (step.group === 'tenses') {
    const verbs = taughtVerbs(t, tenses, drill.verbs ?? []);
    return { tenses, drill: { ...drill, verbs }, blocked: !!next && !tenseVerbCount((step as TenseStep).tense, taughtVerbs(t, tenses, drill.verbs ?? [], 'none')), ...(next ? { next } : {}) };
  }
  const fillers = taughtFillers(t, tenses, drill.fillers ?? []);
  const enough = hasSentenceWords(step, language, fillers);
  const blocked = !!next && !hasSentenceWords(step, language, taughtFillers(t, tenses, drill.fillers ?? [], 'none'));
  // With no group left to teach and too few words all the same, the sentences go on with every word: each new verb is shown first.
  return { tenses, drill: { ...drill, fillers: enough || next ? fillers : drill.fillers }, blocked, ...(next ? { next } : {}) };
}

/** The verb a question asks a form of, and in which tense: undefined for a question about anything else. */
export function askedVerb(question: DrillQuestion, language: Language): { noteId: string; tense: string } | undefined {
  if (question.kind === 'tense') return { noteId: question.noteId, tense: tenseOf(question.key) };
  const form = question.kind === 'frame' ? FRAME_PATTERNS[language]?.[question.frame]?.form : undefined;
  return form && question.kind === 'frame' ? { noteId: question.filler.id, tense: tenseOf(form) } : undefined;
}
