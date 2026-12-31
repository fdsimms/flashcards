import { useState } from 'react';
import type { ThingId } from '../../reader/picture/things';
import { haptic } from '../haptics';

/**
 * The thing in their picture that the learner has tapped, to ask what it's called (PictureTalk.tsx, PointedRow.tsx). It
 * goes with their next line, however that's said, and is the only one the friend is shown. `how` is whether the way to ask
 * for a word is open in a conversation with no picture.
 */
export function usePointing() {
  const [thing, setThing] = useState<ThingId | undefined>();
  const [how, setHow] = useState(false);
  return {
    thing,
    how,
    setHow,
    setThing,
    /** A tap on a thing: picked, or put down when it's the one picked already. */
    pick: (id: ThingId) => { haptic.select(); setThing((was) => (was === id ? undefined : id)); },
    clear: () => setThing(undefined),
  };
}

export type Pointing = ReturnType<typeof usePointing>;
