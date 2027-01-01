import { useState } from 'react';
import type { Point } from '../../reader/picture/stalls';
import type { Fact } from '../../reader/picture/strangers';
import { haptic } from '../haptics';

/**
 * The thing in their picture that the learner has tapped, to ask what it's called (PictureTalk.tsx, PointedRow.tsx), or at a
 * stall to say anything about it (StallTalk.tsx). It goes with their next line, however that's said, and is the only one the
 * friend is shown. At the bar it's an empty bubble instead (`fact`, BarTray.tsx), which only opens ways to ask for what goes in
 * it. `how` is whether the way to ask for a word is open in a conversation with no picture.
 */
export function usePointing() {
  const [thing, setThing] = useState<Point | undefined>();
  const [fact, setFact] = useState<Fact | undefined>();
  const [how, setHow] = useState(false);
  return {
    thing,
    fact,
    how,
    setHow,
    setThing,
    /** A tap on a thing: picked, or put down when it's the one picked already. */
    pick: (id: Point) => { haptic.select(); setThing((was) => (was === id ? undefined : id)); },
    pickFact: (id: Fact) => { haptic.select(); setFact((was) => (was === id ? undefined : id)); },
    clear: () => { setThing(undefined); setFact(undefined); },
  };
}

export type Pointing = ReturnType<typeof usePointing>;
