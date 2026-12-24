import type { Language } from '../reader/api';
import { KEEP_FILLERS, fillersFor, frameSaying, type FrameFiller, type FrameQuestion } from './frames';
import { pointSentences } from './grammarCards';
import { drawQuestion, questionKey, type DrillQuestion, type DrillStep, type FramesStep, type GrammarStep } from './skills';

/**
 * "This sentence is odd" (Review's menu): the word on screen is left out of the sentence it reads oddly in, by a tag on
 * its note (`oddTag`, frames.ts), and another sentence of the card's takes its place. Practice only: it rates nothing.
 */

/** Whether a sentence card still has the words to draw a round from. With fewer, Review shows it as a plain card. */
export function hasSentenceWords(step: DrillStep, language: Language, fillers: readonly FrameFiller[]): boolean {
  if (step.group === 'grammar') return pointSentences(language, (step as GrammarStep).point, fillers).have >= KEEP_FILLERS;
  const saying = frameSaying(language, (step as FramesStep).frame);
  return !!saying && fillersFor(fillers, saying, KEEP_FILLERS).length >= KEEP_FILLERS;
}

/** `fillers` with the question's word left out of its sentence, as they are once its note has the tag. */
export const withoutOdd = (fillers: readonly FrameFiller[], q: FrameQuestion): FrameFiller[] =>
  fillers.map((f) => (f.id === q.filler.id ? { ...f, odd: [...(f.odd ?? []), q.frame] } : f));

/**
 * The question that takes an odd one's place: one the round doesn't have, while the card has another, and not one asked
 * lately (`recent`, the step's keys, least recent first). Undefined when the card is left with too few words to ask from.
 */
export function insteadOf(
  odd: FrameQuestion, card: { step: DrillStep; language: Language; fillers?: readonly FrameFiller[]; later?: boolean },
  round: readonly DrillQuestion[], recent: readonly string[], random: () => number = Math.random,
): DrillQuestion | undefined {
  const fillers = withoutOdd(card.fillers ?? [], odd);
  if (!hasSentenceWords(card.step, card.language, fillers)) return undefined;
  return drawQuestion(card.step, { kind: 'frame', ...odd }, random, card.language, undefined, [...recent, ...round.map(questionKey)], fillers, card.later, round);
}
