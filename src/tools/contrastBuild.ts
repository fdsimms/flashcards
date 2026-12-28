import type { Speaker } from '../core/speaker';
import type { ContrastSentence, ContrastSet, ContrastWord } from './contrasts';

/** A sentence as a set writes it: its text, the index of the word that fits, its English, the gap's form, and who says it (`plainSet`). */
type Written = [text: string, answer: number, english: string, form?: string, speaker?: Speaker];

/** Sentences of a language written with spaces between words, from how a set or its meanings to sort (contrastSort.ts) writes them. */
export const plainSentences = (sentences: readonly Written[]): ContrastSentence[] =>
  sentences.map(([text, answer, english, form, speaker]) => ({ tokens: text.split(' ').filter(Boolean), answer, english, ...(form ? { form } : {}), ...(speaker ? { speaker } : {}) }));

/**
 * A Which word fits set for a language written with spaces between words (contrasts.ts): its words,
 * then each sentence as [text, the index of the word that fits, its English, and the form the gap takes
 * when it isn't the word itself (gefragt for fragen), and who says it where its words change with the speaker
 * (`ContrastSentence.speaker`)]. The text has `_` for the gap, punctuation right
 * after it written on (`_,`). Thai builds its own (thai/contrasts.ts), with a romanization per word.
 * `needs` is the deck's words the set waits for, where they aren't its words (`ContrastSet.needs`), and `lesson` the
 * grammar point that explains the choice (`ContrastSet.lesson`).
 * Its own file, with only types imported, so a language's sets can use it without an import cycle.
 */
export function plainSet(id: string, words: ContrastWord[], sentences: Written[], needs?: readonly string[], lesson?: string): ContrastSet {
  return {
    id,
    words,
    ...(needs ? { needs } : {}),
    ...(lesson ? { lesson } : {}),
    sentences: plainSentences(sentences),
  };
}

/** A set whose words are verbs given in their dictionary form, while the sentences use them in whatever form fits (`ContrastSet.verbs`). */
export const verbSet = (set: ContrastSet): ContrastSet => ({ ...set, verbs: true });

/** What tells a Russian or Polish aspect pair apart, said the same way for every pair, its own sentences' and the learner's (aspectExamples.ts). */
export const IMPERFECTIVE_RULE = 'Imperfective: the action itself, in progress, repeated or habitual, with nothing said about finishing it. Also a "don\'t" command.';
export const PERFECTIVE_RULE = 'Perfective: one whole action, done, with its result. Its present forms mean the future.';

/** An aspect pair as a set's words: the imperfective first. */
export const aspectPair = (imperfective: string, perfective: string): ContrastWord[] => [{ word: imperfective, rule: IMPERFECTIVE_RULE }, { word: perfective, rule: PERFECTIVE_RULE }];
