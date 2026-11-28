import { Stack } from 'expo-router';
import React from 'react';
import type { UndoState } from './useUndo';

/**
 * The header's Undo button on the deck list and Browse (useUndo.ts): a menu naming what Undo takes
 * back and what Redo does again, there while there's either. A plain function called inside a
 * `Stack.Toolbar`, which drops any child that isn't one of its own items.
 */
export function undoMenu(undo: UndoState) {
  if (!undo.next && !undo.redoNext) return null;
  return (
    <Stack.Toolbar.Menu key="undo" icon="arrow.uturn.backward" accessibilityLabel={undo.next ? `Undo: ${undo.next.summary}` : 'Redo'}>
      <Stack.Toolbar.MenuAction icon="arrow.uturn.backward" disabled={!undo.next} subtitle={undo.next?.summary} onPress={() => void undo.undo()}>
        {undo.next ? `Undo ${undo.next.label}` : 'Undo'}
      </Stack.Toolbar.MenuAction>
      <Stack.Toolbar.MenuAction icon="arrow.uturn.forward" disabled={!undo.redoNext} subtitle={undo.redoNext?.summary} onPress={() => void undo.redo()}>
        {undo.redoNext ? `Redo ${undo.redoNext.label}` : 'Redo'}
      </Stack.Toolbar.MenuAction>
    </Stack.Toolbar.Menu>
  );
}
