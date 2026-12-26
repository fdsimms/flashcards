import * as SecureStore from 'expo-secure-store';
import { useEffect, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { useKeyboardInset } from './useKeyboardInset';

/** How long a new typed question keeps the keyboard's last height reserved while waiting for it to show (ms). */
const HOLD_MS = 600;
const KEY = 'keyboard.heights';

/** The height the keyboard last had, by keyboard and window width. Kept, so the first question after a launch has it too. */
let heights: Record<string, number> | undefined;

function remembered(): Record<string, number> {
  if (!heights) {
    try { heights = JSON.parse(SecureStore.getItem(KEY) ?? '{}') as Record<string, number>; }
    catch { heights = {}; }
  }
  return heights;
}

function remember(key: string, height: number) {
  if (remembered()[key] === height) return;
  heights = { ...remembered(), [key]: height };
  // Losing it only means one question lays out again as the keyboard rises.
  SecureStore.setItemAsync(KEY, JSON.stringify(heights)).catch(() => undefined);
}

/**
 * `useKeyboardInset` for a screen whose typing box opens the keyboard by itself. The box is focused after the
 * question is on screen, so the card was laid out tall, then shrank under the rising keyboard: its content
 * flickered and jumped. From the question's first frame this returns the height the keyboard had last time, so
 * the screen is already the size it will be and nothing moves as the keyboard comes up.
 *
 * `question` names the question whose box is about to take focus, '' when none is. `language` is the box's
 * keyboard, since keyboards differ in height. A keyboard that doesn't show within `HOLD_MS` gives the room back.
 * One that comes up shorter is waited on too: a box that focuses itself opens its keyboard an instant before the
 * letters bar joins it (`useAccentBar`), and the screen would grow and shrink again.
 */
export function useReservedKeyboard(question: string, language: string | undefined, animate = true) {
  const { width } = useWindowDimensions();
  const reserved = useRef(0);
  const keyboard = useKeyboardInset(undefined, animate, reserved);
  const key = `${language ?? ''}:${Math.round(width)}`;
  const asked = useRef('');
  const until = useRef(0);
  if (asked.current !== question) {
    asked.current = question;
    until.current = question ? Date.now() + HOLD_MS : 0;
  }
  const [, expire] = useState(0);
  useEffect(() => {
    if (!question) return;
    const t = setTimeout(() => expire((n) => n + 1), HOLD_MS + 20);
    return () => clearTimeout(t);
  }, [question]);
  const last = remembered()[key] ?? 0;
  const waiting = !!question && Date.now() < until.current && keyboard < last;
  if (keyboard > 0 && question && !waiting) remember(key, keyboard);
  reserved.current = waiting ? last : 0;
  return waiting ? last : keyboard;
}
