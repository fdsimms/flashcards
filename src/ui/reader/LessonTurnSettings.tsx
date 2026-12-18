import React from 'react';
import { SwitchRow } from '../kit';
import type { LessonTurns } from '../useLessonTurns';
import type { LessonWaits } from '../useLessonWaits';

/**
 * Settings, Audio lessons' switches: Wait for my answer, Carry on when I stop talking (which only applies
 * while the lesson waits, so it shows only then), and Play my answer back. Rows of the page's Group,
 * `first` on the first. The lesson player has the same three in its ⋯ menu (LessonMenu.tsx).
 */
export function LessonTurnSettings({ waits, turns }: { waits: LessonWaits; turns: LessonTurns }) {
  return (
    <>
      <SwitchRow first label="Wait for my answer" hint="Stops at each pause until you tap Continue" value={waits.on} onValueChange={waits.setOn} />
      {waits.on ? (
        <SwitchRow label="Carry on when I stop talking" hint="Listens at each pause, so you don't need to tap" value={turns.listen} onValueChange={turns.setListen} />
      ) : null}
      <SwitchRow label="Play my answer back" hint="After each answer, then the lesson goes on" value={turns.playBack} onValueChange={turns.setPlayBack} />
    </>
  );
}
