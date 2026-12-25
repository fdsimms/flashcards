import { Stack } from 'expo-router';
import React, { useRef } from 'react';
import { steadyBuild, type SteadyCache } from '../core/steady';

export type AnswerMode = 'pick' | 'type';

/**
 * The header's ••• menu for a drill answered by picking or by typing (Forms, Grammar): Pick the
 * answer or Type it, the way the other drills keep their modes in the header rather than over the
 * question. `typeOff` dims Type for a question that can only be picked, without changing the saved
 * choice. `'loading'` draws its button, dimmed, before there's a question. Null for a drill that's always typed, which has no menu. Built with `steadyBuild`, since
 * the screen re-renders on every keystroke.
 */
export function useAnswerModeToolbar(props: { mode: AnswerMode; typeOff: boolean; onChange: (mode: AnswerMode) => void } | 'loading' | null): React.ReactNode {
  const cache = useRef<SteadyCache<React.ReactNode>>({});
  const menu = steadyBuild(cache.current, props === 'loading' ? null : props, (p) => (p ? (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="Answer options">
        <Stack.Toolbar.Menu inline title="Answer by">
          <Stack.Toolbar.MenuAction icon="square.grid.2x2" isOn={p.mode === 'pick'} onPress={() => p.onChange('pick')}>Picking</Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="keyboard" isOn={p.mode === 'type'} disabled={p.typeOff} onPress={() => p.onChange('type')}>Typing</Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  ) : undefined));
  return props === 'loading' ? WAITING_MENU : menu;
}

/** The menu's button while the drill loads: in its place, and it can't be pressed yet. */
const WAITING_MENU = (
  <Stack.Toolbar placement="right">
    <Stack.Toolbar.Button icon="ellipsis.circle" accessibilityLabel="Answer options" disabled onPress={() => undefined} />
  </Stack.Toolbar>
);
