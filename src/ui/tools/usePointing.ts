import { useState } from 'react';
import type { Point } from '../../reader/picture/stalls';
import type { Fact } from '../../reader/picture/strangers';
import { haptic } from '../haptics';

/**
 * The thing in their picture that the learner has tapped, to ask what it's called (PictureTalk.tsx, PointedRow.tsx), or at a
 * stall to say anything about it (StallTalk.tsx). It goes with their next line, however that's said, and is the only one the
 * friend is shown. At the bar (BarPointed.tsx) it's something on the menu, a dish on the table or somebody's glass, or an empty bubble (`fact`),
 * which only opens ways to ask for what goes in it; `tray` is whether the menu is open, or how to ask for the check. `how` is
 * whether the way to ask for a word is open in a conversation with no picture.
 */
export function usePointing() {
  const [thing, setThing] = useState<Point | undefined>();
  const [fact, setFact] = useState<Fact | undefined>();
  const [tray, setTray] = useState<'menu' | 'check' | undefined>();
  const [how, setHow] = useState(false);
  // One thing at a time: opening another closes what was open.
  const only = (next: { thing?: Point; fact?: Fact; tray?: 'menu' | 'check' }) => { setThing(next.thing); setFact(next.fact); setTray(next.tray); };
  return {
    thing,
    fact,
    tray,
    how,
    setHow,
    setThing,
    /** A tap on a thing: picked, or put down when it's the one picked already. */
    pick: (id: Point) => { haptic.select(); setThing((was) => (was === id ? undefined : id)); },
    pickFact: (id: Fact) => { haptic.select(); only(fact === id ? {} : { fact: id }); },
    /** A tap on a dish or a glass on the table, which closes the menu. */
    pickServed: (id: Point) => { haptic.select(); only(thing === id && !tray ? {} : { thing: id }); },
    openTray: (which: 'menu' | 'check') => { haptic.select(); only(tray === which ? {} : { tray: which }); },
    clear: () => only({}),
  };
}

export type Pointing = ReturnType<typeof usePointing>;
