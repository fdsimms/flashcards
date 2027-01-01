import type { Api, Language } from '../reader/api';
import { mistakePatterns } from '../tools/cases';
import { markList, recordMark } from '../tools/marks';
import { loadToolMarks, saveToolMarks, toolMarks } from '../tools/storage';
import { refreshCorrectedPoints } from './useCorrectedPoints';

/** A case mistake's case and the word that decides it; neither for any other kind. */
type CaseMistake = { case?: string | null; governor?: string | null } | null | undefined;

/**
 * What Claude's corrections (the journal, Situations, Sentences, One-minute talk, Replying cards) change in what comes next. Each case
 * ending counts as a miss in Which case for the language (`mistakePatterns`), so it and the drill Today's plan picks lean
 * toward that case. And the grammar points corrected are read again from the server, which has just kept them, so one whose
 * card hasn't started is the next lesson (src/tools/correctedPoints.ts). The caller sends a first check only, as the
 * server's counts do: a second try shows the same mistakes, already counted. Not a rating, and nothing reaches a card.
 */
export function mistakesFound(api: Pick<Api, 'correctedPoints'>, language: Language, mistakes: readonly CaseMistake[]): void {
  void refreshCorrectedPoints(api);
  countCases(language, mistakes, false);
}

/** One of them said to be no mistake (NotAMistake.tsx), which takes its miss back, or that undone (`was`), which counts it again. */
export function mistakeTakenBack(api: Pick<Api, 'correctedPoints'>, language: Language, mistake: CaseMistake, was = false): void {
  void refreshCorrectedPoints(api);
  countCases(language, [mistake], !was);
}

function countCases(language: Language, mistakes: readonly CaseMistake[], right: boolean): void {
  const found = mistakes.map((m) => mistakePatterns(language, m?.governor, m?.case)).filter((p) => p.length);
  if (!found.length) return;
  const list = markList('cases', language);
  void loadToolMarks().then(() => {
    let marks = toolMarks();
    for (const patterns of found) marks = recordMark(marks, list, patterns, right, Date.now());
    saveToolMarks(marks);
  });
}
