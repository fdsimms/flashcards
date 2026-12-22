import { useMemo } from 'react';
import { studyWeekStart, weekKey } from '../core/week';
import type { Language } from '../reader/api';
import { LANGUAGES, LANGUAGE_ORDER } from '../reader/languages';
import type { CourseProgress } from '../tools/courses';
import { languageOfDeck } from '../tools/skills';
import { useUnitChecks } from '../tools/unitCheckStorage';
import { TEST_QUESTIONS, lengthFor, levelDoneSince, testMinutes, testStatus, type TestPrefs } from '../tools/weeklyTest';
import { useWeeklyTests } from '../tools/weeklyTestStorage';
import { useApp } from './AppContext';
import { useStudyDay } from './useStudyDay';

/** A language's test this week, for Today's plan and the Weekly tests card. */
export interface DueTest {
  language: Language;
  name: string;
  deck: string;
  week: string;
  state: 'open' | 'locked' | 'taken';
  questions: number;
  minutes: number;
}

/** Each language with a deck, and which deck: Read & Listen's choice where it has one, else a top-level deck named for the language. */
export function useLanguageDecks(): { language: Language; deck: string; due: number }[] {
  const { decks, reader } = useApp();
  const chosen = reader.settings?.decks;
  return useMemo(() => {
    const out = new Map<Language, { language: Language; deck: string; due: number }>();
    for (const [language, deck] of Object.entries(chosen ?? {}) as [Language, string][]) {
      const row = decks.find((d) => d.deck === deck);
      if (row && row.total > 0) out.set(language, { language, deck, due: row.due });
    }
    for (const row of decks) {
      const language = !row.deck.includes('::') && row.total > 0 ? languageOfDeck(row.deck)?.language : undefined;
      if (language && !out.has(language)) out.set(language, { language, deck: row.deck, due: row.due });
    }
    return LANGUAGE_ORDER.flatMap((l) => (out.has(l) ? [out.get(l)!] : []));
  }, [chosen, decks]);
}

/**
 * The weekly tests this week (src/tools/weeklyTest.ts): each language it's on in whose week it is, open, locked until
 * the day's reviews in it are done, or taken. `courses` are the collection's courses, for a Full test the week a level
 * was finished. Undefined until the settings and the courses are read, so a Full test isn't first offered as a short one.
 */
export function useWeeklyTestsDue(courses: readonly CourseProgress[] | undefined): { prefs: TestPrefs; tests: DueTest[] } | undefined {
  const { reader } = useApp();
  const hour = reader.dayStartsAtHour;
  const day = useStudyDay(hour);
  const tests = useWeeklyTests();
  const checks = useUnitChecks();
  const languages = useLanguageDecks();
  return useMemo(() => {
    if (!tests || !courses) return undefined;
    const start = studyWeekStart(new Date(), hour);
    const week = weekKey(start);
    const due = languages.flatMap((l): DueTest[] => {
      const status = testStatus(tests.prefs, tests.results, l.language, week, l.due);
      if (status.state === 'off' || status.state === 'not-this-week') return [];
      const course = courses.find((p) => p.language === l.language);
      const length = lengthFor(tests.prefs, !!course && levelDoneSince(course, checks, start.getTime()));
      const questions = status.state === 'taken' ? status.result.asked : TEST_QUESTIONS[length];
      return [{ language: l.language, name: LANGUAGES[l.language].name, deck: l.deck, week, state: status.state, questions, minutes: testMinutes(questions) }];
    });
    return { prefs: tests.prefs, tests: due };
  }, [tests, checks, languages, courses, hour, day]); // eslint-disable-line react-hooks/exhaustive-deps -- a new study day can start a new week
}
