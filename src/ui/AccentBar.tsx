import React, { useEffect, useId, useRef, useState } from 'react';
import { InputAccessoryView, LogBox, Platform, ScrollView, View, type TextInputProps } from 'react-native';
import { keyboardEnabled } from '../../modules/keyboard-language';
import { barLetters, caretAfter, placeLetter } from '../core/accentLetters';
import { haptic } from './haptics';
import { Tappable, Text, TextInput } from './kit';
import { hairline, MIN_TAP, radius, smooth, space, type, useTheme } from './theme';

LogBox.ignoreLogs(['InputAccessoryView is deprecated']);

/** Whether a language's own keyboard was enabled when last asked, so the next field's bar has the right letters from the start. */
const enabled = new Map<string, boolean>();

function useOwnKeyboard(tag: string | undefined | null): boolean {
  const language = tag?.split('-')[0]?.toLowerCase() ?? '';
  const [, asked] = useState(0);
  const hasBar = barLetters(tag, false).length > 0;
  useEffect(() => {
    if (!hasBar) return undefined;
    let live = true;
    keyboardEnabled(language).then((on) => {
      if (on === undefined || enabled.get(language) === on) return;
      enabled.set(language, on);
      if (live) asked((n) => n + 1);
    });
    return () => { live = false; };
  }, [language, hasBar]);
  return enabled.get(language) === true;
}

/**
 * A language's marked letters in a bar over the keyboard, for a field typed in it (á é í ó ú ü), so none
 * needs a key held down. Kit's `TextInput` calls this with its `keyboardLanguage`, so every such field
 * has it; what a tap does is `placeLetter`'s. `input` goes on the field, `bar` right after it. Both are
 * empty for a language with no letters here.
 *
 * It is iOS's own input accessory view, part of the keyboard, unlike the note editor's `FormatBar`, which is
 * drawn on the screen: the keyboard's height includes it, so every screen that makes room for the keyboard makes
 * room for it, with nothing to add to each. React Native calls its component for this
 * deprecated (0.88): when it goes, replace it here, with a view set in modules/keyboard-language. It finds its
 * field by id as it is mounted, and only the first with that id, so each field has a bar of its own. And it never
 * lets go of the field: one that changes to a language with no letters (Look up, Spanish to Thai) keeps its bar with
 * nothing in it, or iOS would leave an empty strip where it was.
 */
export function useAccentBar(tag: string | undefined | null, { value, onChangeText, onSelectionChange }: Pick<TextInputProps, 'value' | 'onChangeText' | 'onSelectionChange'>): { input: TextInputProps; bar: React.ReactNode } {
  const id = useId();
  const letters = barLetters(tag, useOwnKeyboard(tag));
  // What the field holds and where its caret is, kept as it's typed in: iOS doesn't report the caret when the app sets the text.
  const text = useRef(value ?? '');
  const selection = useRef({ start: text.current.length, end: text.current.length });
  const over = useRef<string | undefined>(undefined);
  const had = useRef(false);
  if (letters.length) had.current = true;
  const follow = (now: string) => {
    const caret = caretAfter(text.current, now, selection.current.end);
    text.current = now;
    selection.current = { start: caret, end: caret };
    over.current = undefined;
  };
  if (value !== undefined && value !== text.current) follow(value);
  if (Platform.OS !== 'ios' || !had.current || value === undefined) return { input: {}, bar: null };
  const tap = (letter: string) => {
    // A checked answer ignores this as it does the keyboard (`Field`'s `locked`).
    if (!onChangeText) return;
    haptic.select();
    const selected = selection.current.start !== selection.current.end;
    const placed = placeLetter(text.current, selection.current, letter, over.current);
    text.current = placed.text;
    selection.current = { start: placed.caret, end: placed.caret };
    over.current = placed.over;
    onChangeText(placed.text);
    // iOS keeps the caret as far from the end as it was, which is wrong only when the letter replaced a selection.
    if (selected) requestAnimationFrame(() => (TextInput.State.currentlyFocusedInput() as { setSelection?: (start: number, end: number) => void } | undefined)?.setSelection?.(placed.caret, placed.caret));
  };
  return {
    input: {
      inputAccessoryViewID: id,
      onChangeText: onChangeText && ((now) => { follow(now); onChangeText(now); }),
      onSelectionChange: (e) => {
        const now = e.nativeEvent.selection;
        if (now.start !== selection.current.start || now.end !== selection.current.end) over.current = undefined;
        selection.current = { start: now.start, end: now.end };
        onSelectionChange?.(e);
      },
    },
    bar: <InputAccessoryView nativeID={id}>{letters.length ? <Bar letters={letters} language={tag ?? undefined} onTap={tap} /> : <View />}</InputAccessoryView>,
  };
}

/**
 * The letters fill a rounded panel floating just over the keyboard, and scroll where there are too many for it
 * (French). The owner's choice, 28 December 2026, over a square strip the width of the screen, which left
 * notches at the keyboard's rounded corners, and over keys with no panel behind them. `FormatBar` matches.
 */
function Bar({ letters, language, onTap }: { letters: string[]; language?: string; onTap: (letter: string) => void }) {
  const c = useTheme();
  return (
    // A tap between two letters stops here: the page's ScrollView would take it for one outside the field, and put the keyboard away.
    <View onStartShouldSetResponder={() => true} style={{ paddingHorizontal: space.s, paddingBottom: space.s }}>
      <View style={{ backgroundColor: c.raised, borderWidth: hairline, borderColor: c.raisedEdge, borderRadius: radius.pill, overflow: 'hidden', ...smooth }}>
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="always"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: space.s - 2, padding: space.xs, paddingHorizontal: space.s - 2 }}
        >
          {letters.map((letter) => (
            <Tappable
              key={letter}
              accessibilityRole="keyboardkey"
              onPress={() => onTap(letter)}
              style={{
                flexGrow: 1, flexShrink: 0, flexBasis: 32, maxWidth: 72, minHeight: MIN_TAP, alignItems: 'center', justifyContent: 'center',
                backgroundColor: c.surface, borderWidth: hairline, borderColor: c.raisedEdge, borderRadius: radius.pill, ...smooth,
              }}
            >
              <Text accessibilityLanguage={language} maxFontSizeMultiplier={1.3} style={{ ...type.title, fontWeight: '600', color: c.text }}>{letter}</Text>
            </Tappable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}
