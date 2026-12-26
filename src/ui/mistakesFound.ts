import type { Api, Language } from '../reader/api';
import { mistakePatterns } from '../tools/cases';
import { markList, recordMark } from '../tools/marks';
import { loadToolMarks, saveToolMarks, toolMarks } from '../tools/storage';
import { refreshCorrectedPoints } from './useCorrectedPoints';

/**
 * What Claude's corrections (the journal, Situations, Sentences, One-minute talk, Replying cards) change in what comes next. Each case
 * ending counts as a miss in Which case for the language (`mistakePatterns`), so it and the drill Today's plan picks lean
 * toward that case. And the grammar points corrected are read again from the server, which has just kept them, so one whose
 * card hasn't started is the next lesson (src/tools/correctedPoints.ts). The caller sends a first check only, as the
 * server's counts do: a second try shows the same mistakes, already counted. Not a rating, and nothing reaches a card.
 */
export function mistakesFound(api: Pick<Api, 'correctedPoints'>, language: Language, mistakes: readonly ({ case: string | null; governor: string | null } | null | undefined)[]): void {
  void refreshCorrectedPoints(api);
  const misses = mistakes.map((m) => mistakePatterns(language, m?.governor, m?.case)).filter((p) => p.length);
  if (!misses.length) return;
  const list = markList('cases', language);
  void loadToolMarks().then(() => {
    let marks = toolMarks();
    for (const patterns of misses) marks = recordMark(marks, list, patterns, false, Date.now());
    saveToolMarks(marks);
  });
}
