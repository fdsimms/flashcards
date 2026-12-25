import { cardHistory } from '../anki/cardHistory';
import { studyDayStart } from '../core/day';
import { retrievability } from '../core/order';
import { isInProgress } from '../core/progress';
import { paramsForDeck } from '../core/scheduler';
import { isDrillNote } from '../core/skillTag';
import type { Card, Note } from '../core/types';
import { cleanWeeks, drillCapped, type SkillCardInfo } from '../tools/skills';

/** What a list of skill steps says of each card of `notes` (Skill cards, Ear training): when it's due, how well it's known and its run of clean weeks. */
export function skillCardInfo(
  repo: Parameters<typeof cardHistory>[0],
  { notes, cards, params, dayStartsAtHour, now }: { notes: ReadonlyMap<string, Note>; cards: readonly Card[]; params: Parameters<typeof paramsForDeck>[1]; dayStartsAtHour: number; now: Date },
): Promise<(SkillCardInfo & { cardId: string })[]> {
  const today = studyDayStart(now, dayStartsAtHour).getTime();
  return Promise.all(cards.filter((cd) => notes.has(cd.noteId) && !cd.retired).map(async (cd) => {
    const n = notes.get(cd.noteId)!;
    const r = retrievability(cd, now, paramsForDeck(n.deck, params)?.weights ?? []);
    // A drill card's run of clean weeks, from every device's answers: six or more offers Stop practicing.
    const weeks = isDrillNote(n) && drillCapped(n.tags) && cd.sched.state === 2 ? cleanWeeks(await cardHistory(repo, cd).catch(() => []), dayStartsAtHour) : undefined;
    return {
      cardId: cd.id, noteId: n.id, weeks,
      tags: n.tags, suspended: !!cd.suspended, started: cd.sched.state !== 0, settled: cd.sched.state !== 0 && !isInProgress(cd),
      dueInDays: Math.round((studyDayStart(new Date(cd.sched.due), dayStartsAtHour).getTime() - today) / 86_400_000),
      percent: r === undefined ? undefined : Math.round(r * 100),
    };
  }));
}
