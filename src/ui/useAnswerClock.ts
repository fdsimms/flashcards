import { useEffect, useRef } from 'react';
import { lapClock, startClock } from '../core/session';
import type { DeckParams } from '../core/types';

/**
 * The card on screen's time (`AnswerClock`), started afresh for each showing. `steps` are what a
 * skill drill changes at each step: a change ends the lap, so each is capped on its own.
 */
export function useAnswerClock(showing: string | undefined, steps: readonly unknown[], params: Pick<DeckParams, 'maxAnswerSecs'> | undefined) {
  const clock = useRef(startClock(Date.now()));
  useEffect(() => { clock.current = startClock(Date.now()); }, [showing]);
  useEffect(() => { clock.current = lapClock(clock.current, Date.now(), params); }, steps); // eslint-disable-line react-hooks/exhaustive-deps
  return clock;
}
