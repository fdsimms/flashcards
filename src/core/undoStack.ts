/**
 * Undo and Redo outside Review (src/ui/useUndo.ts): what was done, latest last, and what was undone,
 * latest last, as Anki's Edit menu keeps them. A new change clears what Redo could do again, as in
 * Anki, and only the latest `UNDO_LIMIT` are kept (Anki keeps 30).
 */

export interface UndoStack<T> {
  done: T[];
  undone: T[];
}

export const UNDO_LIMIT = 30;

export const emptyUndo = <T,>(): UndoStack<T> => ({ done: [], undone: [] });

/** After a new change. */
export function pushed<T>(s: UndoStack<T>, entry: T): UndoStack<T> {
  return { done: [...s.done, entry].slice(-UNDO_LIMIT), undone: [] };
}

/** After `entry` was undone: Redo can do it again. */
export function afterUndo<T>(s: UndoStack<T>, entry: T): UndoStack<T> {
  return { done: s.done.filter((e) => e !== entry), undone: [...s.undone.filter((e) => e !== entry), entry] };
}

/** After `entry` was done again: Undo can take it back again. */
export function afterRedo<T>(s: UndoStack<T>, entry: T): UndoStack<T> {
  return { done: [...s.done.filter((e) => e !== entry), entry], undone: s.undone.filter((e) => e !== entry) };
}

/** Without `entry`, which can't be undone or redone any more (something it touched changed since). */
export function withoutEntry<T>(s: UndoStack<T>, entry: T): UndoStack<T> {
  return { done: s.done.filter((e) => e !== entry), undone: s.undone.filter((e) => e !== entry) };
}

export const nextToUndo = <T,>(s: UndoStack<T>): T | undefined => s.done[s.done.length - 1];
export const nextToRedo = <T,>(s: UndoStack<T>): T | undefined => s.undone[s.undone.length - 1];
