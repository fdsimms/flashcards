import React, { useState } from 'react';
import type { SituationFocus } from '../../reader/api';
import { lastDoneText, rightShort, type PastScene, type sceneSections } from '../../reader/sceneHistory';
import { Real, Unread } from '../Ghost';
import { haptic } from '../haptics';
import { Button, Group, Help, NavRow, Section } from '../kit';

/** How many of a section's scenes show before Show all. */
const FIRST = 4;

/**
 * Situations' scenes to pick from (src/reader/sceneHistory.ts): the ones done, newest first with when and how
 * many lines were right, then the rest, a trip's apart from everyday ones, then one of your own. A tap opens the
 * scene's start screen (SituationStart.tsx).
 */
export function SituationScenes({ sections, focus, now, dayStartsAtHour, onPick, onOwn }: {
  sections: ReturnType<typeof sceneSections>;
  /** The grammar topic the scene will practice, when opened from one. */
  focus?: SituationFocus;
  now: Date;
  dayStartsAtHour: number;
  onPick: (scene: string) => void;
  onOwn: () => void;
}) {
  // While the scenes are asked for (a `Form`), the ones done are here already: they're kept on the phone.
  const again = (p: PastScene, first: boolean) => <Real key={p.scene}><NavRow first={first} label={p.scene} detail={lastDoneText(p, now, dayStartsAtHour)} value={rightShort(p)} onPress={() => onPick(p.scene)} /></Real>;
  const scene = (name: string, first: boolean) => <Unread key={name}><NavRow first={first} label={name} onPress={() => onPick(name)} /></Unread>;
  return (
    <>
      {focus ? <Help>{`Pick a scene to practice ${focus.title} in.`}</Help> : null}
      <Scenes title="Do again" list={sections.again} row={again} />
      <Scenes title="For a trip" list={sections.trip} row={scene} />
      <Scenes title="Everyday" list={sections.everyday} row={scene} />
      <Button variant="secondary" label="Type your own" onPress={onOwn} />
    </>
  );
}

function Scenes<T>({ title, list, row }: { title: string; list: readonly T[]; row: (item: T, first: boolean) => React.ReactNode }) {
  const [all, setAll] = useState(false);
  if (!list.length) return null;
  // One hidden scene would only trade places with the row that shows it.
  const folds = list.length > FIRST + 1;
  return (
    <Section title={title}>
      <Group>
        {(all || !folds ? list : list.slice(0, FIRST)).map((item, i) => row(item, i === 0))}
        {folds ? <Unread><NavRow label={all ? 'Show fewer' : `Show all ${list.length}`} onPress={() => { haptic.tap(); setAll(!all); }} /></Unread> : null}
      </Group>
    </Section>
  );
}
