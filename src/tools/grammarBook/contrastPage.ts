import { saidBy, type Speaker } from '../../core/speaker';
import { contrastSet, showSentence, type ContrastWord, type ShownSentence } from '../contrasts';

/** How many of a word's sentences its page shows. */
const SENTENCES = 3;

/** The words of a Which word fits set (src/tools/contrasts.ts) as their page shows them: each with its rule and its first few sentences, leaving out one written for a speaker the learner isn't, and the ones in `asked` (by their place in the set), which the card this is the lesson of asks next. */
export function contrastWords(setId: string, speaker: Speaker | null, asked: readonly number[] = []): { word: ContrastWord; sentences: ShownSentence[] }[] {
  const found = contrastSet(setId);
  if (!found) return [];
  const { set, language } = found;
  return set.words.map((word, at) => ({
    word,
    sentences: set.sentences
      .flatMap((s, i) => (s.answer === at && saidBy(s, speaker) && !asked.includes(i) ? showSentence(set, i, language) ?? [] : []))
      .slice(0, SENTENCES),
  }));
}

/** The page's text, for asking Claude about it: each word and its rule. */
export const contrastText = (setId: string): string => (contrastSet(setId)?.set.words ?? []).map((w) => `**${w.word}**: ${w.rule}`).join('\n\n');
