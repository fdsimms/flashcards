import React, { useState } from 'react';
import { View } from 'react-native';
import { cleanAnswer } from '../core/forms';
import { nudgeText, type Nudge, type Tried } from '../core/secondTry';
import { haptic } from './haptics';
import { MarkTiles } from './MarkTiles';
import { Text, TextButton } from './kit';
import { space, type, useTheme } from './theme';

/** The second try of the question on screen (core/secondTry.ts). `clear` when the question changes. */
export function useSecondTry() {
  const [tried, setTried] = useState<Tried>();
  return {
    tried,
    /** True when the answer isn't to be checked yet: it earned another try, or it's the first one sent again unchanged. */
    hold: (given: string, nudge: Nudge | undefined): boolean => {
      if (tried) return cleanAnswer(given) === cleanAnswer(tried.given);
      if (!nudge) return false;
      haptic.wrong();
      setTried({ given: given.trim(), nudge });
      return true;
    },
    clear: () => setTried(undefined),
  };
}

/** Under the answer box on a second try: what to look at, the answer's letters to change a mark on (`text`, what's in the box now), and the way out. */
export function RetryNote({ tried, text, onChangeText, language, onShow }: { tried: Tried; text: string; onChangeText: (text: string) => void; language?: string; onShow?: () => void }) {
  const c = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space.s }}>
      <Text accessibilityLiveRegion="polite" style={{ ...type.footnote, color: c.warningInk, textAlign: 'center' }}>{nudgeText(tried.nudge, language)}</Text>
      {tried.nudge === 'mark' ? <MarkTiles text={text} language={language} onChange={onChangeText} centered /> : null}
      {onShow ? <TextButton label="Show answer" onPress={onShow} /> : null}
    </View>
  );
}
