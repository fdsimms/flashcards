import { useCallback, useState } from 'react';
import { haptic } from './haptics';

/**
 * Selecting several rows of a list (docs/read-and-listen/architecture.md, "Selecting several"): swiping a
 * row to the left, or Select in the header's menu, starts it with that row picked; a tap on a row then
 * picks or drops it, and a drag down the dots paints a run (PaintSelectionProvider, fed `setSelected` and
 * `setPainting`). It knows ids and nothing else, so a screen brings its own actions and bar.
 */
export function useRowSelection() {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
  const [painting, setPainting] = useState(false);

  const start = useCallback((first?: string) => {
    haptic.tap();
    setSelecting(true);
    setSelectedIds(new Set(first ? [first] : []));
  }, []);

  const toggle = useCallback((id: string) => {
    haptic.select();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  // A value rather than a flip: a paint drives a run of rows to the same state faster than React renders.
  const setSelected = useCallback((id: string, on: boolean) => {
    setSelectedIds((prev) => {
      if (prev.has(id) === on) return prev;
      const next = new Set(prev);
      if (on) next.add(id); else next.delete(id);
      return next;
    });
  }, []);

  /** Every one of `ids` picked, or none when they all are already. */
  const all = useCallback((ids: readonly string[]) => {
    haptic.select();
    setSelectedIds((prev) => (ids.length && ids.every((id) => prev.has(id)) ? new Set() : new Set(ids)));
  }, []);

  const stop = useCallback(() => {
    setSelecting(false);
    setSelectedIds(new Set());
    setPainting(false);
  }, []);

  return { selecting, selected, painting, setPainting, start, toggle, setSelected, all, stop };
}
export type RowSelection = ReturnType<typeof useRowSelection>;
