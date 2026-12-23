import type { Language } from '../reader/api';
import { useApp } from './AppContext';
import type { ExplanationGlossing } from './reader/GrammarExplanation';
import { useCardGlossing } from './useCardGlossing';

/** A lesson's tappable words, as a card's sentences have them: undefined while Read & Listen is off or names no deck for `language`. */
export function useLessonGlossing(language: Language | undefined): ExplanationGlossing | undefined {
  const { repo } = useApp();
  const glossing = useCardGlossing(repo);
  return language && glossing?.glossDecks[language] ? glossing : undefined;
}
