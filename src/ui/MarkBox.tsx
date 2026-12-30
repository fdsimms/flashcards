import React, { useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import { followTiles, markTiles, nextMark } from '../core/accentLetters';
import { haptic } from './haptics';
import { Text } from './kit';
import { radius, smooth, space, type, useTheme } from './theme';

/**
 * An answer box that, on a second try for an answer right but for a mark, is drawn as the answer's letters: a tap
 * gives a shaded letter its next mark (o, ó), so fixing one in the middle of a word doesn't mean putting the caret
 * there. Typing or Backspace, or a tap anywhere else on it, makes it a plain box again. The field (`children`) stays
 * mounted and focused under the letters, so the keyboard stays up and Return still checks. The owner's choice from a
 * mock, 29 December 2026, over a second copy of the word under the box. `language` is a code or a speech tag.
 */
export function MarkBox({ on, text, language, onChange, focus, note, typedNote, onLayout, children }: {
  /** A second try for a mark is open. */
  on: boolean;
  text: string;
  language?: string;
  onChange: (text: string) => void;
  /** Gives the field the keyboard, so Return checks what the letters were changed to. */
  focus: () => void;
  /** Under the letters. */
  note: string;
  /** In `note`'s place once the box is a plain one again. */
  typedNote?: string;
  onLayout?: (e: LayoutChangeEvent) => void;
  children: React.ReactNode;
}) {
  const c = useTheme();
  const [held, setHeld] = useState<string | null>();
  const following = followTiles(held, on ? text : undefined);
  if (following !== held) setHeld(following);
  const tiles = following === text ? markTiles(text, language) : [];
  const shown = tiles.some((t) => t.takesMark);
  const line = shown ? note : on ? typedNote : undefined;
  return (
    <View style={{ gap: space.xs }} onLayout={onLayout}>
      {/* The same view either way: one drawn anew would drop the keyboard. Not collapsable, or React Native leaves it out
          until it has something to draw, and adding it then moves the box. */}
      <View collapsable={false} pointerEvents={shown ? 'none' : 'auto'} accessibilityElementsHidden={shown} style={shown ? { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 } : null}>
        {children}
      </View>
      {shown ? (
        <Pressable
          accessible={false}
          onPress={() => { setHeld(null); focus(); }}
          style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.xs / 2, padding: space.xs, borderWidth: 2, borderColor: c.warning, borderRadius: radius.m, ...smooth, backgroundColor: c.surface }}
        >
          {tiles.map(({ letter, takesMark }, i) => (
            <Pressable
              key={i}
              accessibilityRole={takesMark ? 'button' : 'text'}
              accessibilityHint={takesMark ? 'Changes its accent' : 'Types in the box'}
              onPress={() => {
                if (!takesMark) { setHeld(null); focus(); return; }
                haptic.select();
                const next = nextMark(text, i, language);
                setHeld(next);
                onChange(next);
                focus();
              }}
              // One line for a word of any usual length: the letters share the width, and only a very long one wraps.
              style={{ flexGrow: 1, flexBasis: 0, minWidth: space.l + space.xs, maxWidth: 36, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.s, ...smooth, backgroundColor: takesMark ? c.accentFill : 'transparent' }}
            >
              <Text style={{ ...type.reading, color: c.text }}>{letter}</Text>
            </Pressable>
          ))}
        </Pressable>
      ) : null}
      {line ? <Text style={{ ...type.footnote, color: c.warningInk }}>{line}</Text> : null}
    </View>
  );
}
