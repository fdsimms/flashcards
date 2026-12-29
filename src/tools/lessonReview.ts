import type { PracticeRecord, Verdict } from '../core/forms';
import type { Language } from '../reader/api';
import type { MixedPrompt } from './conjugationTables';
import type { DrillMark } from './drillRound';
import { lineKey } from './lessonKeys';
import { questionKey, type DrillQuestion, type DrillStep } from './skills';
import { groupOf, tenseRecord, verbQuestions, type TenseQuestion, type TenseVerb } from './tenseCards';
import { stepTenses } from './verbTeaching';

/**
 * A lesson's mixed round standing for the review of the card that waited for it (the owner's choice from a mock, 29 December
 * 2026: the fill-in table stays, and the round is rated on the card, over rating inside the lesson; before it the card asked
 * three more of the same forms straight after). The first answer to each prompt is kept as the card's marked questions, so
 * the card comes back with its results and only the rating left. Nothing here rates anything.
 */

/** Whether practicing `tense`'s lesson is practicing what a card of `step` asks. A grammar point's or a frame's asks sentences, so still asks them. */
export const lessonIsReview = (step: DrillStep, language: Language, tense: string): boolean =>
  (step.group === 'tenses' || step.group === 'declension' || step.group === 'articles') && stepTenses(step, language).includes(tense);

/** The first answer to one of the round's prompts. */
export interface LessonAnswer {
  prompt: MixedPrompt;
  given: string;
  verdict: Verdict;
  /** Spelled right on the second try: still a miss (secondTry.ts). */
  fixed?: boolean;
  ms: number;
}

/** A prompt as a card's question: the verb's or noun's own, or for a phrase of an articles lesson one made from the prompt. */
function question(language: Language, tense: string, { verb, label, person, asked }: MixedPrompt, word: TenseVerb | undefined): TenseQuestion {
  const key = lineKey(tense, label);
  const own = word && verbQuestions(language, word, groupOf(key)).find((q) => q.key === key);
  if (own) return { ...own, answers: [...asked.answers] };
  const { phrase } = verb;
  return {
    noteId: verb.noteId, entry: verb.entry, meaning: verb.meaning, key,
    tense: phrase?.kase ?? groupOf(key), person: phrase ? person : key.split(' · ')[1] ?? person,
    answers: [...asked.answers], otherForms: [...asked.otherForms], irregular: false,
    ...(phrase ? { prompt: `${verb.entry}, ${phrase.kase}` } : {}),
  };
}

/** The card's round as the mixed round's answers leave it, and the forms practice records its own questions would have written. */
export function lessonRound(language: Language, tense: string, step: DrillStep, answers: readonly LessonAnswer[], wordOf: (noteId: string) => TenseVerb | undefined, at: Date): { round: DrillQuestion[]; right: string[]; marks: DrillMark[]; records: PracticeRecord[] } {
  const records: PracticeRecord[] = [];
  const marks = answers.map(({ prompt, given, verdict, fixed, ms }): DrillMark => {
    const q: TenseQuestion = question(language, tense, prompt, wordOf(prompt.verb.noteId));
    // As on the card: an articles drill writes no practice records.
    const record = step.group === 'articles' ? undefined : tenseRecord(q, verdict, given, at);
    if (record) records.push(record);
    return { question: { kind: 'tense', ...q }, right: verdict !== 'wrong', verdict, ms, spoken: false, typed: { given, verdict, ...(fixed ? { fixed } : {}), ...(record ? { record } : {}) } };
  });
  return { round: marks.map((m) => m.question), right: marks.filter((m) => m.right).map((m) => questionKey(m.question)), marks, records };
}
