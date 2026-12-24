import React from 'react';
import type { Language } from '../../reader/api';
import { ReadGrammarPoint } from '../reader/ReadGrammarPoint';
import { useBook } from './useBook';

/** A grammar point's page in a language with a grammar book: the point's own page (ReadGrammarPoint) with the learner's words, course and other languages on it. It opens with Read & Listen off, when its deck is the course's. */
export function BookPoint({ language, ...page }: { language: Language } & Omit<React.ComponentProps<typeof ReadGrammarPoint>, 'learner'>) {
  const learner = useBook(language);
  return <ReadGrammarPoint {...page} practiceDeck={page.practiceDeck ?? learner.course?.deck ?? null} learner={learner} />;
}
