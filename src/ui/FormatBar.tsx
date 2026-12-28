import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, LayoutAnimation, Platform, ScrollView, StyleSheet, View, type KeyboardEvent, type ViewInstance } from 'react-native';
import type { SFSymbol } from 'expo-symbols';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { hairline, MIN_TAP, radius, smooth, space, type, useTheme } from './theme';

const PANEL_HEIGHT = MIN_TAP + space.s;

/** How much the bar covers, its gap over the keyboard included, for the space a form leaves under its last field and the scroll that reveals a field. */
export const FORMAT_BAR_HEIGHT = PANEL_HEIGHT + space.s;

/**
 * The note editor's formatting bar, pinned above the keyboard while a field is being typed in, as
 * Notes and Mail have one: bold, italic, underline, plain text, a cloze for a cloze note, Keep for
 * next note while adding several, and hiding the keyboard. It floats in a rounded panel as the letters
 * bar does (`AccentBar`, the owner's choice). It replaces a row of chips under the
 * focused field, which pushed every field below it down and back up as the focus moved.
 *
 * React Native's own `InputAccessoryView` is deprecated (0.88), so this is drawn over the bottom of
 * the screen it's in and lifted by the keyboard's top edge. Render it last, inside the screen's
 * outer View. With no software keyboard (an iPad with one attached) it sits at the bottom.
 */
export function FormatBar({ onMark, onPlain, cloze, onCloze, keep, onDone }: {
  onMark: (mark: 'b' | 'i' | 'u') => void;
  onPlain: () => void;
  /** The cloze numbers to offer, for a cloze note: the next one, and the one the selection's neighbor uses. */
  cloze?: { next: number; same?: number };
  onCloze: (n: number) => void;
  /** Keep for next note, while adding several notes. */
  keep?: { on: boolean; toggle: () => void };
  onDone: () => void;
}) {
  const c = useTheme();
  const lift = useKeyboardLift();
  const icon = (name: SFSymbol, label: string, onPress: () => void, on?: boolean) => (
    <Tappable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={on === undefined ? undefined : { selected: on }}
      onPress={() => { haptic.select(); onPress(); }}
      style={{ minWidth: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name={name} color={on ? c.accent : c.text} size={18} />
    </Tappable>
  );
  const clozeButton = (n: number, label: string) => (
    <Tappable
      key={label}
      accessibilityRole="button"
      onPress={() => { haptic.select(); onCloze(n); }}
            style={{ minHeight: MIN_TAP, justifyContent: 'center' }}
    >
      <View style={{ backgroundColor: c.accentFill, borderRadius: radius.s, paddingHorizontal: space.s, paddingVertical: space.xs }}>
        <Text style={{ ...type.subhead, fontWeight: '600', color: c.accentInk }}>{label}</Text>
      </View>
    </Tappable>
  );
  return (
    <View ref={lift.ref} onLayout={lift.measure} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <View
        style={{
          position: 'absolute', left: space.s, right: space.s, bottom: lift.bottom + space.s, height: PANEL_HEIGHT,
          flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.s,
          backgroundColor: c.raised, borderWidth: hairline, borderColor: c.raisedEdge, borderRadius: radius.pill, ...smooth,
        }}
      >
        {/* Scrolls where a cloze note's two numbers don't fit, so Keep and Hide the keyboard stay on the panel. */}
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="always"
          showsHorizontalScrollIndicator={false}
          style={{ flex: 1 }}
          contentContainerStyle={{ alignItems: 'center' }}
        >
          {icon('bold', 'Bold', () => onMark('b'))}
          {icon('italic', 'Italic', () => onMark('i'))}
          {icon('underline', 'Underline', () => onMark('u'))}
          {icon('eraser', 'Plain text', onPlain)}
          {cloze ? (
            <View style={{ flexDirection: 'row', gap: space.s, marginLeft: space.s }}>
              {clozeButton(cloze.next, `Cloze ${cloze.next}`)}
              {cloze.same ? clozeButton(cloze.same, `Cloze ${cloze.same} again`) : null}
            </View>
          ) : null}
        </ScrollView>
        {keep ? icon(keep.on ? 'pin.fill' : 'pin', 'Keep for next note', keep.toggle, keep.on) : null}
        {icon('keyboard.chevron.compact.down', 'Hide the keyboard', onDone)}
      </View>
    </View>
  );
}

/**
 * How far above the bottom of the screen the keyboard reaches, measured against this view's own
 * bottom edge in the window, so a sheet that doesn't reach the screen's bottom still puts the bar
 * on the keyboard. Moves with the keyboard's own duration and curve, as `useKeyboardInset` does.
 */
function useKeyboardLift() {
  const ref = useRef<ViewInstance>(null);
  const bottomEdge = useRef<number | null>(null);
  const keyboardTop = useRef<number | null>(null);
  const [bottom, setBottom] = useState(0);
  const place = useCallback((duration: number) => {
    const edge = bottomEdge.current;
    const next = edge === null || keyboardTop.current === null ? 0 : Math.max(0, edge - keyboardTop.current);
    if (Platform.OS === 'ios' && duration > 0) LayoutAnimation.configureNext({ duration, update: { type: LayoutAnimation.Types.keyboard } });
    setBottom(next);
  }, []);
  const measure = useCallback(() => {
    ref.current?.measureInWindow((_x, y, _w, h) => { bottomEdge.current = y + h; place(0); });
  }, [place]);
  useEffect(() => {
    const show = (e: KeyboardEvent) => { keyboardTop.current = e.endCoordinates.screenY; place(e.duration); };
    const hide = (e: KeyboardEvent) => { keyboardTop.current = null; place(e.duration); };
    const subs = [
      Keyboard.addListener('keyboardWillShow', show),
      Keyboard.addListener('keyboardWillChangeFrame', show),
      Keyboard.addListener('keyboardWillHide', hide),
      // A sheet can move as the keyboard settles: measure again once it has.
      Keyboard.addListener('keyboardDidShow', measure),
    ];
    // The keyboard can already be up when the bar appears (moving from Tags to a field).
    const metrics = Keyboard.metrics();
    if (metrics) keyboardTop.current = metrics.screenY;
    return () => subs.forEach((s) => s.remove());
  }, [place, measure]);
  return { ref, measure, bottom };
}
