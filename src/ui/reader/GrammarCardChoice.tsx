import React from 'react';
import { View } from 'react-native';
import type { GrammarSetting, GrammarState } from '../../reader/api';
import { grammarStateWord } from '../../reader/grammar';
import { Segments, Text } from '../kit';
import { space, type, useTheme } from '../theme';

/**
 * A point with a grammar card has no Practice or Know it to pick: its card sets them (Practice
 * while it's being learned, Know it once it holds). The one choice left is keeping it out of texts.
 */
export function GrammarCardChoice({ name, state, onChange }: { name: string; state: GrammarState; onChange: (state: GrammarSetting) => void }) {
  const c = useTheme();
  const out = state === 'avoid';
  return (
    <View style={{ gap: space.s }}>
      <Text style={{ ...type.footnote, color: c.textSecondary }}>
        {out ? "Kept out of texts until you follow its grammar card again." : `Follows its grammar card: ${grammarStateWord(state)}.`}
      </Text>
      <Segments<GrammarSetting>
        options={[
          { value: 'unset', label: 'Follow my card', accessibilityLabel: `${name}: follow its grammar card` },
          { value: 'avoid', label: "Don't know it", accessibilityLabel: `${name}: Don't know it` },
        ]}
        value={out ? 'avoid' : 'unset'}
        onChange={onChange}
      />
    </View>
  );
}
