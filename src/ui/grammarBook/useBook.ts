import { useMemo } from 'react';
import { studiedNoteIds } from '../../core/progress';
import type { Note } from '../../core/types';
import type { Language } from '../../reader/api';
import type { CourseProgress } from '../../tools/courses';
import { countedNouns, type CountedNoun } from '../../tools/grammarBook/counted';
import { deckLanguages } from '../../tools/grammarBook/elsewhere';
import { bookWords, type BookWord } from '../../tools/grammarBook/yourWords';
import { useApp } from '../AppContext';
import { useCoursesIn } from '../useCourses';
import { useCollection } from '../useCrams';

/** What the grammar book shows of the learner: their words, where they are in the course, their other languages. */
export interface LearnersBook {
  /** False until the collection has been read. */
  loaded: boolean;
  notes: readonly Note[];
  studied: ReadonlySet<string>;
  words: readonly BookWord[];
  /** Their nouns with a classifier (Thai). */
  counted: readonly CountedNoun[];
  course?: CourseProgress;
  /** False until the course has been worked out, which takes a moment longer than the words. */
  courseRead: boolean;
  languages: ReadonlySet<Language>;
}

/** The learner's side of a language's grammar book, read from the collection again each time the screen comes into view. Only read: nothing here grades or writes a card. */
export function useBook(language: Language): LearnersBook {
  const { repo } = useApp();
  const collection = useCollection(repo);
  const courses = useCoursesIn(collection);
  const { notes, cards, loaded } = collection;
  const studied = useMemo(() => studiedNoteIds(cards), [cards]);
  const words = useMemo(() => bookWords(notes, studied, language), [notes, studied, language]);
  const counted = useMemo(() => countedNouns(notes, studied, language), [notes, studied, language]);
  const languages = useMemo(() => deckLanguages(notes), [notes]);
  return { loaded, notes, studied, words, counted, course: courses?.find((c) => c.language === language), courseRead: !!courses, languages };
}
