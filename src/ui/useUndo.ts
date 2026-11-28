import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { recaptureAfter, redoChange, undoChange, type RecordedChange } from '../anki/changeUndo';
import type { NoteStore } from '../anki/noteService';
import { failureText } from '../core/failure';
import { afterRedo, afterUndo, emptyUndo, nextToRedo, nextToUndo, pushed, withoutEntry, type UndoStack } from '../core/undoStack';
import { reviewWrites } from '../core/writeQueue';
import { haptic } from './haptics';
import { useHoldOffer, type HoldOffer } from './HoldUndo';

/**
 * Undo and Redo outside Review, app-wide (#445; src/anki/changeUndo.ts): saving a note, deleting notes
 * or a deck, Suspend all and Unsuspend all. The latest change comes off first, whichever screen it was
 * made on, as Anki's Edit menu works, until the next sync, which sends them. A screen shows the strip
 * (`offer`) right after a change made there, and the deck list and Browse keep Undo in the header
 * (UndoMenu.tsx) after it fades. Review puts a change made from its note editor on its own Undo too,
 * through `undoThis`.
 */
export interface UndoState {
  /** What Undo would take back, and what Redo would do again. */
  next?: RecordedChange;
  redoNext?: RecordedChange;
  /** The strip, for the screen to show while it's up. */
  offer: HoldOffer | null;
  /** Taps the strip's button: Undo, or Redo after an undo. */
  onOffer: () => void;
  /** Goes up after each undo or redo, so a screen showing what it changed reads it again. */
  version: number;
  /** A change just made. `strip`: show the strip with Undo now. */
  record: (change: RecordedChange | undefined, o?: { strip?: boolean }) => void;
  /**
   * Folds what Franki did on its own straight after a change (a new note's recording, saved into it in
   * the background) into that change, so Undo takes it back too. Waits for `work` first.
   */
  amend: (change: RecordedChange | undefined, work: Promise<unknown>) => void;
  /** Shows the strip for a change recorded elsewhere (the note editor's, back on the screen that opened it). */
  show: (change: RecordedChange) => void;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  /** Takes back one change (Review's latest), saying so when it can't. True when it was undone. */
  undoThis: (change: RecordedChange) => Promise<boolean>;
}

export function useUndo(repo: NoteStore | null, syncing: boolean, refresh: () => Promise<void>): UndoState {
  const [stack, setStack] = useState<UndoStack<RecordedChange>>(emptyUndo);
  const [version, setVersion] = useState(0);
  const hold = useHoldOffer();
  const busy = useRef(false);

  // A finished sync has sent what's recorded, so Undo ends there, as answer undo does.
  const wasSyncing = useRef(false);
  useEffect(() => {
    if (wasSyncing.current && !syncing) { setStack(emptyUndo()); hold.show(null); }
    wasSyncing.current = syncing;
  }, [syncing]); // eslint-disable-line react-hooks/exhaustive-deps

  const record = useCallback((change: RecordedChange | undefined, o: { strip?: boolean } = {}) => {
    if (!change) return;
    setStack((s) => pushed(s, change));
    hold.show(o.strip ? { label: change.summary } : null);
  }, [hold.show]); // eslint-disable-line react-hooks/exhaustive-deps

  const amend = useCallback((change: RecordedChange | undefined, work: Promise<unknown>) => {
    if (!change || !repo) return;
    void work.catch(() => undefined).then(async () => {
      const next = await recaptureAfter(repo, change).catch(() => undefined);
      // Only while it's still the change on Undo: one already undone, or gone, is left as it is.
      setStack((s) => (s.done.includes(change) ? { ...s, done: s.done.map((e) => (e === change ? next : e)).filter((e): e is RecordedChange => !!e) } : s));
    });
  }, [repo]);
  const show = useCallback((change: RecordedChange) => hold.show({ label: change.summary }), [hold.show]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Undoes or redoes `change`; false, saying why, when something it touched has changed since. */
  const apply = useCallback(async (change: RecordedChange, redo: boolean, strip: boolean): Promise<boolean> => {
    if (!repo || busy.current) return false;
    busy.current = true;
    hold.show(null);
    try {
      // After the answers Review has shown but not yet written (src/core/writeQueue.ts).
      await reviewWrites.idle();
      const done = await (redo ? redoChange : undoChange)(repo, change);
      if (!done) {
        setStack((s) => withoutEntry(s, change));
        Alert.alert(redo ? "Couldn't redo this" : "Couldn't undo this", redo
          ? "Its notes or cards have changed since it was undone, so it can't be done again."
          : "It has been synced to your Anki server since, or its notes or cards have changed since (e.g. a card was answered), so it can't be taken back.");
        return false;
      }
      haptic.success();
      setStack((s) => (redo ? afterRedo(s, change) : afterUndo(s, change)));
      if (strip) hold.show(redo ? { label: `Redid ${change.label.toLowerCase()}.` } : { label: `Undid ${change.label.toLowerCase()}.`, redo: true });
      return true;
    } catch (e) {
      Alert.alert(redo ? "Couldn't redo this" : "Couldn't undo this", failureText(e, { next: 'Try again.' }));
      return false;
    } finally {
      busy.current = false;
      setVersion((v) => v + 1);
      await refresh();
    }
  }, [repo, refresh, hold.show]); // eslint-disable-line react-hooks/exhaustive-deps

  const next = nextToUndo(stack);
  const redoNext = nextToRedo(stack);
  const undo = useCallback(async () => { if (next) await apply(next, false, true); }, [next, apply]);
  const redo = useCallback(async () => { if (redoNext) await apply(redoNext, true, true); }, [redoNext, apply]);
  const undoThis = useCallback((change: RecordedChange) => apply(change, false, false), [apply]);
  const onOffer = useCallback(() => { void (hold.offer?.redo ? redo() : undo()); }, [hold.offer, undo, redo]);

  // One object while nothing changes, as AppContext's value is memoized on it.
  return useMemo(() => ({ next, redoNext, offer: hold.offer, onOffer, version, record, amend, show, undo, redo, undoThis }),
    [next, redoNext, hold.offer, onOffer, version, record, amend, show, undo, redo, undoThis]);
}
