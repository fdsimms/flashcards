import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { PanResponder, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { isInPaintGutter, rowIdAtY, rowIdsBetween, type PaintRowRect } from '../core/paintSelect';
import { haptic } from './haptics';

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
 * Wraps a list so that, while selecting several, a drag down the column of selection dots at its trailing
 * edge "paints" a run of rows instead of needing a tap each (src/core/paintSelect.ts has the geometry;
 * ported from the owner's todo app). The touch is claimed on touch-down in the capture phase within the
 * gutter, since a native scroll can't be taken back once it starts: a drag started on the dots doesn't
 * scroll, and every other pixel scrolls as before. The first row the finger lands on decides whether the
 * gesture selects or clears. `onPaintingChange` lets the screen turn its list's scrolling off meanwhile.
 */
export function PaintSelectionProvider({ enabled, selected, setSelected, onPaintingChange, style, children }: {
  enabled: boolean;
  selected: ReadonlySet<string>;
  setSelected: (id: string, on: boolean) => void;
  onPaintingChange?: (painting: boolean) => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const container = useRef<MeasurableView | null>(null);
  const containerX = useRef(0);
  const containerWidth = useRef(0);
  // Where the container sits in the window, read on layout and again when the window resizes (an iPad's
  // or a Mac's), which can move it without changing its size.
  const measureContainer = useCallback(() => {
    container.current?.measureInWindow?.((x, _y, width) => {
      if (Number.isFinite(x)) containerX.current = x;
      if (Number.isFinite(width)) containerWidth.current = width;
    });
  }, []);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  useEffect(() => {
    const frame = requestAnimationFrame(measureContainer);
    return () => cancelAnimationFrame(frame);
  }, [windowWidth, windowHeight, measureContainer]);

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

  const responder = useMemo(() => {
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

    return PanResponder.create({
      onStartShouldSetPanResponderCapture: (e) => latest.current.enabled && isInPaintGutter(e.nativeEvent.pageX - containerX.current, containerWidth.current),
      onMoveShouldSetPanResponderCapture: () => painting.current,
      // The list must not take the touch back part-way through a paint.
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e) => {
        gesture.current += 1;
        painting.current = true;
        paintValue.current = null;
        lastId.current = null;
        painted.current = new Set();
        pendingY.current = e.nativeEvent.pageY;
        latest.current.onPaintingChange?.(true);
        measureRows();
      },
      onPanResponderMove: (e) => {
        if (!painting.current) return;
        // Selecting can end mid-gesture (an action of the bar ran): stop rather than write into it.
        if (!latest.current.enabled) { end(); return; }
        paintAt(e.nativeEvent.pageY);
      },
      onPanResponderRelease: end,
      onPanResponderTerminate: end,
    });
  }, []);

  return (
    <PaintSelectionContext.Provider value={ctx}>
      <View ref={container as never} style={[{ flex: 1 }, style]} onLayout={measureContainer} {...responder.panHandlers}>
        {children}
      </View>
    </PaintSelectionContext.Provider>
  );
}
