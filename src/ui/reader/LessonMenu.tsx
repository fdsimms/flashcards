import { Stack } from 'expo-router';
import React from 'react';

export interface LessonMenuProps {
  wait: { on: boolean; hint: string; toggle: () => void };
  /** Carry on when I stop talking: only while the lesson waits. */
  listen?: { on: boolean; toggle: () => void };
  playBack: { on: boolean; hint: string; toggle: () => void };
  remove: () => void;
}

/**
 * The lesson player's ⋯ menu: the same switches as Settings, Audio lessons (LessonTurnSettings, whose
 * hints are each item's subtitle), then Delete Lesson. Built by a plain function called inside the
 * toolbar (`Stack.Toolbar` drops a component of its own), with `steadyBuild` in ReadLesson since the
 * player re-renders as the lesson plays.
 */
export function lessonMenu(p: LessonMenuProps) {
  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="Lesson options">
        <Stack.Toolbar.MenuAction isOn={p.wait.on} subtitle={p.wait.hint} onPress={p.wait.toggle}>Wait for my answer</Stack.Toolbar.MenuAction>
        {p.listen ? (
          <Stack.Toolbar.MenuAction isOn={p.listen.on} subtitle="Listens at each pause, so you don't need to tap" onPress={p.listen.toggle}>Carry on when I stop talking</Stack.Toolbar.MenuAction>
        ) : null}
        <Stack.Toolbar.MenuAction isOn={p.playBack.on} subtitle={p.playBack.hint} onPress={p.playBack.toggle}>Play my answer back</Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction destructive icon="trash" onPress={p.remove}>Delete Lesson</Stack.Toolbar.MenuAction>
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  );
}
