import { useMemo, useState } from 'react';
import { drawSort, putOn, sortDone, sortDue, sortReadOn, type SortRun, type SortSlot } from '../tools/contrastSort';
import { keepDrillSorted } from '../tools/drillRoundStorage';

/**
 * The sort in a Which word fits card's round (contrastSort.ts), for `useSkillDrill`: when it's up, and how far it has got. It's
 * a step of the drill, before its first question or after its last, so nothing here is a mark or changes the rating suggested.
 * One left half done starts over; one finished is remembered until the card is rated (`CardRound.sorted`).
 */
export function useSkillSort({ showing, cardId, setId, newCard, results, total, kept }: {
  showing: string | undefined;
  cardId: string | undefined;
  /** The card's set, on a card that has meanings to sort. */
  setId: string | undefined;
  /** The card hasn't been answered yet, so it opens with its lesson and the sort. */
  newCard: boolean;
  results: readonly boolean[];
  total: number;
  /** The sort was done before the card was last left, unrated. */
  kept: boolean;
}) {
  const [sorted, setSorted] = useState<string>();
  const [moved, setMoved] = useState<{ key: string; run: SortRun } | null>(null);
  const due = (marks: readonly boolean[]): SortSlot | undefined => (setId && showing && total ? sortDue({ newCard, results: marks, total, sorted: kept || sorted === showing }) : undefined);
  const slot = due(results);
  const key = `${showing} ${slot}`;
  const dealt = useMemo(() => (slot && setId ? drawSort(setId) : undefined), [key, setId]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = !slot ? undefined : moved?.key === key ? moved.run : dealt;
  return {
    /** The sort on the card, while there is one. */
    run,
    slot,
    /** Whether the card would have one with these marks. */
    owed: (marks: readonly boolean[]): boolean => !!due(marks),
    /** The meaning on screen put on a pile, and the button after one put wrongly. */
    put: (pile: number) => { if (run) setMoved({ key, run: putOn(run, pile) }); },
    readOn: () => { if (run) setMoved({ key, run: sortReadOn(run) }); },
    finished: !!run && sortDone(run),
    /** Done with it: this showing of the card has no other. */
    settle: () => {
      if (!setId || !showing) return;
      setSorted(showing);
      if (cardId) keepDrillSorted(cardId, true);
    },
    /** What changes at each step of it, for timing each on its own. */
    step: moved,
  };
}
