import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, View, type KeyboardTypeOptions, type TextInputInstance } from 'react-native';
import { TextInput } from './kit';

/** Shorter than this and it's only the letters bar over a hardware keyboard, which the rating keys need left alone. */
const ON_SCREEN = 150;

/**
 * Keeps the keyboard up between typing exercises (the owner's choice, 1 January 2027, over dropping it while a typed
 * card is rated and bringing it back after; for Review this replaces the typed box simply going away once answered).
 * The answer's box goes when the rating buttons come, so `hold` first moves focus to `box`, a field nobody sees that
 * stays on the screen; the next question's box takes focus from it (`autoFocus`), and `release` puts the keyboard away
 * where there's none. Call `hold` while the answer's box still has focus: a box about to go has to stay until then.
 */
export function useKeyboardHold(language: string | undefined, keyboardType?: KeyboardTypeOptions) {
  const input = useRef<TextInputInstance>(null);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const hidden = Keyboard.addListener('keyboardDidHide', () => setHeld(false));
    return () => hidden.remove();
  }, []);
  /** False where no keyboard is up to keep. */
  const hold = useCallback(() => {
    if ((Keyboard.metrics()?.height ?? 0) < ON_SCREEN || !TextInput.State.currentlyFocusedInput()) return false;
    input.current?.focus();
    setHeld(true);
    return true;
  }, []);
  const release = useCallback(() => {
    if (input.current?.isFocused()) Keyboard.dismiss();
    setHeld(false);
  }, []);
  const box = (
    // Not collapsable, and always here: the field has to be the same native view from one card to the next.
    <View collapsable={false} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', bottom: 0, width: 1, height: 1, opacity: 0 }}>
      <TextInput ref={input} value="" keyboardLanguage={language} keyboardType={keyboardType} autoCapitalize="none" autoCorrect={false} spellCheck={false} submitBehavior="submit" />
    </View>
  );
  return { held, hold, release, box };
}

/** A typing box that has done its job, kept on the screen so the keyboard can be handed on from it. */
export function SpentBox({ spent, children }: { spent: boolean; children: React.ReactNode }) {
  return (
    <View collapsable={false} accessibilityElementsHidden={spent} style={spent ? { height: 0, overflow: 'hidden', opacity: 0 } : undefined}>
      {children}
    </View>
  );
}
