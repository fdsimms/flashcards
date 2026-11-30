import { cramLanguageOf, cramNextStep, cramNotes, cramStarting, type Cram, type CramClock, type CramStarting, type CramStep } from '../../core/cram';
import type { Card, Note } from '../../core/types';
import type { Api, Language } from '../../reader/api';
import { canListen } from './CramListen';

/**
 * A cram's next step from what's loaded (`cramNextStep`), as its card on Today and Today's plan work
 * it out, so the two can't disagree: its words, its language, the new words it would start today,
 * whether Listen and Rehearse can be offered. `introduced` is `useCramIntroduced`'s.
 */
export function cramStepNow(cram: Cram, notes: readonly Note[], cards: readonly Card[], introduced: ReadonlySet<string>, api: Api | null, clock: CramClock): { step: CramStep; words: Note[]; language: Language | undefined; starting: CramStarting } {
  const words = cramNotes(cram, notes);
  const language = cramLanguageOf(cram, notes);
  const starting = cramStarting(cram, notes, cards, introduced, clock);
  const step = cramNextStep(cram, words.map((n) => n.id), clock.now, clock.dayStartsAtHour, {
    canListen: canListen(api, cram, words, language, clock),
    canRehearse: !!api && !!language,
    newToStart: starting.offered,
  });
  return { step, words, language, starting };
}
