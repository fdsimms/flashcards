import { describe, expect, it } from 'vitest';
import { afterRedo, afterUndo, emptyUndo, nextToRedo, nextToUndo, pushed, UNDO_LIMIT, withoutEntry } from '../../src/core/undoStack';

describe('the Undo and Redo stack', () => {
  it('undoes the latest first, redoes what was undone, and a new change clears Redo', () => {
    let s = pushed(pushed(emptyUndo<string>(), 'a'), 'b');
    expect(nextToUndo(s)).toBe('b');
    s = afterUndo(s, 'b');
    expect([nextToUndo(s), nextToRedo(s)]).toEqual(['a', 'b']);
    s = afterUndo(s, 'a');
    expect([nextToUndo(s), nextToRedo(s)]).toEqual([undefined, 'a']);
    s = afterRedo(s, 'a');
    expect([nextToUndo(s), nextToRedo(s)]).toEqual(['a', 'b']);
    s = pushed(s, 'c');
    expect([nextToUndo(s), nextToRedo(s)]).toEqual(['c', undefined]);
  });

  it('keeps only the latest changes, and drops one that can no longer be undone', () => {
    let s = emptyUndo<number>();
    for (let i = 0; i < UNDO_LIMIT + 5; i++) s = pushed(s, i);
    expect(s.done).toHaveLength(UNDO_LIMIT);
    expect(s.done[0]).toBe(5);
    s = withoutEntry(s, UNDO_LIMIT + 4);
    expect(nextToUndo(s)).toBe(UNDO_LIMIT + 3);
  });
});
