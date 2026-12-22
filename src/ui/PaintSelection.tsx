import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { PAINT_HOLD_MS, paintHitSlop, rowIdAtY, rowIdsBetween, type PaintRowRect } from '../core/paintSelect';
import { haptic } from './haptics';
import { readable } from './theme';

type MeasurableView = { measureInWindow?: (callback: (x: number, y: number, width: number, height: number) => void) => void };

const PaintSelectionContext = createContext<{ register: (id: string, view: MeasurableView | null) => void } | null>(null);

/**
 * Ref callback a selectable row puts on its view, so a paint gesture can find which row the finger is
 * over. A no-op outside a provider.
 */
export function usePaintSelectionRow(id: string) {
  const ctx = useContext(PaintSelectionContext);
  // Typed loosely: it goes on a host view, and only measureInWindow is needed off it.
  return useCallback((view: any) => { ctx?.register(id, (view as MeasurableView | null) ?? null); }, [ctx, id]); // eslint-disable-line @typescript-eslint/no-explicit-any
}

/** A row of a list drawn by a render function, registered for painting as one band. */
export function PaintRow({ id, children }: { id: string; children: React.ReactNode }) {
  return <View ref={usePaintSelectionRow(id)}>{children}</View>;
}

/**
 * Wraps a list so that, while selecting several, a press held on the column of selection dots at its
 * trailing edge and then dragged "paints" a run of rows instead of needing a tap each
 * (src/core/paintSelect.ts has the geometry). The finger has to rest first (PAINT_HOLD_MS): one that
 * moves sooner scrolls, on the dots as anywhere else, since a claim on touch-down made every scroll
 * started near that edge pick rows. The first row the finger lands on decides whether the gesture
 * selects or clears. `onPaintingChange` lets the screen turn its list's scrolling off meanwhile.
 */
export function PaintSelectionProvider({ enabled, selected, setSelected, onPaintingChange, style, children }: {
  enabled: boolean;
  selected: ReadonlySet<string>;
  setSelected: (id: string, on: boolean) => void;
  onPaintingChange?: (painting: boolean) => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const [width, setWidth] = useState(0);
  const rows = useRef(new Map<string, MeasurableView>());
  // Row bands, sorted top to bottom, measured once per gesture: the list can't scroll while painting.
  const rects = useRef<PaintRowRect[]>([]);
  const painting = useRef(false);
  // Whether this gesture selects or clears: decided by the first row it lands on.
  const paintValue = useRef<boolean | null>(null);
  const lastId = useRef<string | null>(null);
  // Rows handled this gesture: `selected` is a render's copy, which lags a fast drag.
  const painted = useRef(new Set<string>());
  // A touch whose row wasn't measured yet, replayed once the measurements land.
  const pendingY = useRef<number | null>(null);
  // Measurements still in flight from an earlier gesture are thrown away.
  const gesture = useRef(0);

  const latest = useRef({ enabled, selected, setSelected, onPaintingChange });
  latest.current = { enabled, selected, setSelected, onPaintingChange };

  const register = useCallback((id: string, view: MeasurableView | null) => {
    if (view) rows.current.set(id, view);
    else rows.current.delete(id);
  }, []);
  const ctx = useMemo(() => ({ register }), [register]);

  const handlers = useMemo(() => {
    const paintAt = (pageY: number) => {
      const id = rowIdAtY(rects.current, pageY);
      if (id === null) { pendingY.current = pageY; return; }
      pendingY.current = null;
      if (id === lastId.current) return;
      const ids = rowIdsBetween(rects.current, lastId.current, id);
      lastId.current = id;
      for (const rowId of ids) {
        if (painted.current.has(rowId)) continue;
        painted.current.add(rowId);
        const was = latest.current.selected.has(rowId);
        if (paintValue.current === null) paintValue.current = !was;
        latest.current.setSelected(rowId, paintValue.current);
        // One tick per row that changed, so a run can be counted without looking.
        if (was !== paintValue.current) haptic.select();
      }
    };

    // Every row's band, once per gesture. The callbacks land in any order, so a pending touch is
    // resolved only once all have (or after a short wait, for a row unmounted meanwhile).
    const measureRows = () => {
      rects.current = [];
      const mine = gesture.current;
      let waiting = rows.current.size;
      let resolved = false;
      const resolve = () => {
        if (resolved || gesture.current !== mine) return;
        resolved = true;
        if (pendingY.current !== null) paintAt(pendingY.current);
      };
      const settle = () => { waiting -= 1; if (waiting <= 0) resolve(); };
      rows.current.forEach((view, id) => {
        if (typeof view?.measureInWindow !== 'function') { settle(); return; }
        view.measureInWindow((_x, y, _w, h) => {
          if (gesture.current !== mine) return;
          if (Number.isFinite(y) && h > 0) {
            const next = rects.current.filter((r) => r.id !== id);
            next.push({ id, top: y, bottom: y + h });
            next.sort((a, b) => a.top - b.top);
            rects.current = next;
          }
          settle();
        });
      });
      if (waiting <= 0) resolve();
      setTimeout(resolve, 100);
    };

    const end = () => {
      if (!painting.current) return;
      painting.current = false;
      latest.current.onPaintingChange?.(false);
    };

    return {
      start: (pageY: number) => {
        gesture.current += 1;
        painting.current = true;
        paintValue.current = null;
        lastId.current = null;
        painted.current = new Set();
        pendingY.current = pageY;
        latest.current.onPaintingChange?.(true);
        measureRows();
      },
      move: (pageY: number) => {
        if (!painting.current) return;
        // Selecting can end mid-gesture (an action of the bar ran): stop rather than write into it.
        if (!latest.current.enabled) { end(); return; }
        paintAt(pageY);
      },
      end,
    };
  }, []);

  // Run on JS, without Reanimated: the handlers read and write this component's refs.
  const pan = usePanGesture({
    enabled,
    runOnJS: true,
    disableReanimated: true,
    activateAfterLongPress: PAINT_HOLD_MS,
    hitSlop: paintHitSlop(width, readable.maxWidth),
    onActivate: (e) => handlers.start(e.absoluteY),
    onUpdate: (e) => handlers.move(e.absoluteY),
    onFinalize: () => handlers.end(),
  });

  return (
    <PaintSelectionContext.Provider value={ctx}>
      <GestureDetector gesture={pan}>
        <View collapsable={false} style={[{ flex: 1 }, style]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {children}
        </View>
      </GestureDetector>
    </PaintSelectionContext.Provider>
  );
}
