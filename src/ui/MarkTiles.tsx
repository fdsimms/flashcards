import React from 'react';
import { View } from 'react-native';
import { markTiles, nextMark } from '../core/accentLetters';
import { haptic } from './haptics';
import { Tappable, Text } from './kit';
import { MIN_TAP, radius, smooth, space, type, useTheme } from './theme';

/**
 * An answer that's right but for a mark, letter by letter, on its second try: a tap gives a letter its next
 * mark (o, ó), so fixing one in the middle of a word doesn't mean putting the caret there. Nothing for a
 * language with no marks to change (`markChoices`). `language` is a code or a speech tag.
 */
export function MarkTiles({ text, language, onChange, centered }: { text: string; language?: string; onChange: (text: string) => void; centered?: boolean }) {
  const c = useTheme();
  const tiles = markTiles(text, language);
  if (!tiles.some((t) => t.takesMark)) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: centered ? 'center' : 'flex-start', gap: space.xs }}>
      {tiles.map(({ letter, takesMark }, i) => (takesMark ? (
        <Tappable
          key={i}
          accessibilityRole="button"
          accessibilityHint="Changes its accent"
          onPress={() => { haptic.select(); onChange(nextMark(text, i, language)); }}
          style={{
            minWidth: MIN_TAP - space.s, minHeight: MIN_TAP, paddingHorizontal: space.s, alignItems: 'center', justifyContent: 'center',
            backgroundColor: c.accentFill, borderWidth: 1.5, borderColor: c.accent, borderRadius: radius.s, ...smooth,
          }}
        >
          <Text style={{ ...type.reading, fontWeight: '700', color: c.accentInk }}>{letter}</Text>
        </Tappable>
      ) : <Text key={i} style={{ ...type.reading, color: c.text, minWidth: space.m, textAlign: 'center' }}>{letter}</Text>))}
    </View>
  );
}
